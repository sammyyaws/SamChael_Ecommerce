from django.conf import settings
from django.db import transaction
from django.db.models import F
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect
from rest_framework import permissions, status
from rest_framework.exceptions import ValidationError
from rest_framework.generics import ListAPIView
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.products.inventory import adjust_stock
from apps.products.models import Product, StockMovement

from .models import Order, OrderItem, PromoCode
from .pricing import build_quote, find_promo
from apps.notifications.services import customer_order_placed, notify
from apps.payments.paystack import PaystackError
from apps.payments.services import start_online_payment

from .status import record_created
from .serializers import CartSerializer, CheckoutSerializer, PromoCheckSerializer, order_payload


class QuoteView(APIView):
    """POST /api/orders/quote/ {items, promo_code} → authoritative totals, no order created."""

    permission_classes = [permissions.AllowAny]

    def post(self, request):
        s = CartSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        quote = build_quote(d["items"], d["promo_code"], fulfilment=d["fulfilment_method"], zone_id=d.get("delivery_zone"), pickup_id=d.get("pickup_location"))
        return Response(quote.as_dict())


@method_decorator(csrf_protect, name="dispatch")
class PromoCheckView(APIView):
    """POST /api/orders/promo/ {code, subtotal} → {code, percentOff} or 400."""

    permission_classes = [permissions.AllowAny]
    throttle_scope = "orders"

    def post(self, request):
        s = PromoCheckSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        promo = find_promo(d["code"], d["subtotal"])
        discount = None
        if d.get("items"):
            discount = float(build_quote(d["items"], promo.code).discount)
        return Response(
            {
                "code": promo.code,
                "discountType": promo.discount_type,
                "percentOff": promo.percent_off,
                "amountOff": float(promo.amount_off) if promo.amount_off is not None else None,
                "maxDiscount": float(promo.max_discount) if promo.max_discount is not None else None,
                "limited": promo.products.exists() or promo.categories.exists(),
                "summary": promo.summary,
                "discount": discount,
            }
        )


@method_decorator(csrf_protect, name="dispatch")
class OrderListCreateView(ListAPIView):
    """
    GET  /api/orders/  → the signed-in customer's orders.
    POST /api/orders/  → place an order (guests allowed). Prices are worked out here, not taken from the browser.
    """

    pagination_class = None

    def get_permissions(self):
        return [permissions.AllowAny()] if self.request.method == "POST" else [permissions.IsAuthenticated()]

    def get_throttles(self):
        if self.request.method == "POST":
            self.throttle_scope = "orders"
        return super().get_throttles()

    def get_queryset(self):
        return Order.objects.filter(user=self.request.user).select_related("pickup_location").prefetch_related("items", "events")[:50]

    def list(self, request, *args, **kwargs):
        return Response([order_payload(o) for o in self.get_queryset()])

    def post(self, request):
        s = CheckoutSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        data = s.validated_data
        user = request.user if request.user.is_authenticated else None

        with transaction.atomic():
            ids = {i["product_id"] for i in data["items"]}
            # Lock the rows so two shoppers can't buy the last piece at the same time.
            locked = Product.objects.active().select_related("category").select_for_update(of=("self",)).filter(pk__in=ids)
            products = {p.pk: p for p in locked.prefetch_related("options", "images")}
            quote = build_quote(
                data["items"],
                data["promo_code"],
                products=products,
                fulfilment=data["fulfilment_method"],
                zone_id=data.get("delivery_zone"),
                pickup_id=data.get("pickup_location"),
            )

            order = Order.objects.create(
                user=user,
                email=data["email"].strip().lower(),
                phone=data["phone"].strip(),
                first_name=data["first_name"].strip(),
                last_name=data["last_name"].strip(),
                street=data["street"].strip(),
                city=data["city"].strip(),
                postal_code=data["postal_code"].strip(),
                payment_method=data["payment_method"],
                fulfilment_method=quote.fulfilment,
                delivery_zone=quote.zone,
                delivery_zone_name=quote.zone.name if quote.zone else "",
                pickup_location=quote.pickup,
                pickup_location_name=quote.pickup.name if quote.pickup else "",
                currency=quote.currency,
                subtotal=quote.subtotal,
                discount=quote.discount,
                shipping=quote.shipping,
                tax=quote.tax,
                total=quote.total,
                promo_code=quote.promo.code if quote.promo else "",
            )
            for line in quote.lines:
                first_image = next(iter(line.product.images.all()), None)
                OrderItem.objects.create(
                    order=order,
                    product=line.product,
                    bundle=line.bundle,
                    product_name=line.product.name,
                    sku=line.product.sku,
                    image_url=first_image.image_src(request) if first_image else "",
                    options=line.options,
                    unit_price=line.unit_price,
                    quantity=line.quantity,
                    line_total=line.line_total,
                )
                adjust_stock(line.product, -line.quantity, StockMovement.Reason.SALE, order=order, note=f"Order {order.reference}")
            record_created(order, actor=user)
            if quote.promo:
                PromoCode.objects.filter(pk=quote.promo.pk).update(times_used=F("times_used") + 1)

            notify(
                "new_order",
                f"New order {order.reference}",
                f"{order.full_name} · {order.currency} {order.total} · {order.get_payment_method_display()} · {order.get_fulfilment_method_display()}",
                link=f"/admin/orders/{order.reference}",
                module="orders",
                order=order,
            )

        payment_info = None
        if order.pays_online:
            try:
                payment = start_online_payment(order)
                payment_info = {"authorizationUrl": payment.authorization_url, "reference": payment.reference}
            except PaystackError as e:
                payment_info = {"error": str(e)}
        transaction.on_commit(lambda: customer_order_placed(order))
        order.refresh_from_db()
        payload = order_payload(order)
        payload["warnings"] = quote.warnings
        payload["payment"] = payment_info
        return Response(payload, status=status.HTTP_201_CREATED)


class TrackOrderView(APIView):
    """GET /api/orders/track/?reference=SC-XXXX&email=... → order status for guests. Both must match."""

    permission_classes = [permissions.AllowAny]
    throttle_scope = "track"

    def get(self, request):
        reference = request.query_params.get("reference", "").strip().upper()
        email = request.query_params.get("email", "").strip()
        if not reference or not email:
            raise ValidationError({"detail": "Enter your order reference and email."})
        order = (
            Order.objects.filter(reference=reference, email__iexact=email)
            .select_related("pickup_location")
            .prefetch_related("items", "events")
            .first()
        )
        if order is None:
            return Response({"detail": "We couldn't find an order with those details."}, status=status.HTTP_404_NOT_FOUND)
        return Response(order_payload(order))
