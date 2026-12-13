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

    def validate_items(self, items):
        if len(items) > 50:
            raise serializers.ValidationError("Too many lines in one order.")
        return items


class CheckoutSerializer(CartSerializer):
    email = serializers.EmailField()
    phone = serializers.RegexField(r"^\+?[\d\s-]{7,20}$", error_messages={"invalid": "Enter a valid phone number."})
    first_name = serializers.CharField(max_length=80)
    last_name = serializers.CharField(max_length=80)
    street = serializers.CharField(max_length=200)
    city = serializers.CharField(max_length=100)
    postal_code = serializers.CharField(max_length=20)
    payment_method = serializers.ChoiceField(choices=Order.PaymentMethod.choices)


class PromoCheckSerializer(serializers.Serializer):
    code = serializers.CharField(max_length=40)
    subtotal = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=0)


def order_payload(order: Order) -> dict:
    return {
        "reference": order.reference,
        "status": order.status,
        "statusLabel": order.get_status_display(),
        "paymentMethod": order.payment_method,
        "paymentStatus": order.payment_status,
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
