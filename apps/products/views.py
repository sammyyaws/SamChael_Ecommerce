from django.db.models import Avg, Count, OuterRef, Prefetch, Q, Subquery
from django.db.models.functions import Coalesce
from rest_framework import mixins, permissions, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.generics import ListAPIView

from .models import Bundle, BundleItem, Category, FilterGroup, Product, ProductAttribute, Review, Vertical
from .serializers import BundleSerializer, CategorySerializer, FilterGroupSerializer, ProductSerializer, ReviewSerializer

# ?ordering= values, matching the frontend's SortKey.
ORDERINGS = {
    "popularity": ["-popularity", "-created_at"],
    "newest": ["-created_at"],
    "price-asc": ["price", "-popularity"],
    "price-desc": ["-price", "-popularity"],
}
# Query params that are not attribute filters.
RESERVED_PARAMS = {"vertical", "category", "ordering", "page", "page_size", "slug", "id", "q", "in_stock", "featured", "bestseller"}


def product_queryset():
    approved = Review.objects.filter(product=OuterRef("pk"), is_approved=True).values("product")
    return (
        Product.objects.active()
        .select_related("category")
        .prefetch_related("images", "options", "attributes")
        .annotate(
            avg_rating=Subquery(approved.annotate(a=Avg("rating")).values("a")[:1]),
            review_count=Coalesce(Subquery(approved.annotate(c=Count("id")).values("c")[:1]), 0),
        )
    )


class CategoryViewSet(viewsets.ReadOnlyModelViewSet):
    """Visible top-level categories, each with its visible subcategories."""

    queryset = Category.objects.filter(is_active=True, parent__isnull=True).prefetch_related(
        Prefetch("children", queryset=Category.objects.filter(is_active=True))
    )
    serializer_class = CategorySerializer
    lookup_field = "slug"
    pagination_class = None


class ProductViewSet(viewsets.ReadOnlyModelViewSet):
    """
    GET /api/products/?vertical=wigs&category=earrings&ordering=price-asc&page=1&page_size=12
    Attribute filters use the filter key: ?texture=body-wave&texture=deep-curly&length=22
    (values within one key are OR'ed, different keys are AND'ed).
    Also: ?slug=a&slug=b, ?id=1&id=2, ?q=search, ?in_stock=true
    """

    serializer_class = ProductSerializer
    lookup_field = "slug"

    def get_queryset(self):
        qs = product_queryset()
        if self.action != "list":
            return qs
        params = self.request.query_params

        if vertical := params.get("vertical"):
            qs = qs.filter(category__vertical=vertical)
        if category := params.get("category"):
            # A parent category's page includes its subcategories' products.
            qs = qs.filter(Q(category__slug=category) | Q(category__parent__slug=category))
        if slugs := params.getlist("slug"):
            qs = qs.filter(slug__in=slugs)
        if ids := params.getlist("id"):
            if not all(i.isdigit() for i in ids):
                raise ValidationError({"id": "Product ids must be numbers."})
            qs = qs.filter(pk__in=ids)
        if q := params.get("q", "").strip():
            qs = qs.filter(Q(name__icontains=q) | Q(specs__icontains=q) | Q(sku__iexact=q))
        if params.get("in_stock") in ("1", "true"):
            qs = qs.filter(stock__gt=0)
        if params.get("featured") in ("1", "true"):
            qs = qs.filter(is_featured=True)
        if params.get("bestseller") in ("1", "true"):
            qs = qs.filter(is_bestseller=True)

        for key in params:
            if key in RESERVED_PARAMS:
                continue
            values = [v for v in params.getlist(key) if v]
            if values:
                qs = qs.filter(pk__in=ProductAttribute.objects.filter(key=key, value__in=values).values("product"))

        ordering = params.get("ordering", "popularity")
        if ordering not in ORDERINGS:
            raise ValidationError({"ordering": f"Use one of: {', '.join(ORDERINGS)}."})
        return qs.order_by(*ORDERINGS[ordering])


class FilterGroupListView(ListAPIView):
    """GET /api/filters/?vertical=wigs → filter sidebar groups with product counts per option."""

    serializer_class = FilterGroupSerializer
    pagination_class = None

    def get_vertical(self):
        vertical = self.request.query_params.get("vertical")
        if vertical not in Vertical.values:
            raise ValidationError({"vertical": f"Use one of: {', '.join(Vertical.values)}."})
        return vertical

    def get_queryset(self):
        return FilterGroup.objects.filter(vertical=self.get_vertical()).prefetch_related("options")

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        rows = (
            ProductAttribute.objects.filter(
                product__in=Product.objects.active().filter(category__vertical=self.get_vertical())
            )
            .values("key", "value")
            .annotate(n=Count("product", distinct=True))
        )
        ctx["counts"] = {(r["key"], r["value"]): r["n"] for r in rows}
        return ctx


class BundleViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = BundleSerializer
    pagination_class = None

    def get_queryset(self):
        return Bundle.objects.filter(is_active=True).prefetch_related(
            Prefetch("items", queryset=BundleItem.objects.select_related("product"))
        )


class ReviewViewSet(mixins.ListModelMixin, mixins.CreateModelMixin, viewsets.GenericViewSet):
    """GET approved reviews (?product=<slug>). POST a review when signed in; it waits for approval."""

    serializer_class = ReviewSerializer
    permission_classes = [permissions.IsAuthenticatedOrReadOnly]
    throttle_scope = "reviews"
    pagination_class = None

    def get_queryset(self):
        qs = Review.objects.filter(is_approved=True, product__is_active=True).select_related("product")
        if slug := self.request.query_params.get("product"):
            qs = qs.filter(product__slug=slug)
        return qs[:50]

    def get_throttles(self):
        # Only limit writes.
        return super().get_throttles() if self.request.method == "POST" else []

    @action(detail=False, methods=["get"])
    def summary(self, request):
        """GET /api/reviews/summary/?product=<slug> → average, count and how many of each star."""
        qs = Review.objects.filter(is_approved=True, product__slug=request.query_params.get("product", ""))
        counts = dict(qs.values_list("rating").annotate(n=Count("id")).values_list("rating", "n"))
        total = sum(counts.values())
        avg = qs.aggregate(a=Avg("rating"))["a"]
        return Response({"average": round(avg, 1) if avg else None, "count": total, "distribution": {str(i): counts.get(i, 0) for i in range(5, 0, -1)}})

    def create(self, request, *args, **kwargs):
        response = super().create(request, *args, **kwargs)
        response.data = {**response.data, "detail": "Thanks! Your review will appear once it's approved."}
        return response

