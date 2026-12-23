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
    # Refunds need a payment to refund (use the refund action, which moves the order here when it's a full refund).
    if order.amount_paid <= 0:
        options = [s for s in options if s != S.REFUNDED]
    return options


def record_created(order: Order, actor=None) -> None:
    OrderStatusEvent.objects.create(order=order, from_status="", to_status=order.status, actor=actor, note="Order placed")


@transaction.atomic
def change_status(
    order: Order,
    to_status: str,
    *,
    actor=None,
    note: str = "",
    restock: bool = True,
    pickup_code: str = "",
    collected_by: str = "",
    received_by: str = "",
) -> Order:
    """
    Move an order to `to_status` if allowed.
    Cancelling puts the items back in stock. Returning puts them back too unless restock=False
    (e.g. damaged goods). Refunding marks the payment refunded.
    Ready for pickup creates the customer's pickup code; picking up needs that code.
    """
    from django.utils import timezone

    from apps.notifications.services import customer_status_update, notify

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
    if to_status == S.READY_FOR_PICKUP and not order.pickup_code:
        from .models import new_pickup_code

        order.pickup_code = new_pickup_code()
        fields.append("pickup_code")
    if to_status == S.PICKED_UP:
        if not pickup_code or pickup_code.strip() != order.pickup_code:
            raise ValidationError({"pickup_code": "That pickup code doesn't match this order."})
        order.collected_at = timezone.now()
        order.collected_by = (collected_by or order.full_name)[:80]
        order.handed_over_by = actor
        fields += ["collected_at", "collected_by", "handed_over_by"]
    if to_status == S.DELIVERED:
        order.delivered_at = timezone.now()
        order.received_by = received_by[:80]
        fields += ["delivered_at", "received_by"]
    order.save(update_fields=fields)
    OrderStatusEvent.objects.create(order=order, from_status=from_status, to_status=to_status, note=note[:255], actor=actor)

    if to_status == S.CANCELLED:
        notify(
            "cancellation",
            f"Order {order.reference} cancelled",
            note or ("Cancelled automatically" if actor is None else f"Cancelled by {actor.email}"),
            link=f"/admin/orders/{order.reference}",
            module="orders",
            order=order,
        )
    transaction.on_commit(lambda: customer_status_update(order, to_status, note))
    return order
