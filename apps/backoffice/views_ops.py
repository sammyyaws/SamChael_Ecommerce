"""Admin API for delivery & pickup, payments, notifications and store settings."""

from django.conf import settings
from django.core.mail import send_mass_mail
from django.db import transaction
from django.db.models import Count, DecimalField, Exists, OuterRef, Q, Sum, Value
from django.db.models.functions import Coalesce
from rest_framework import mixins, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.notifications.models import Broadcast, Notification, NotificationRead
from apps.orders.models import Order
from apps.orders.status import change_status
from apps.payments import paystack
from apps.payments.models import Payment
from apps.store.models import DeliveryZone, PickupLocation, Rider, StoreSettings
from apps.users.models import Subscriber
from apps.users.roles import access_for

from .audit import diff, record
from .serializers import AdminOrderDetailSerializer
from .views import AdminViewMixin, AdminViewSet, parse_range

MONEY = DecimalField(max_digits=14, decimal_places=2)


class CrudViewSet(
    mixins.ListModelMixin, mixins.RetrieveModelMixin, mixins.CreateModelMixin, mixins.UpdateModelMixin, mixins.DestroyModelMixin, AdminViewSet
):
    """List/create/update/delete with an audit entry for each change."""

    pagination_class = None
    label = "item"

    def perform_create(self, serializer):
        obj = serializer.save()
        record(self.request, "create", self.module, f"Created {self.label} {obj}", obj=obj)

    def perform_update(self, serializer):
        changes = diff(serializer.instance, serializer.validated_data, list(serializer.validated_data))
        obj = serializer.save()
        record(self.request, "update", self.module, f"Updated {self.label} {obj}", obj=obj, changes=changes)

    def perform_destroy(self, instance):
        name = str(instance)
        instance.delete()
        record(self.request, "delete", self.module, f"Deleted {self.label} {name}")


# ---------- Delivery & pickup ----------


class RiderSerializer(serializers.ModelSerializer):
    active_deliveries = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Rider
        fields = ["id", "name", "phone", "company", "is_active", "active_deliveries"]


class RiderViewSet(CrudViewSet):
    module = "delivery"
    label = "rider"
    serializer_class = RiderSerializer

    def get_queryset(self):
        return Rider.objects.annotate(active_deliveries=Count("orders", filter=Q(orders__status=Order.Status.SHIPPED)))

    def perform_destroy(self, instance):
        if instance.orders.exists():
            raise ValidationError({"detail": "This rider has deliveries on record. Mark them inactive instead."})
        super().perform_destroy(instance)


class DeliveryZoneSerializer(serializers.ModelSerializer):
    class Meta:
        model = DeliveryZone
        fields = ["id", "name", "areas", "fee", "free_over", "estimated_days", "is_active", "position"]


class DeliveryZoneViewSet(CrudViewSet):
    module = "delivery"
    label = "delivery zone"
    serializer_class = DeliveryZoneSerializer
    queryset = DeliveryZone.objects.all()


class PickupLocationSerializer(serializers.ModelSerializer):
    class Meta:
        model = PickupLocation
        fields = ["id", "name", "address", "city", "phone", "opening_hours", "instructions", "is_active", "position"]


class PickupLocationViewSet(CrudViewSet):
    module = "delivery"
    label = "pickup location"
    serializer_class = PickupLocationSerializer
    queryset = PickupLocation.objects.all()


class PickupViewSet(AdminViewSet):
    """Look up a pickup code and hand the order over."""

    module = "delivery"

    def _order(self, **filters):
        return Order.objects.filter(fulfilment_method=Order.Fulfilment.PICKUP, **filters).first()

    @action(detail=False, methods=["get"])
    def lookup(self, request):
        code = request.query_params.get("code", "").strip()
        order = self._order(pickup_code=code, status=Order.Status.READY_FOR_PICKUP) if len(code) == 6 else None
        if order is None:
            return Response({"detail": "No order is waiting for collection with that code."}, status=status.HTTP_404_NOT_FOUND)
        return Response({"reference": order.reference, "customer_name": order.full_name, "total": order.total, "payment_status": order.payment_status, "payment_method": order.payment_method})

    @action(detail=False, methods=["post"], url_path=r"(?P<reference>[^/.]+)/collect")
    def collect(self, request, reference=None):
        from apps.payments.services import record_offline_payment

        order = self._order(reference=reference.upper())
        if order is None:
            return Response({"detail": "Pickup order not found."}, status=status.HTTP_404_NOT_FOUND)
        code = str(request.data.get("code", "")).strip()
        with transaction.atomic():
            order = change_status(
                order,
                Order.Status.PICKED_UP,
                actor=request.user,
                pickup_code=code,
                collected_by=str(request.data.get("collected_by", "")),
                note=str(request.data.get("note", ""))[:200],
            )
            if request.data.get("collect_cash") and order.payment_method == Order.PaymentMethod.CASH_ON_PICKUP and order.payment_status != "paid":
                record_offline_payment(order, actor=request.user, note="Collected at pickup")
        record(request, "status", "delivery", f"Handed over {order.reference} to {order.collected_by}", obj=order)
        return Response(AdminOrderDetailSerializer(Order.objects.get(pk=order.pk), context={"request": request}).data)


# ---------- Payments ----------


class PaymentSerializer(serializers.ModelSerializer):
    order_reference = serializers.CharField(source="order.reference", read_only=True)
    customer_name = serializers.CharField(source="order.full_name", read_only=True)
    provider_label = serializers.CharField(source="get_provider_display", read_only=True)
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    kind_label = serializers.CharField(source="get_kind_display", read_only=True)
    recorded_by_email = serializers.EmailField(source="recorded_by.email", read_only=True, default=None)

    class Meta:
        model = Payment
        fields = [
            "id",
            "reference",
            "order_reference",
            "customer_name",
            "kind",
            "kind_label",
            "provider",
            "provider_label",
            "method",
            "channel",
            "provider_reference",
            "amount",
            "currency",
            "status",
            "status_label",
            "message",
            "note",
            "recorded_by_email",
            "paid_at",
            "created_at",
        ]


class PaymentAdminViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, AdminViewSet):
    """GET /api/admin/payments/?status=&provider=&method=&kind=&q=&from=&to="""

    module = "payments"
    serializer_class = PaymentSerializer

    def get_queryset(self):
        qs = Payment.objects.select_related("order", "recorded_by")
        p = self.request.query_params
        for field in ("status", "provider", "method", "kind"):
            if value := p.get(field):
                qs = qs.filter(**{field: value})
        if q := p.get("q", "").strip():
            qs = qs.filter(Q(reference__icontains=q) | Q(provider_reference__icontains=q) | Q(order__reference__icontains=q) | Q(order__email__icontains=q))
        if p.get("from") or p.get("to"):
            _, _, start_dt, end_dt = parse_range(self.request)
            qs = qs.filter(created_at__gte=start_dt, created_at__lt=end_dt)
        return qs

    @action(detail=True, methods=["post"])
    def verify(self, request, pk=None):
        from apps.payments.services import verify_payment

        payment = self.get_object()
        try:
            payment = verify_payment(payment)
        except paystack.PaystackError as e:
            raise ValidationError({"detail": str(e)})
        record(request, "payment", "payments", f"Re-checked payment {payment.reference} with Paystack: {payment.status}", obj=payment.order)
        return Response(self.get_serializer(payment).data)

    @action(detail=False, methods=["get"])
    def summary(self, request):
        """Reconciliation: money in and out by method, and orders whose payment doesn't add up."""
        _, _, start_dt, end_dt = parse_range(request)
        payments = Payment.objects.filter(created_at__gte=start_dt, created_at__lt=end_dt)
        by_method = (
            payments.filter(status=Payment.Status.SUCCESS)
            .values("kind", "provider", "method")
            .annotate(total=Sum("amount"), count=Count("id"))
            .order_by("kind", "provider", "method")
        )
        by_status = payments.filter(kind=Payment.Kind.CHARGE).values("status").annotate(total=Sum("amount"), count=Count("id")).order_by("status")
        received = payments.filter(kind=Payment.Kind.CHARGE, status=Payment.Status.SUCCESS).aggregate(t=Coalesce(Sum("amount"), Value(0, output_field=MONEY)))["t"]
        refunded = payments.filter(kind=Payment.Kind.REFUND, status=Payment.Status.SUCCESS).aggregate(t=Coalesce(Sum("amount"), Value(0, output_field=MONEY)))["t"]
        done = [Order.Status.DELIVERED, Order.Status.PICKED_UP]
        cash_due = Order.objects.filter(status__in=done, payment_status__in=["unpaid", "pending", "failed"])
        has_success = Payment.objects.filter(order=OuterRef("pk"), kind=Payment.Kind.CHARGE, status=Payment.Status.SUCCESS)
        paid_without_payment = Order.objects.filter(payment_status="paid").annotate(ok=Exists(has_success)).filter(ok=False)
        return Response(
            {
                "received": received,
                "refunded": refunded,
                "net": received - refunded,
                "by_method": list(by_method),
                "by_status": list(by_status),
                "completed_but_unpaid": [
                    {"reference": o.reference, "customer_name": o.full_name, "total": o.total, "payment_method": o.get_payment_method_display(), "status": o.get_status_display()}
                    for o in cash_due.order_by("-created_at")[:50]
                ],
                "paid_without_payment_record": [o.reference for o in paid_without_payment[:50]],
                "paystack_configured": paystack.is_configured(),
            }
        )


# ---------- Notifications ----------


class NotificationViewSet(mixins.ListModelMixin, AdminViewSet):
    """The dashboard bell: alerts for the sections this staff member can see."""

    module = "dashboard"
    view_level_actions = ("read", "read_all")

    def get_queryset(self):
        modules = list(access_for(self.request.user))
        mine = NotificationRead.objects.filter(notification=OuterRef("pk"), user=self.request.user)
        return Notification.objects.filter(module__in=modules).annotate(is_read=Exists(mine))

    def list(self, request, *args, **kwargs):
        qs = self.get_queryset()
        if request.query_params.get("unread") == "true":
            qs = qs.filter(is_read=False)
        page = self.paginate_queryset(qs)
        data = [
            {"id": n.id, "kind": n.kind, "kind_label": n.get_kind_display(), "title": n.title, "body": n.body, "link": n.link, "is_read": n.is_read, "created_at": n.created_at}
            for n in page
        ]
        response = self.get_paginated_response(data)
        response.data["unread"] = self.get_queryset().filter(is_read=False).count()
        return response

    def _mark(self, notifications):
        NotificationRead.objects.bulk_create(
            [NotificationRead(notification_id=n, user=self.request.user) for n in notifications], ignore_conflicts=True
        )

    @action(detail=False, methods=["post"])
    def read(self, request):
        ids = [i for i in request.data.get("ids", []) if isinstance(i, int)]
        self._mark(self.get_queryset().filter(pk__in=ids).values_list("pk", flat=True))
        return Response(status=204)

    @action(detail=False, methods=["post"], url_path="read-all")
    def read_all(self, request):
        self._mark(self.get_queryset().filter(is_read=False).values_list("pk", flat=True))
        return Response(status=204)


class BroadcastSerializer(serializers.ModelSerializer):
    sent_by_email = serializers.EmailField(source="sent_by.email", read_only=True, default=None)

    class Meta:
        model = Broadcast
        fields = ["id", "subject", "body", "audience", "recipients", "sent_by_email", "sent_at"]
        read_only_fields = ["recipients", "sent_at"]


class BroadcastViewSet(mixins.ListModelMixin, mixins.CreateModelMixin, AdminViewSet):
    """Promotional emails to newsletter subscribers. Each email has its own unsubscribe link."""

    module = "promotions"
    serializer_class = BroadcastSerializer
    pagination_class = None

    def get_queryset(self):
        return Broadcast.objects.select_related("sent_by")[:100]

    def perform_create(self, serializer):
        subs = list(Subscriber.objects.filter(is_active=True).values_list("email", "token"))
        if not subs:
            raise ValidationError({"detail": "There are no subscribers to send to yet."})
        d = serializer.validated_data
        store = StoreSettings.get()
        api = settings.API_PUBLIC_URL.rstrip("/")
        messages = [
            (d["subject"], f"{d['body']}\n\n—\n{store.store_name}\nUnsubscribe: {api}/newsletter/unsubscribe/?token={token}", settings.DEFAULT_FROM_EMAIL, [email])
            for email, token in subs
        ]
        send_mass_mail(messages, fail_silently=False)
        broadcast = serializer.save(sent_by=self.request.user, recipients=len(subs), audience="subscribers")
        record(self.request, "broadcast", "promotions", f"Sent “{broadcast.subject}” to {len(subs)} subscribers", obj=broadcast)


# ---------- Store settings ----------


class StoreSettingsSerializer(serializers.ModelSerializer):
    logo_src = serializers.SerializerMethodField()

    class Meta:
        model = StoreSettings
        exclude = ["id"]
        extra_kwargs = {"logo": {"write_only": True, "required": False}}

    def get_logo_src(self, obj):
        request = self.context.get("request")
        return request.build_absolute_uri(obj.logo.url) if obj.logo and request else None

    def validate_staff_alert_emails(self, value):
        from django.core.validators import validate_email

        for email in [e.strip() for e in value.replace(";", ",").split(",") if e.strip()]:
            try:
                validate_email(email)
            except Exception:
                raise serializers.ValidationError(f"{email} isn't a valid email address.")
        return value


class StoreSettingsView(AdminViewMixin, APIView):
    module = "settings"
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def _payload(self, request, obj):
        return {
            **StoreSettingsSerializer(obj, context={"request": request}).data,
            "integrations": {
                "paystack_configured": paystack.is_configured(),
                "paystack_webhook_url": f"{settings.API_PUBLIC_URL.rstrip('/')}/payments/paystack/webhook/",
                "sms_backend": settings.SMS_BACKEND.rsplit(".", 1)[-1],
                "email_backend": settings.EMAIL_BACKEND.rsplit(".", 1)[-1],
            },
        }

    def get(self, request):
        return Response(self._payload(request, StoreSettings.get()))

    def patch(self, request):
        obj = StoreSettings.get()
        ser = StoreSettingsSerializer(obj, data=request.data, partial=True, context={"request": request})
        ser.is_valid(raise_exception=True)
        changes = diff(obj, ser.validated_data, [f for f in ser.validated_data if f != "logo"])
        obj = ser.save()
        record(request, "settings", "settings", "Updated store settings", changes=changes)
        return Response(self._payload(request, StoreSettings.get()))
