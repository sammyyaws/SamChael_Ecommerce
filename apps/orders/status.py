"""Order status rules. Change status only through change_status() so history and stock stay right."""

from django.db import transaction
from rest_framework.exceptions import ValidationError

from apps.products.inventory import adjust_stock
from apps.products.models import StockMovement

from .models import Order, OrderStatusEvent

S = Order.Status

# Which statuses an order can move to next.
TRANSITIONS: dict[str, list[str]] = {
    S.PENDING: [S.CONFIRMED, S.CANCELLED],
    S.CONFIRMED: [S.PROCESSING, S.CANCELLED],
    S.PROCESSING: [S.READY, S.CANCELLED],
    S.READY: [S.SHIPPED, S.READY_FOR_PICKUP, S.CANCELLED],
    S.SHIPPED: [S.DELIVERED, S.RETURNED],
    S.READY_FOR_PICKUP: [S.PICKED_UP, S.CANCELLED],
    S.DELIVERED: [S.RETURNED],
    S.PICKED_UP: [S.RETURNED],
    S.RETURNED: [S.REFUNDED],
    S.CANCELLED: [S.REFUNDED],
    S.REFUNDED: [],
}

# Statuses that don't count as sales.
NON_SALE_STATUSES = [S.CANCELLED, S.RETURNED, S.REFUNDED]


def allowed_next(order: Order) -> list[str]:
    options = TRANSITIONS.get(order.status, [])
    # Delivery orders ship; pickup orders wait for collection.
    if order.fulfilment_method == Order.Fulfilment.DELIVERY:
        options = [s for s in options if s not in (S.READY_FOR_PICKUP, S.PICKED_UP)]
    else:
        options = [s for s in options if s not in (S.SHIPPED, S.DELIVERED)]
    # Refunds need a payment to refund.
    if order.payment_status != Order.PaymentStatus.PAID:
        options = [s for s in options if s != S.REFUNDED]
    return options


def record_created(order: Order, actor=None) -> None:
    OrderStatusEvent.objects.create(order=order, from_status="", to_status=order.status, actor=actor, note="Order placed")


@transaction.atomic
def change_status(order: Order, to_status: str, *, actor=None, note: str = "", restock: bool = True) -> Order:
    """
    Move an order to `to_status` if allowed.
    Cancelling puts the items back in stock. Returning puts them back too unless restock=False
    (e.g. damaged goods). Refunding marks the payment refunded.
    """
    order = Order.objects.select_for_update().get(pk=order.pk)
    if to_status not in allowed_next(order):
        raise ValidationError(
            {"status": f"An order that is {order.get_status_display().lower()} can't be moved to {S(to_status).label.lower()}."}
        )
    from_status = order.status

    if to_status in (S.CANCELLED, S.RETURNED):
        reason = StockMovement.Reason.RELEASE if to_status == S.CANCELLED else StockMovement.Reason.RETURN
        if to_status == S.CANCELLED or restock:
            for item in order.items.exclude(product=None):
                adjust_stock(item.product_id, item.quantity, reason, actor=actor, order=order, note=f"Order {order.reference}")

    order.status = to_status
    fields = ["status", "updated_at"]
    if to_status == S.REFUNDED:
        order.payment_status = Order.PaymentStatus.REFUNDED
        fields.append("payment_status")
    order.save(update_fields=fields)
    OrderStatusEvent.objects.create(order=order, from_status=from_status, to_status=to_status, note=note[:255], actor=actor)
    return order
