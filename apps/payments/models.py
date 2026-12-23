import secrets

from django.conf import settings
from django.db import models


def new_payment_reference() -> str:
    return "PAY-" + secrets.token_hex(8).upper()


class Payment(models.Model):
    """One money movement for an order: a charge (online or cash) or a refund."""

    class Kind(models.TextChoices):
        CHARGE = "charge", "Payment"
        REFUND = "refund", "Refund"

    class Provider(models.TextChoices):
        PAYSTACK = "paystack", "Paystack"
        CASH = "cash", "Cash"
        MANUAL = "manual", "Manual (bank transfer, etc.)"

    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        SUCCESS = "success", "Successful"
        FAILED = "failed", "Failed"
        ABANDONED = "abandoned", "Abandoned"
        REVERSED = "reversed", "Reversed"

    order = models.ForeignKey("orders.Order", on_delete=models.PROTECT, related_name="payments")
    kind = models.CharField(max_length=10, choices=Kind.choices, default=Kind.CHARGE)
    provider = models.CharField(max_length=10, choices=Provider.choices)
    method = models.CharField(max_length=20, help_text="card, momo, cash_delivery, cash_pickup or bank")
    channel = models.CharField(max_length=40, blank=True, help_text="As reported by the provider, e.g. card or mobile_money.")
    reference = models.CharField(max_length=40, unique=True, default=new_payment_reference)
    provider_reference = models.CharField(max_length=80, blank=True, help_text="The provider's transaction or refund id.")
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    currency = models.CharField(max_length=3)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING)
    message = models.CharField(max_length=255, blank=True, help_text="Provider's message, e.g. why it failed.")
    authorization_url = models.URLField(max_length=500, blank=True)
    note = models.CharField(max_length=255, blank=True)
    recorded_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    raw = models.JSONField(default=dict, blank=True, help_text="Last response from the provider, for reconciliation.")
    paid_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [models.Index(fields=["status", "-created_at"]), models.Index(fields=["provider", "-created_at"])]

    def __str__(self):
        return f"{self.reference} {self.get_kind_display()} {self.amount} {self.currency} ({self.status})"
