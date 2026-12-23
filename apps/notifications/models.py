from django.conf import settings
from django.db import models


class Notification(models.Model):
    """A staff alert shown in the dashboard bell (and optionally emailed). Visible to staff with access to `module`."""

    class Kind(models.TextChoices):
        NEW_ORDER = "new_order", "New order"
        PAYMENT_RECEIVED = "payment_received", "Payment received"
        PAYMENT_FAILED = "payment_failed", "Payment failed"
        CANCELLATION = "cancellation", "Order cancelled"
        REFUND = "refund", "Refund"
        LOW_STOCK = "low_stock", "Low stock"
        OUT_OF_STOCK = "out_of_stock", "Out of stock"
        SUPPORT = "support", "Support request"
        OTHER = "other", "Other"

    kind = models.CharField(max_length=20, choices=Kind.choices)
    module = models.CharField(max_length=30)
    title = models.CharField(max_length=200)
    body = models.CharField(max_length=500, blank=True)
    link = models.CharField(max_length=200, blank=True, help_text="Dashboard path to open, e.g. /admin/orders/SC-XXXX.")
    order = models.ForeignKey("orders.Order", on_delete=models.CASCADE, null=True, blank=True, related_name="+")
    read_by = models.ManyToManyField(settings.AUTH_USER_MODEL, through="NotificationRead", related_name="read_notifications")
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return self.title


class NotificationRead(models.Model):
    notification = models.ForeignKey(Notification, on_delete=models.CASCADE)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    read_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["notification", "user"], name="unique_notification_read")]


class Broadcast(models.Model):
    """A promotional email sent to newsletter subscribers."""

    subject = models.CharField(max_length=150)
    body = models.TextField()
    audience = models.CharField(max_length=20, default="subscribers")
    recipients = models.PositiveIntegerField(default=0)
    sent_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name="+")
    sent_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-sent_at"]

    def __str__(self):
        return self.subject
