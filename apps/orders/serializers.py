from rest_framework import serializers

from .models import Order
from .pricing import MAX_QUANTITY


class CartLineSerializer(serializers.Serializer):
    product_id = serializers.IntegerField(min_value=1)
    quantity = serializers.IntegerField(min_value=1, max_value=MAX_QUANTITY)
    options = serializers.DictField(child=serializers.CharField(max_length=100), required=False, default=dict)
    bundle_id = serializers.IntegerField(min_value=1, required=False, allow_null=True)


class CartSerializer(serializers.Serializer):
    items = CartLineSerializer(many=True, allow_empty=False)
    promo_code = serializers.CharField(max_length=40, required=False, allow_blank=True, default="")
    fulfilment_method = serializers.ChoiceField(choices=Order.Fulfilment.choices, required=False, default=Order.Fulfilment.DELIVERY)
    delivery_zone = serializers.IntegerField(required=False, allow_null=True, min_value=1)
    pickup_location = serializers.IntegerField(required=False, allow_null=True, min_value=1)

    def validate_items(self, items):
        if len(items) > 50:
            raise serializers.ValidationError("Too many lines in one order.")
        return items


class CheckoutSerializer(CartSerializer):
    email = serializers.EmailField()
    phone = serializers.RegexField(r"^\+?[\d\s-]{7,20}$", error_messages={"invalid": "Enter a valid phone number."})
    first_name = serializers.CharField(max_length=80)
    last_name = serializers.CharField(max_length=80)
    street = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")
    city = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    postal_code = serializers.CharField(max_length=20, required=False, allow_blank=True, default="")
    payment_method = serializers.ChoiceField(choices=[c for c in Order.PaymentMethod.choices if c[0] != "bnpl"])

    def validate(self, attrs):
        from apps.payments.services import online_methods_available
        from apps.store.models import StoreSettings

        store = StoreSettings.get()
        pickup = attrs["fulfilment_method"] == Order.Fulfilment.PICKUP
        if not pickup:
            missing = {f: "This is required for delivery." for f in ("street", "city") if not attrs.get(f, "").strip()}
            if missing:
                raise serializers.ValidationError(missing)
        method = attrs["payment_method"]
        online = online_methods_available()
        allowed = {
            "card": online["card"],
            "momo": online["momo"],
            "cash_delivery": store.allow_cash_on_delivery and not pickup,
            "cash_pickup": store.allow_cash_on_pickup and pickup,
        }
        if not allowed.get(method):
            raise serializers.ValidationError({"payment_method": "That payment method isn't available for this order."})
        return attrs


class PromoCheckSerializer(serializers.Serializer):
    code = serializers.CharField(max_length=40)
    subtotal = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=0)
    items = CartLineSerializer(many=True, required=False)


def order_payload(order: Order) -> dict:
    return {
        "reference": order.reference,
        "status": order.status,
        "statusLabel": order.get_status_display(),
        "paymentMethod": order.payment_method,
        "paymentMethodLabel": order.get_payment_method_display(),
        "paymentStatus": order.payment_status,
        "paymentStatusLabel": order.get_payment_status_display(),
        "fulfilment": order.fulfilment_method,
        "deliveryZone": order.delivery_zone_name or None,
        "pickupLocation": (
            {
                "name": order.pickup_location_name,
                "address": order.pickup_location.address if order.pickup_location_id else "",
                "openingHours": order.pickup_location.opening_hours if order.pickup_location_id else "",
            }
            if order.is_pickup
            else None
        ),
        "pickupCode": order.pickup_code if order.status == Order.Status.READY_FOR_PICKUP else None,
        "trackingNumber": order.tracking_number or None,
        "trackingUrl": order.tracking_url or None,
        "timeline": [
            {"status": e.to_status, "label": Order.Status(e.to_status).label, "at": e.created_at.isoformat()} for e in order.events.all()
        ],
        "email": order.email,
        "currency": order.currency,
        "subtotal": float(order.subtotal),
        "discount": float(order.discount),
        "shipping": float(order.shipping),
        "tax": float(order.tax),
        "total": float(order.total),
        "promoCode": order.promo_code or None,
        "createdAt": order.created_at.isoformat(),
        "items": [
            {
                "productId": str(i.product_id) if i.product_id else None,
                "name": i.product_name,
                "sku": i.sku,
                "image": i.image_url,
                "options": i.options,
                "unitPrice": float(i.unit_price),
                "quantity": i.quantity,
                "lineTotal": float(i.line_total),
            }
            for i in order.items.all()
        ],
    }
