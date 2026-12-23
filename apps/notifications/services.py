"""Staff alerts and customer order messages. Emails are sent after the database transaction commits."""

import logging

from django.conf import settings
from django.core.mail import send_mail
from django.db import transaction

from .models import Notification
from .sms import send_sms

log = logging.getLogger("samchael.notifications")

ALERT_SETTING = {
    "new_order": "alert_new_orders",
    "payment_received": "alert_payments",
    "payment_failed": "alert_payments",
    "refund": "alert_payments",
    "cancellation": "alert_cancellations",
    "low_stock": "alert_low_stock",
    "out_of_stock": "alert_low_stock",
    "support": "alert_support",
}


def _store():
    from apps.store.models import StoreSettings

    return StoreSettings.get()


def _mail(subject: str, body: str, to: list[str]) -> None:
    if not to:
        return
    try:
        send_mail(subject, body, settings.DEFAULT_FROM_EMAIL, to)
    except Exception:  # an email failure must never break the action that triggered it
        log.exception("Email %r to %s failed", subject, to)


def notify(kind: str, title: str, body: str = "", *, link: str = "", module: str = "orders", order=None) -> Notification:
    """Create a dashboard notification and email it to the staff alert list if that alert type is switched on."""
    n = Notification.objects.create(kind=kind, module=module, title=title[:200], body=body[:500], link=link, order=order)
    store = _store()
    if getattr(store, ALERT_SETTING.get(kind, ""), False):
        url = f"{settings.FRONTEND_URL.rstrip('/')}{link}" if link else ""
        text = f"{body}\n\n{url}".strip()
        transaction.on_commit(lambda: _mail(f"[{store.store_name}] {title}", text, store.alert_recipients))
    return n


# ---------- customer messages ----------


def _money(order, value) -> str:
    return f"{order.currency} {value:,.2f}"


def _order_lines(order) -> str:
    lines = [f"  {i.quantity} × {i.product_name}  {_money(order, i.line_total)}" for i in order.items.all()]
    lines.append(f"  Subtotal  {_money(order, order.subtotal)}")
    if order.discount:
        lines.append(f"  Discount  -{_money(order, order.discount)}")
    lines.append(f"  Delivery  {_money(order, order.shipping)}")
    lines.append(f"  Tax  {_money(order, order.tax)}")
    lines.append(f"  Total  {_money(order, order.total)}")
    return "\n".join(lines)


def _track_link(order) -> str:
    return f"{settings.FRONTEND_URL.rstrip('/')}/track?reference={order.reference}"


def _send_customer(order, subject: str, body: str, sms: str | None = None) -> None:
    store = _store()
    if not store.customer_order_emails:
        return
    signoff = f"\n\nQuestions? Reply to this email{f' or WhatsApp us on {store.whatsapp}' if store.whatsapp else ''}.\n{store.store_name}"
    _mail(f"{subject} · {order.reference}", f"Hi {order.first_name},\n\n{body}{signoff}", [order.email])
    if sms:
        send_sms(order.phone, sms)


def customer_order_placed(order) -> None:
    if order.is_pickup:
        how = f"You chose store pickup at {order.pickup_location_name}. We'll send your pickup code when it's ready."
    else:
        how = f"We'll deliver to {order.street}, {order.city}{f' ({order.delivery_zone_name})' if order.delivery_zone_name else ''}."
    pay = (
        "Please complete your payment to confirm the order."
        if order.pays_online and order.payment_status != "paid"
        else f"You'll pay {_money(order, order.total)} in cash on {'pickup' if order.is_pickup else 'delivery'}."
        if not order.pays_online
        else ""
    )
    _send_customer(
        order,
        "We've received your order",
        f"Thank you for your order {order.reference}.\n\n{_order_lines(order)}\n\n{how}\n{pay}\n\nTrack it any time: {_track_link(order)}",
        sms=f"{_store().store_name}: we've received order {order.reference} ({_money(order, order.total)}). Track: {_track_link(order)}",
    )


def customer_payment_received(order) -> None:
    _send_customer(order, "Payment received", f"We've received your payment of {_money(order, order.total)} for order {order.reference}. Thank you!")


STATUS_MESSAGES = {
    "confirmed": ("Your order is confirmed", "Good news: we've confirmed your order and we're getting it ready."),
    "shipped": ("Your order is on its way", "Your order has left us and is on its way to you."),
    "ready_for_pickup": ("Your order is ready for pickup", None),
    "delivered": ("Your order has been delivered", "Your order has been delivered. We hope you love it!"),
    "picked_up": ("Thanks for collecting your order", "You've collected your order. We hope you love it!"),
    "cancelled": ("Your order has been cancelled", "Your order has been cancelled. If you've paid, we'll be in touch about your refund."),
    "refunded": ("Your refund has been processed", "We've processed your refund. It can take a few days to show on your statement."),
}


def customer_status_update(order, status: str, note: str = "") -> None:
    if status not in STATUS_MESSAGES:
        return
    subject, body = STATUS_MESSAGES[status]
    sms = None
    if status == "ready_for_pickup":
        loc = order.pickup_location
        body = (
            f"Your order is ready to collect at {order.pickup_location_name}"
            f"{f', {loc.address}' if loc else ''}.\n\nYour pickup code is {order.pickup_code}. Show it when you collect."
            f"{f' Opening hours: {loc.opening_hours}' if loc and loc.opening_hours else ''}"
        )
        sms = f"{_store().store_name}: order {order.reference} is ready at {order.pickup_location_name}. Pickup code: {order.pickup_code}"
    if status == "shipped":
        if order.rider_id:
            body += f"\n\nDelivered by {order.rider.name}{f' ({order.rider.phone})' if order.rider.phone else ''}."
        if order.tracking_number:
            body += f"\nTracking number: {order.tracking_number}"
        if order.tracking_url:
            body += f"\nTrack the delivery: {order.tracking_url}"
        sms = f"{_store().store_name}: order {order.reference} is on its way."
    if status == "cancelled" and note:
        body += f"\n\nReason: {note}"
    _send_customer(order, subject, f"{body}\n\nOrder {order.reference}: {_track_link(order)}", sms=sms)
