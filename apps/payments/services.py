"""Payment flows. Order payment state only changes through these functions."""

from decimal import Decimal

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.orders.models import Order

from . import paystack
from .models import Payment

CHANNELS = {"card": ["card"], "momo": ["mobile_money"]}


def online_methods_available() -> dict[str, bool]:
    from apps.store.models import StoreSettings

    store = StoreSettings.get()
    ready = paystack.is_configured()
    return {"card": ready and store.allow_card, "momo": ready and store.allow_momo}


def start_online_payment(order: Order) -> Payment:
    """Create a pending Paystack payment and return it with its authorization_url. Raises PaystackError."""
    payment = Payment.objects.create(
        order=order, provider=Payment.Provider.PAYSTACK, method=order.payment_method, amount=order.total - order.amount_paid, currency=order.currency
    )
    try:
        data = paystack.initialize(
            email=order.email,
            amount=payment.amount,
            currency=order.currency,
            reference=payment.reference,
            callback_url=f"{settings.FRONTEND_URL.rstrip('/')}/checkout/complete?reference={payment.reference}",
            channels=CHANNELS.get(order.payment_method, ["card", "mobile_money"]),
            metadata={"order_reference": order.reference, "cancel_action": f"{settings.FRONTEND_URL.rstrip('/')}/checkout/complete?reference={payment.reference}"},
        )
    except paystack.PaystackError as e:
        payment.status = Payment.Status.FAILED
        payment.message = str(e)[:255]
        payment.save(update_fields=["status", "message", "updated_at"])
        raise
    payment.authorization_url = data.get("authorization_url", "")
    payment.raw = data
    payment.save(update_fields=["authorization_url", "raw", "updated_at"])
    Order.objects.filter(pk=order.pk, payment_status=Order.PaymentStatus.UNPAID).update(payment_status=Order.PaymentStatus.PENDING)
    return payment


@transaction.atomic
def apply_paystack_result(payment: Payment, data: dict) -> Payment:
    """Update a payment from Paystack's transaction data (verify response or webhook). Safe to call twice."""
    payment = Payment.objects.select_for_update().select_related("order").get(pk=payment.pk)
    if payment.status == Payment.Status.SUCCESS:
        return payment
    order = Order.objects.select_for_update().get(pk=payment.order_id)
    result = data.get("status")
    payment.raw = data
    payment.provider_reference = str(data.get("id") or payment.provider_reference)
    payment.channel = data.get("channel") or payment.channel
    payment.message = (data.get("gateway_response") or data.get("message") or "")[:255]

    if result == "success":
        amount = paystack.from_minor(int(data.get("amount") or 0))
        if amount < payment.amount or (data.get("currency") or payment.currency) != payment.currency:
            payment.status = Payment.Status.FAILED
            payment.message = f"Amount or currency didn't match: got {amount} {data.get('currency')}."
            payment.save()
            _payment_failed(order, payment)
            return payment
        payment.status = Payment.Status.SUCCESS
        payment.paid_at = timezone.now()
        payment.save()
        _mark_paid(order, payment)
    elif result in ("failed", "abandoned", "reversed"):
        payment.status = {"failed": Payment.Status.FAILED, "abandoned": Payment.Status.ABANDONED, "reversed": Payment.Status.REVERSED}[result]
        payment.save()
        _payment_failed(order, payment)
    else:
        payment.save()
    return payment


def verify_payment(payment: Payment) -> Payment:
    if payment.provider != Payment.Provider.PAYSTACK or payment.status == Payment.Status.SUCCESS:
        return payment
    return apply_paystack_result(payment, paystack.verify(payment.reference))


def _mark_paid(order: Order, payment: Payment, actor=None) -> None:
    from apps.notifications.services import customer_payment_received, notify

    order.payment_status = Order.PaymentStatus.PAID
    order.paid_at = payment.paid_at or timezone.now()
    order.save(update_fields=["payment_status", "paid_at", "updated_at"])
    notify(
        "payment_received",
        f"Payment received for {order.reference}",
        f"{payment.amount} {payment.currency} via {payment.get_provider_display()} ({payment.method}).",
        link=f"/admin/orders/{order.reference}",
        module="orders",
        order=order,
    )
    transaction.on_commit(lambda: customer_payment_received(order))


def _payment_failed(order: Order, payment: Payment) -> None:
    from apps.notifications.services import notify

    if order.payment_status in (Order.PaymentStatus.PENDING, Order.PaymentStatus.UNPAID):
        order.payment_status = Order.PaymentStatus.FAILED
        order.save(update_fields=["payment_status", "updated_at"])
    notify(
        "payment_failed",
        f"Payment failed for {order.reference}",
        payment.message or payment.get_status_display(),
        link=f"/admin/orders/{order.reference}",
        module="orders",
        order=order,
    )


@transaction.atomic
def record_offline_payment(order: Order, *, actor, amount: Decimal | None = None, method: str = "cash", note: str = "") -> Payment:
    """Staff record cash collected on delivery or pickup (or a bank transfer)."""
    order = Order.objects.select_for_update().get(pk=order.pk)
    if order.payment_status == Order.PaymentStatus.PAID:
        raise ValidationError({"detail": "This order is already paid."})
    if order.status in (Order.Status.CANCELLED, Order.Status.REFUNDED):
        raise ValidationError({"detail": "This order was cancelled."})
    amount = amount if amount is not None else order.total
    if amount != order.total:
        raise ValidationError({"amount": f"Record the full order total ({order.total})."})
    payment = Payment.objects.create(
        order=order,
        provider=Payment.Provider.CASH if method == "cash" else Payment.Provider.MANUAL,
        method=order.payment_method if method == "cash" else "bank",
        amount=amount,
        currency=order.currency,
        status=Payment.Status.SUCCESS,
        note=note[:255],
        recorded_by=actor,
        paid_at=timezone.now(),
    )
    _mark_paid(order, payment, actor=actor)
    return payment


def refund_order(order: Order, *, actor, amount: Decimal | None = None, note: str = "") -> Payment:
    """Refund all or part of a paid order. Online payments are refunded through Paystack; cash refunds are recorded."""
    from apps.notifications.services import notify
    from apps.orders.status import change_status

    with transaction.atomic():
        order = Order.objects.select_for_update().get(pk=order.pk)
        paid = order.amount_paid - order.amount_refunded
        if paid <= 0:
            raise ValidationError({"detail": "There's nothing left to refund on this order."})
        amount = paid if amount is None else Decimal(amount)
        if amount <= 0 or amount > paid:
            raise ValidationError({"amount": f"Enter an amount up to {paid}."})
        charge = order.payments.filter(kind=Payment.Kind.CHARGE, status=Payment.Status.SUCCESS).order_by("-paid_at").first()
        if charge is None:
            raise ValidationError({"detail": "No successful payment found to refund."})

        refund = Payment(
            order=order,
            kind=Payment.Kind.REFUND,
            provider=charge.provider,
            method=charge.method,
            amount=amount,
            currency=order.currency,
            note=note[:255],
            recorded_by=actor,
        )
        if charge.provider == Payment.Provider.PAYSTACK:
            data = paystack.refund(transaction=charge.provider_reference or charge.reference, amount=amount, note=note)
            refund.provider_reference = str(data.get("id", ""))
            refund.raw = data
            refund.status = Payment.Status.SUCCESS if data.get("status") == "processed" else Payment.Status.PENDING
        else:
            refund.status = Payment.Status.SUCCESS
        refund.paid_at = timezone.now() if refund.status == Payment.Status.SUCCESS else None
        refund.save()

        order.amount_refunded += amount
        full = order.amount_refunded >= order.amount_paid
        order.payment_status = Order.PaymentStatus.PARTIALLY_REFUNDED if not full else order.payment_status
        order.save(update_fields=["amount_refunded", "payment_status", "updated_at"])
        if full and order.status in (Order.Status.CANCELLED, Order.Status.RETURNED):
            change_status(order, Order.Status.REFUNDED, actor=actor, note=note or f"Refunded {amount}")
        elif full:
            Order.objects.filter(pk=order.pk).update(payment_status=Order.PaymentStatus.REFUNDED)

    notify(
        "refund",
        f"Refund of {amount} {order.currency} for {order.reference}",
        note or ("Full refund" if full else "Partial refund"),
        link=f"/admin/orders/{order.reference}",
        module="orders",
        order=order,
    )
    return refund
