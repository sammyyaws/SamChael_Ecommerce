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
from .status import record_created
from .serializers import CartSerializer, CheckoutSerializer, PromoCheckSerializer, order_payload


class QuoteView(APIView):
    """POST /api/orders/quote/ {items, promo_code} → authoritative totals, no order created."""

    permission_classes = [permissions.AllowAny]

    def post(self, request):
        s = CartSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        quote = build_quote(s.validated_data["items"], s.validated_data["promo_code"])
        return Response(quote.as_dict())


@method_decorator(csrf_protect, name="dispatch")
class PromoCheckView(APIView):
    """POST /api/orders/promo/ {code, subtotal} → {code, percentOff} or 400."""

    permission_classes = [permissions.AllowAny]
    throttle_scope = "orders"

    def post(self, request):
        s = PromoCheckSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        promo = find_promo(s.validated_data["code"], s.validated_data["subtotal"])
        return Response({"code": promo.code, "percentOff": promo.percent_off})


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
        return Order.objects.filter(user=self.request.user).prefetch_related("items")[:50]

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
            locked = Product.objects.active().select_for_update(of=("self",)).filter(pk__in=ids)
            products = {p.pk: p for p in locked.prefetch_related("options", "images")}
            quote = build_quote(data["items"], data["promo_code"], products=products)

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
                currency=settings.STORE["CURRENCY"],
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

        # TODO: start payment with the provider (e.g. Paystack for card and mobile money) and return its checkout URL.
        payload = order_payload(order)
        payload["warnings"] = quote.warnings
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
        order = Order.objects.filter(reference=reference, email__iexact=email).prefetch_related("items").first()
        if order is None:
            return Response({"detail": "We couldn't find an order with those details."}, status=status.HTTP_404_NOT_FOUND)
        return Response(order_payload(order))
