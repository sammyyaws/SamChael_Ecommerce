"""Admin dashboard API, mounted at /api/admin/. Every view declares its `module` for role checks."""

from datetime import date, datetime, time, timedelta

from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Count, DecimalField, ExpressionWrapper, F, Max, ProtectedError, Q, Sum, Value
from django.db.models.functions import Coalesce, TruncDay, TruncMonth, TruncWeek, TruncYear
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.utils.dateparse import parse_date
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.orders.models import Order, OrderItem
from apps.orders.status import NON_SALE_STATUSES, change_status
from apps.products.inventory import adjust_stock
from apps.products.models import Category, Product, ProductImage, StockMovement
from apps.users.emails import send_password_reset
from apps.users.roles import MODULES, Role, access_for, is_super_admin

from . import serializers as s
from .audit import diff, record
from .models import ActivityLog
from .permissions import ModuleAccess

User = get_user_model()
MONEY = DecimalField(max_digits=14, decimal_places=2)


def parse_range(request, default_days=30):
    """?from=YYYY-MM-DD&to=YYYY-MM-DD (inclusive). Defaults to the last `default_days` days."""
    today = timezone.localdate()
    start = parse_date(request.query_params.get("from", "") or "") or today - timedelta(days=default_days - 1)
    end = parse_date(request.query_params.get("to", "") or "") or today
    if start > end:
        raise ValidationError({"from": "The start date must be before the end date."})
    tz = timezone.get_current_timezone()
    return start, end, datetime.combine(start, time.min, tz), datetime.combine(end + timedelta(days=1), time.min, tz)


class AdminViewMixin:
    permission_classes = [IsAuthenticated, ModuleAccess]
    module = ""


@method_decorator(csrf_protect, name="dispatch")
class AdminViewSet(AdminViewMixin, viewsets.GenericViewSet):
    pass


# ---------- Me & roles ----------


class AdminMeView(APIView):
    """GET /api/admin/me/ → the signed-in staff member and what they can access."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        access = access_for(request.user)
        if not access:
            return Response({"detail": "This account doesn't have dashboard access."}, status=status.HTTP_403_FORBIDDEN)
        u = request.user
        role = Role.SUPER_ADMIN if u.is_superuser else u.role
        return Response(
            {
                "id": u.pk,
                "email": u.email,
                "full_name": u.full_name,
                "role": role,
                "role_label": Role(role).label if role else "",
                "access": access,
                "modules": [{"key": k, "label": v} for k, v in MODULES.items() if k in access],
            }
        )


class RolesView(AdminViewMixin, APIView):
    module = "staff"

    def get(self, request):
        return Response(s.role_catalog())


# ---------- Dashboard ----------


class DashboardView(AdminViewMixin, APIView):
    """GET /api/admin/dashboard/?from=&to=&interval=day|week|month|year"""

    module = "dashboard"
    TRUNC = {"day": TruncDay, "week": TruncWeek, "month": TruncMonth, "year": TruncYear}

    @staticmethod
    def periods(start: date, end: date, interval: str) -> list[date]:
        out, cur = [], start
        if interval == "week":
            cur = start - timedelta(days=start.weekday())
        elif interval == "month":
            cur = start.replace(day=1)
        elif interval == "year":
            cur = start.replace(month=1, day=1)
        while cur <= end:
            out.append(cur)
            if interval == "day":
                cur += timedelta(days=1)
            elif interval == "week":
                cur += timedelta(weeks=1)
            elif interval == "month":
                cur = (cur.replace(day=28) + timedelta(days=4)).replace(day=1)
            else:
                cur = cur.replace(year=cur.year + 1)
        return out

    def get(self, request):
        start, end, start_dt, end_dt = parse_range(request)
        days = (end - start).days + 1
        interval = request.query_params.get("interval") or ("day" if days <= 31 else "week" if days <= 120 else "month" if days <= 730 else "year")
        if interval not in self.TRUNC:
            raise ValidationError({"interval": "Use day, week, month or year."})

        in_range = Order.objects.filter(created_at__gte=start_dt, created_at__lt=end_dt)
        sales = in_range.exclude(status__in=NON_SALE_STATUSES)
        agg = sales.aggregate(revenue=Coalesce(Sum("total"), Value(0, output_field=MONEY)), orders=Count("id"))
        by_status = dict(in_range.values_list("status").annotate(n=Count("id")).values_list("status", "n"))

        rows = (
            sales.annotate(period=self.TRUNC[interval]("created_at"))
            .values("period")
            .annotate(revenue=Sum("total"), orders=Count("id"))
        )
        found = {r["period"].date() if hasattr(r["period"], "date") else r["period"]: r for r in rows}
        series = [
            {
                "period": p.isoformat(),
                "revenue": float(found[p]["revenue"]) if p in found else 0.0,
                "orders": found[p]["orders"] if p in found else 0,
            }
            for p in self.periods(start, end, interval)
        ]

        best = (
            OrderItem.objects.filter(order__in=sales, product__isnull=False)
            .values("product", "product_name", "sku")
            .annotate(units=Sum("quantity"), revenue=Sum("line_total"))
            .order_by("-units", "-revenue")[:5]
        )

        products = Product.objects.filter(is_archived=False)
        low = products.filter(stock__gt=0, stock__lte=F("low_stock_threshold"))
        customers = User.objects.filter(is_staff=False, is_superuser=False)
        revenue = agg["revenue"]
        return Response(
            {
                "range": {"from": start, "to": end, "interval": interval},
                "totals": {
                    "revenue": revenue,
                    "orders": agg["orders"],
                    "average_order_value": round(revenue / agg["orders"], 2) if agg["orders"] else 0,
                    "customers": customers.count(),
                    "new_customers": customers.filter(date_joined__gte=start_dt, date_joined__lt=end_dt).count(),
                    "products": products.count(),
                    "published_products": products.filter(is_active=True).count(),
                    "low_stock": low.count(),
                    "out_of_stock": products.filter(stock=0).count(),
                },
                "orders_by_status": [
                    {"status": v, "label": label, "count": by_status.get(v, 0)} for v, label in Order.Status.choices
                ],
                "series": series,
                "best_sellers": [
                    {"product": b["product"], "name": b["product_name"], "sku": b["sku"], "units": b["units"], "revenue": b["revenue"]}
                    for b in best
                ],
                "recent_orders": s.AdminOrderListSerializer(
                    Order.objects.annotate(item_count=Coalesce(Sum("items__quantity"), 0)).order_by("-created_at")[:8], many=True
                ).data,
                "low_stock_products": [
                    {"id": p.id, "name": p.name, "sku": p.sku, "stock": p.stock, "threshold": p.low_stock_threshold}
                    for p in products.filter(stock__lte=F("low_stock_threshold")).order_by("stock", "name")[:8]
                ],
            }
        )


# ---------- Categories ----------


class CategoryAdminViewSet(
    mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin, mixins.UpdateModelMixin, mixins.DestroyModelMixin, AdminViewSet
):
    module = "categories"
    serializer_class = s.AdminCategorySerializer
    parser_classes = [JSONParser, MultiPartParser, FormParser]
    pagination_class = None

    def get_queryset(self):
        qs = Category.objects.select_related("parent").annotate(product_count=Count("products", filter=Q(products__is_archived=False)))
        if vertical := self.request.query_params.get("vertical"):
            qs = qs.filter(vertical=vertical)
        # Parents first, each followed by its subcategories.
        return qs.order_by(Coalesce("parent__position", "position"), Coalesce("parent_id", "id"), "parent_id", "position", "name")

    def perform_create(self, serializer):
        obj = serializer.save()
        record(self.request, "create", "categories", f"Created category {obj}", obj=obj)

    def perform_update(self, serializer):
        changes = diff(serializer.instance, serializer.validated_data, ["name", "slug", "parent", "position", "is_active", "vertical"])
        obj = serializer.save()
        record(self.request, "update", "categories", f"Updated category {obj}", obj=obj, changes=changes)

    def perform_destroy(self, instance):
        name = str(instance)
        try:
            instance.delete()
        except ProtectedError:
            raise ValidationError({"detail": "This category still has products or subcategories. Move them first, or hide the category instead."})
        record(self.request, "delete", "categories", f"Deleted category {name}")


# ---------- Products ----------


class ProductAdminViewSet(
    mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin, mixins.UpdateModelMixin, mixins.DestroyModelMixin, AdminViewSet
):
    """
    GET /api/admin/products/?q=&category=&status=published|draft|archived|all&stock=ok|low|out
        &featured=true&bestseller=true&ordering=name|-name|price|-price|stock|-stock|-created_at|-updated_at
    """

    module = "products"
    ORDERINGS = {"name", "-name", "price", "-price", "stock", "-stock", "created_at", "-created_at", "updated_at", "-updated_at", "sku"}

    def get_serializer_class(self):
        return s.AdminProductListSerializer if self.action == "list" else s.AdminProductSerializer

    def get_queryset(self):
        qs = Product.objects.select_related("category", "category__parent").prefetch_related("images")
        if self.action != "list":
            return qs.prefetch_related("options", "attributes")
        p = self.request.query_params
        product_status = p.get("status", "active")
        if product_status == "published":
            qs = qs.filter(is_active=True, is_archived=False)
        elif product_status == "draft":
            qs = qs.filter(is_active=False, is_archived=False)
        elif product_status == "archived":
            qs = qs.filter(is_archived=True)
        elif product_status != "all":
            qs = qs.filter(is_archived=False)
        if q := p.get("q", "").strip():
            qs = qs.filter(Q(name__icontains=q) | Q(sku__icontains=q) | Q(slug__icontains=q))
        if category := p.get("category"):
            qs = qs.filter(Q(category_id=category) | Q(category__parent_id=category))
        stock = p.get("stock")
        if stock == "out":
            qs = qs.filter(stock=0)
        elif stock == "low":
            qs = qs.filter(stock__gt=0, stock__lte=F("low_stock_threshold"))
        elif stock == "ok":
            qs = qs.filter(stock__gt=F("low_stock_threshold"))
        if p.get("featured") == "true":
            qs = qs.filter(is_featured=True)
        if p.get("bestseller") == "true":
            qs = qs.filter(is_bestseller=True)
        ordering = p.get("ordering", "-updated_at")
        return qs.order_by(ordering if ordering in self.ORDERINGS else "-updated_at", "id")

    def perform_create(self, serializer):
        obj = serializer.save()
        record(self.request, "create", "products", f"Created product {obj.name} ({obj.sku})", obj=obj)

    def perform_update(self, serializer):
        fields = ["name", "sku", "category", "price", "compare_at_price", "cost_price", "is_active", "is_archived", "is_featured", "is_bestseller", "low_stock_threshold"]
        changes = diff(serializer.instance, serializer.validated_data, fields)
        obj = serializer.save()
        record(self.request, "update", "products", f"Updated product {obj.name}", obj=obj, changes=changes)

    def perform_destroy(self, instance):
        label = f"{instance.name} ({instance.sku})"
        instance.delete()
        record(self.request, "delete", "products", f"Deleted product {label}")

    @action(detail=False, methods=["post"])
    def bulk(self, request):
        ser = s.BulkProductSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        ids, act = ser.validated_data["ids"], ser.validated_data["action"]
        qs = Product.objects.filter(pk__in=ids)
        updates = {
            "publish": {"is_active": True},
            "unpublish": {"is_active": False},
            "archive": {"is_archived": True, "is_active": False},
            "unarchive": {"is_archived": False},
            "feature": {"is_featured": True},
            "unfeature": {"is_featured": False},
            "bestseller": {"is_bestseller": True},
            "unbestseller": {"is_bestseller": False},
        }
        if act == "delete":
            count = qs.count()
            qs.delete()
        elif act == "set_category":
            count = qs.update(category=ser.validated_data["category"], updated_at=timezone.now())
        else:
            count = qs.update(**updates[act], updated_at=timezone.now())
        record(request, f"bulk_{act}", "products", f"Bulk {act.replace('_', ' ')} on {count} products", changes={"ids": ids})
        return Response({"updated": count})

    @action(detail=True, methods=["post"], parser_classes=[MultiPartParser, FormParser, JSONParser])
    def images(self, request, pk=None):
        """Upload one or more files as `images`, or send {"image_url": "..."}."""
        product = self.get_object()
        files = request.FILES.getlist("images")
        url = request.data.get("image_url", "")
        if not files and not url:
            raise ValidationError({"images": "Choose at least one image."})
        start = (product.images.aggregate(m=Max("position"))["m"] or -1) + 1
        created = []
        for i, f in enumerate(files):
            if f.size > 8 * 1024 * 1024:
                raise ValidationError({"images": f"{f.name} is larger than 8 MB."})
            created.append(ProductImage(product=product, image=f, alt=product.name, position=start + i))
        if url:
            created.append(ProductImage(product=product, image_url=url, alt=product.name, position=start + len(files)))
        for img in created:
            img.full_clean(exclude=["product"])
            img.save()
        record(request, "update", "products", f"Added {len(created)} image(s) to {product.name}", obj=product)
        return Response(s.AdminImageSerializer(ProductImage.objects.filter(product=product), many=True, context={"request": request}).data, status=201)

    @action(detail=True, methods=["delete"], url_path=r"images/(?P<image_id>\d+)")
    def delete_image(self, request, pk=None, image_id=None):
        product = self.get_object()
        get_object_or_404(product.images, pk=image_id).delete()
        record(request, "update", "products", f"Removed an image from {product.name}", obj=product)
        return Response(status=204)

    @action(detail=True, methods=["post"], url_path="images/reorder")
    def reorder_images(self, request, pk=None):
        product = self.get_object()
        ids = request.data.get("ids") or []
        for position, image_id in enumerate(ids):
            product.images.filter(pk=image_id).update(position=position)
        return Response(s.AdminImageSerializer(ProductImage.objects.filter(product=product), many=True, context={"request": request}).data)


# ---------- Inventory ----------


class InventoryViewSet(AdminViewSet):
    module = "inventory"

    @action(detail=False, methods=["get"])
    def summary(self, request):
        products = Product.objects.filter(is_archived=False)
        cost_value = ExpressionWrapper(F("stock") * Coalesce("cost_price", "price"), output_field=MONEY)
        retail_value = ExpressionWrapper(F("stock") * F("price"), output_field=MONEY)
        agg = products.aggregate(
            units=Coalesce(Sum("stock"), 0),
            cost_value=Coalesce(Sum(cost_value), Value(0, output_field=MONEY)),
            retail_value=Coalesce(Sum(retail_value), Value(0, output_field=MONEY)),
        )
        return Response(
            {
                **agg,
                "products": products.count(),
                "low_stock": products.filter(stock__gt=0, stock__lte=F("low_stock_threshold")).count(),
                "out_of_stock": products.filter(stock=0).count(),
                "missing_cost": products.filter(cost_price__isnull=True).count(),
            }
        )

    @action(detail=False, methods=["get"])
    def movements(self, request):
        qs = StockMovement.objects.select_related("product", "actor", "order")
        p = request.query_params
        if product := p.get("product"):
            qs = qs.filter(product_id=product)
        if reason := p.get("reason"):
            qs = qs.filter(reason=reason)
        if p.get("from") or p.get("to"):
            _, _, start_dt, end_dt = parse_range(request)
            qs = qs.filter(created_at__gte=start_dt, created_at__lt=end_dt)
        page = self.paginate_queryset(qs)
        return self.get_paginated_response(s.StockMovementSerializer(page, many=True).data)

    @action(detail=False, methods=["post"])
    def adjust(self, request):
        ser = s.StockAdjustSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        change = ser.change()
        if change == 0:
            raise ValidationError({"quantity": "That doesn't change the stock level."})
        d = ser.validated_data
        movement = adjust_stock(d["product"], change, d["reason"], actor=request.user, note=d["note"])
        record(
            request,
            "stock",
            "inventory",
            f"{movement.get_reason_display()}: {change:+d} {d['product'].name} (now {movement.stock_after})",
            obj=d["product"],
            changes={"change": change, "reason": d["reason"], "note": d["note"]},
        )
        return Response(s.StockMovementSerializer(movement).data, status=201)


# ---------- Orders ----------


class OrderAdminViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin, AdminViewSet):
    """
    GET /api/admin/orders/?status=pending&status=confirmed&from=&to=&q=&fulfilment=&customer=<user id>
    PATCH /api/admin/orders/<ref>/ {notes}
    POST /api/admin/orders/<ref>/status/ {status, note, restock}
    """

    module = "orders"
    action_modules = {"delivery": "delivery", "delivery_failed": "delivery", "record_payment": "payments", "refund": "payments"}
    lookup_field = "reference"
    http_method_names = ["get", "post", "patch"]

    def get_serializer_class(self):
        return s.AdminOrderListSerializer if self.action == "list" else s.AdminOrderDetailSerializer

    def get_queryset(self):
        qs = Order.objects.select_related("user").annotate(item_count=Coalesce(Sum("items__quantity"), 0))
        if self.action != "list":
            return qs.select_related("rider", "handed_over_by").prefetch_related("items__bundle", "events__actor", "payments__recorded_by")
        p = self.request.query_params
        if statuses := [x for x in p.getlist("status") if x]:
            qs = qs.filter(status__in=statuses)
        if p.get("from") or p.get("to"):
            _, _, start_dt, end_dt = parse_range(self.request)
            qs = qs.filter(created_at__gte=start_dt, created_at__lt=end_dt)
        if q := p.get("q", "").strip():
            qs = qs.filter(
                Q(reference__icontains=q) | Q(email__icontains=q) | Q(first_name__icontains=q) | Q(last_name__icontains=q) | Q(phone__icontains=q)
            )
        if fulfilment := p.get("fulfilment"):
            qs = qs.filter(fulfilment_method=fulfilment)
        if payment := p.get("payment_status"):
            qs = qs.filter(payment_status=payment)
        if customer := p.get("customer"):
            qs = qs.filter(user_id=customer)
        return qs.order_by("-created_at")

    def get_object(self):
        self.kwargs[self.lookup_field] = self.kwargs[self.lookup_field].upper()
        return super().get_object()

    def perform_update(self, serializer):
        obj = serializer.save()
        record(self.request, "update", "orders", f"Updated notes on order {obj.reference}", obj=obj)

    @action(detail=True, methods=["post"], url_path="status")
    def change_status(self, request, reference=None):
        order = self.get_object()
        ser = s.OrderStatusChangeSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        d = ser.validated_data
        before = order.get_status_display()
        order = change_status(
            order,
            d["status"],
            actor=request.user,
            note=d["note"],
            restock=d["restock"],
            pickup_code=d["pickup_code"],
            collected_by=d["collected_by"],
            received_by=d["received_by"],
        )
        record(
            request,
            "status",
            "orders",
            f"Order {order.reference}: {before} → {order.get_status_display()}",
            obj=order,
            changes={"status": [before, order.get_status_display()], "note": d["note"]},
        )
        return self._detail(order)

    def _detail(self, order):
        return Response(s.AdminOrderDetailSerializer(self.get_queryset().get(pk=order.pk), context={"request": self.request}).data)

    @action(detail=True, methods=["patch"], url_path="delivery")
    def delivery(self, request, reference=None):
        """Assign a rider and tracking details."""
        order = self.get_object()
        if order.is_pickup:
            raise ValidationError({"detail": "This is a pickup order."})
        ser = s.DeliveryUpdateSerializer(order, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        changes = diff(order, ser.validated_data, ["rider", "tracking_number", "tracking_url"])
        ser.save()
        record(request, "update", "delivery", f"Updated delivery details for {order.reference}", obj=order, changes=changes)
        return self._detail(order)

    @action(detail=True, methods=["post"], url_path="delivery/failed")
    def delivery_failed(self, request, reference=None):
        """Record a failed delivery attempt. The order stays shipped so it can be retried."""
        from apps.orders.models import OrderStatusEvent

        order = self.get_object()
        if order.status != Order.Status.SHIPPED:
            raise ValidationError({"detail": "Only shipped orders can have a failed delivery."})
        note = str(request.data.get("note", ""))[:200]
        Order.objects.filter(pk=order.pk).update(failed_deliveries=F("failed_deliveries") + 1)
        OrderStatusEvent.objects.create(order=order, from_status=order.status, to_status=order.status, note=f"Delivery attempt failed: {note}".strip(": "), actor=request.user)
        record(request, "update", "delivery", f"Failed delivery for {order.reference}: {note}", obj=order)
        return self._detail(order)

    @action(detail=True, methods=["post"], url_path="record-payment")
    def record_payment(self, request, reference=None):
        """Record cash collected on delivery or pickup, or a bank transfer."""
        from apps.payments.services import record_offline_payment

        order = self.get_object()
        ser = s.RecordPaymentSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        payment = record_offline_payment(order, actor=request.user, method=ser.validated_data["method"], note=ser.validated_data["note"])
        record(request, "payment", "payments", f"Recorded {payment.get_provider_display().lower()} payment of {payment.amount} for {order.reference}", obj=order)
        return self._detail(order)

    @action(detail=True, methods=["post"])
    def refund(self, request, reference=None):
        from apps.payments.paystack import PaystackError
        from apps.payments.services import refund_order

        order = self.get_object()
        ser = s.RefundSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        try:
            refund = refund_order(order, actor=request.user, amount=ser.validated_data.get("amount"), note=ser.validated_data["note"])
        except PaystackError as e:
            raise ValidationError({"detail": f"Paystack refused the refund: {e}"})
        record(request, "refund", "payments", f"Refunded {refund.amount} on {order.reference}", obj=order, changes={"amount": str(refund.amount), "note": ser.validated_data["note"]})
        return self._detail(order)


# ---------- Customers ----------


class CustomerAdminViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.UpdateModelMixin, AdminViewSet):
    """GET /api/admin/customers/?q=&active=true|false&ordering=-total_spent|-order_count|-date_joined|name"""

    module = "customers"
    serializer_class = s.AdminCustomerSerializer
    http_method_names = ["get", "patch"]
    ORDERINGS = {"-total_spent": "-total_spent", "-order_count": "-order_count", "-date_joined": "-date_joined", "name": "first_name"}

    def get_queryset(self):
        sale = ~Q(orders__status__in=NON_SALE_STATUSES)
        qs = User.objects.filter(is_staff=False, is_superuser=False).annotate(
            order_count=Count("orders", distinct=True),
            total_spent=Coalesce(Sum("orders__total", filter=sale), Value(0, output_field=MONEY)),
            last_order_at=Max("orders__created_at"),
        )
        p = self.request.query_params
        if q := p.get("q", "").strip():
            qs = qs.filter(Q(email__icontains=q) | Q(first_name__icontains=q) | Q(last_name__icontains=q) | Q(phone__icontains=q))
        if p.get("active") in ("true", "false"):
            qs = qs.filter(is_active=p["active"] == "true")
        return qs.order_by(self.ORDERINGS.get(p.get("ordering", ""), "-date_joined"), "id")

    def retrieve(self, request, *args, **kwargs):
        customer = self.get_object()
        orders = customer.orders.annotate(item_count=Coalesce(Sum("items__quantity"), 0)).order_by("-created_at")
        addresses = list(
            orders.values("first_name", "last_name", "street", "city", "postal_code", "phone").distinct()[:10]
        )
        return Response(
            {
                **self.get_serializer(customer).data,
                "addresses": addresses,
                "orders": s.AdminOrderListSerializer(orders[:50], many=True).data,
            }
        )

    def perform_update(self, serializer):
        obj = serializer.save()
        state = "Activated" if obj.is_active else "Deactivated"
        record(self.request, "update", "customers", f"{state} customer {obj.email}", obj=obj, changes={"is_active": obj.is_active})


# ---------- Staff ----------


class StaffAdminViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin, mixins.UpdateModelMixin, AdminViewSet):
    """Create staff, set roles and access, activate/deactivate, send password resets. Super admins only."""

    module = "staff"
    serializer_class = s.AdminStaffSerializer
    http_method_names = ["get", "post", "patch"]
    pagination_class = None

    def get_queryset(self):
        qs = User.objects.filter(Q(is_staff=True) | Q(is_superuser=True))
        if q := self.request.query_params.get("q", "").strip():
            qs = qs.filter(Q(email__icontains=q) | Q(first_name__icontains=q) | Q(last_name__icontains=q))
        if role := self.request.query_params.get("role"):
            qs = qs.filter(role=role)
        return qs.order_by("-is_active", "first_name", "email")

    def _guard(self, instance, data):
        me = self.request.user
        if instance.pk == me.pk and (data.get("is_active") is False or ("role" in data and data["role"] != instance.role) or "admin_modules" in data):
            raise ValidationError({"detail": "You can't change your own role, access or status. Ask another super admin."})
        losing_super = instance.role == Role.SUPER_ADMIN and (
            data.get("is_active") is False or ("role" in data and data["role"] != Role.SUPER_ADMIN)
        )
        if losing_super and not User.objects.filter(role=Role.SUPER_ADMIN, is_active=True, is_staff=True).exclude(pk=instance.pk).exists():
            raise ValidationError({"detail": "There must always be at least one active super admin."})
        if instance.is_superuser and not is_super_admin(me):
            raise ValidationError({"detail": "Only super admins can change this account."})

    @transaction.atomic
    def perform_create(self, serializer):
        user = serializer.save()
        record(self.request, "create", "staff", f"Created staff account {user.email} as {user.get_role_display()}", obj=user)
        if not user.has_usable_password():
            transaction.on_commit(lambda: send_password_reset(user))

    def perform_update(self, serializer):
        self._guard(serializer.instance, serializer.validated_data)
        changes = diff(serializer.instance, serializer.validated_data, ["role", "is_active", "email", "first_name", "last_name", "phone"])
        if "admin_modules" in serializer.validated_data:
            changes["admin_modules"] = [serializer.instance.admin_modules, serializer.validated_data["admin_modules"]]
        user = serializer.save()
        action_name = "permissions" if {"role", "admin_modules"} & set(changes) else "update"
        record(self.request, action_name, "staff", f"Updated staff account {user.email}", obj=user, changes=changes)

    @action(detail=True, methods=["post"], url_path="send-reset")
    def send_reset(self, request, pk=None):
        user = self.get_object()
        if not user.is_active:
            raise ValidationError({"detail": "Activate the account before sending a reset link."})
        send_password_reset(user)
        record(request, "password_reset", "staff", f"Sent a password reset link to {user.email}", obj=user)
        return Response({"detail": f"Password reset link sent to {user.email}."})


# ---------- Activity ----------


class ActivityViewSet(mixins.ListModelMixin, AdminViewSet):
    """GET /api/admin/activity/?actor=&module=&action=&q=&from=&to="""

    module = "activity"
    serializer_class = s.ActivityLogSerializer

    def get_queryset(self):
        qs = ActivityLog.objects.all()
        p = self.request.query_params
        if actor := p.get("actor"):
            qs = qs.filter(actor_id=actor)
        if module := p.get("module"):
            qs = qs.filter(module=module)
        if act := p.get("action"):
            qs = qs.filter(action=act)
        if q := p.get("q", "").strip():
            qs = qs.filter(Q(description__icontains=q) | Q(actor_email__icontains=q) | Q(object_repr__icontains=q))
        if p.get("from") or p.get("to"):
            _, _, start_dt, end_dt = parse_range(self.request)
            qs = qs.filter(created_at__gte=start_dt, created_at__lt=end_dt)
        return qs
