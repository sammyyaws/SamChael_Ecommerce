"""Serializers shaped exactly like the frontend's TypeScript types (camelCase keys)."""

from rest_framework import serializers

from .models import Bundle, Category, FilterGroup, Product, Review


def _drop_empty(data: dict, keys: tuple[str, ...]) -> dict:
    """Leave optional keys out instead of sending null, matching `field?: T` on the frontend."""
    for key in keys:
        if data.get(key) in (None, ""):
            data.pop(key, None)
    return data


class CategorySerializer(serializers.ModelSerializer):
    image = serializers.SerializerMethodField()

    class Meta:
        model = Category
        fields = ["slug", "name", "tagline", "image", "vertical", "subcategories"]

    subcategories = serializers.SerializerMethodField()

    def get_image(self, obj):
        return obj.image_src(self.context.get("request"))

    def get_subcategories(self, obj):
        return [{"slug": c.slug, "name": c.name} for c in obj.children.all()]


class ProductSerializer(serializers.ModelSerializer):
    """Expects the queryset from ProductViewSet (category, images, options, attributes prefetched)."""

    class Meta:
        model = Product
        fields = ["id"]

    def to_representation(self, p: Product):
        request = self.context.get("request")
        attributes: dict[str, list[str]] = {}
        for a in p.attributes.all():
            attributes.setdefault(a.key, []).append(a.value)

        rating = getattr(p, "avg_rating", None)
        data = {
            "id": str(p.pk),
            "slug": p.slug,
            "sku": p.sku,
            "name": p.name,
            "category": p.category.slug,
            "vertical": p.category.vertical,
            "specs": p.specs,
            "description": p.description,
            "price": float(p.price),
            "compareAtPrice": float(p.compare_at_price) if p.compare_at_price is not None else None,
            "images": [img.image_src(request) for img in p.images.all()],
            "videoUrl": p.video_url,
            "badge": {"label": p.badge_label, "tone": p.badge_tone} if p.badge_label else None,
            "rating": round(float(rating), 1) if rating is not None else None,
            "reviewCount": getattr(p, "review_count", 0) or 0,
            "inStock": p.in_stock,
            "options": [{"name": o.name, "values": o.values, "display": o.display} for o in p.options.all()],
            # A single value is sent as a string, several as a list.
            "attributes": {k: v[0] if len(v) == 1 else v for k, v in attributes.items()},
            "popularity": p.popularity,
            "createdAt": p.created_at.date().isoformat(),
        }
        return _drop_empty(data, ("compareAtPrice", "videoUrl", "badge", "rating"))


class FilterGroupSerializer(serializers.ModelSerializer):
    """Adds `count` per option from the `counts` dict in context: {(key, value): n}."""

    class Meta:
        model = FilterGroup
        fields = ["id"]

    def to_representation(self, g: FilterGroup):
        counts = self.context.get("counts", {})
        return {
            "id": g.key,
            "label": g.label,
            "type": g.type,
            "options": [
                {"value": o.value, "label": o.label, "count": counts.get((g.key, o.value), 0)} for o in g.options.all()
            ],
        }


class BundleSerializer(serializers.ModelSerializer):
    class Meta:
        model = Bundle
        fields = ["id"]

    def to_representation(self, b: Bundle):
        return {
            "id": str(b.pk),
            "eyebrow": b.eyebrow,
            "title": b.title,
            "description": b.description,
            "productSlugs": [item.product.slug for item in b.items.all()],
            "discountPercent": b.discount_percent,
        }


class ReviewSerializer(serializers.ModelSerializer):
    """Reads in the frontend's Review shape; writes take product (slug), rating, body and optional details."""

    product = serializers.SlugRelatedField(slug_field="slug", queryset=Product.objects.active(), write_only=True)

    class Meta:
        model = Review
        fields = ["id", "product", "location", "variant", "rating", "body"]

    def to_representation(self, r: Review):
        data = {
            "id": str(r.pk),
            "productSlug": r.product.slug,
            "author": r.author_name,
            "location": r.location,
            "variant": r.variant,
            "rating": r.rating,
            "body": r.body,
            "image": r.image_src(self.context.get("request")),
            "verified": r.is_verified_purchase,
            "reply": r.reply,
            "createdAt": r.created_at.date().isoformat(),
        }
        return _drop_empty(data, ("location", "variant", "image", "reply"))

    def validate(self, attrs):
        user = self.context["request"].user
        if Review.objects.filter(product=attrs["product"], user=user).exists():
            raise serializers.ValidationError({"detail": "You've already reviewed this product. Thank you!"})
        return attrs

    def create(self, validated_data):
        from apps.orders.models import Order, OrderItem

        user = self.context["request"].user
        bought = OrderItem.objects.filter(
            product=validated_data["product"],
            order__user=user,
            order__status__in=[Order.Status.DELIVERED, Order.Status.PICKED_UP],
        ).exists()
        return Review.objects.create(
            user=user,
            author_name=user.get_full_name() or user.email.split("@")[0],
            is_approved=False,
            is_verified_purchase=bought,
            **validated_data,
        )
