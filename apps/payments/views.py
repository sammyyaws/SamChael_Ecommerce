import json

from django.http import HttpResponse
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_exempt, csrf_protect
from rest_framework import permissions, status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.orders.models import Order

from . import paystack
from .models import Payment
from .services import apply_paystack_result, start_online_payment, verify_payment


def payment_payload(payment: Payment) -> dict:
    order = payment.order
    return {
        "reference": payment.reference,
        "status": payment.status,
        "message": payment.message,
        "orderReference": order.reference,
        "orderStatus": order.status,
        "paymentStatus": order.payment_status,
        "total": float(order.total),
        "currency": order.currency,
        "email": order.email,
    }


class VerifyPaymentView(APIView):
    """GET /api/payments/verify/?reference=PAY-... Called when the shopper comes back from Paystack."""

    permission_classes = [permissions.AllowAny]
    throttle_scope = "track"

    def get(self, request):
        ref = request.query_params.get("reference", "").strip()
        payment = Payment.objects.select_related("order").filter(reference=ref, kind=Payment.Kind.CHARGE).first()
        if payment is None:
            return Response({"detail": "Payment not found."}, status=status.HTTP_404_NOT_FOUND)
        try:
            payment = verify_payment(payment)
        except paystack.PaystackError as e:
            return Response({**payment_payload(payment), "detail": str(e)}, status=status.HTTP_502_BAD_GATEWAY)
        payment.order.refresh_from_db()
        return Response(payment_payload(payment))


@method_decorator(csrf_protect, name="dispatch")
class PayOrderView(APIView):
    """POST /api/orders/<ref>/pay/ {email} → a fresh Paystack link for an unpaid online order."""

    permission_classes = [permissions.AllowAny]
    throttle_scope = "orders"

    def post(self, request, reference):
        email = str(request.data.get("email", "")).strip()
        order = Order.objects.filter(reference=reference.upper(), email__iexact=email).first()
        if order is None:
            return Response({"detail": "We couldn't find that order."}, status=status.HTTP_404_NOT_FOUND)
        if not order.pays_online:
            raise ValidationError({"detail": "This order is paid in cash."})
        if order.payment_status in (Order.PaymentStatus.PAID, Order.PaymentStatus.REFUNDED, Order.PaymentStatus.PARTIALLY_REFUNDED):
            raise ValidationError({"detail": "This order is already paid."})
        if order.status != Order.Status.PENDING:
            raise ValidationError({"detail": "This order can no longer be paid online. Please contact us."})
        try:
            payment = start_online_payment(order)
        except paystack.PaystackError as e:
            return Response({"detail": str(e)}, status=status.HTTP_502_BAD_GATEWAY)
        return Response({"authorizationUrl": payment.authorization_url, "reference": payment.reference})


@method_decorator(csrf_exempt, name="dispatch")
class PaystackWebhookView(APIView):
    """POST /api/payments/paystack/webhook/ — set this URL in the Paystack dashboard."""

    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def post(self, request):
        raw = request.body
        if not paystack.valid_signature(raw, request.headers.get("X-Paystack-Signature", "")):
            return HttpResponse(status=401)
        event = json.loads(raw or b"{}")
        kind, data = event.get("event", ""), event.get("data") or {}
        if kind.startswith("charge."):
            payment = Payment.objects.filter(reference=data.get("reference"), kind=Payment.Kind.CHARGE).first()
            if payment:
                apply_paystack_result(payment, data)
        elif kind.startswith("refund."):
            refund_id = str(data.get("id") or data.get("refund_reference") or "")
            refund = Payment.objects.filter(kind=Payment.Kind.REFUND, provider_reference=refund_id).first()
            if refund and kind == "refund.processed":
                from django.utils import timezone

                Payment.objects.filter(pk=refund.pk).update(status=Payment.Status.SUCCESS, paid_at=timezone.now(), raw=data)
            elif refund and kind == "refund.failed":
                Payment.objects.filter(pk=refund.pk).update(status=Payment.Status.FAILED, raw=data, message="Refund failed at Paystack")
        return HttpResponse(status=200)
