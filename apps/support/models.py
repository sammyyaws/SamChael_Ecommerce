import secrets

from django.conf import settings
from django.db import models


def new_ticket_reference() -> str:
    return "HELP-" + secrets.token_hex(3).upper()


class Ticket(models.Model):
    """A customer message or complaint from the Contact page."""

    class Category(models.TextChoices):
        ORDER = "order", "An order"
        DELIVERY = "delivery", "Delivery or pickup"
        RETURN = "return", "Return or refund"
        PRODUCT = "product", "A product"
        COMPLAINT = "complaint", "Complaint"
        OTHER = "other", "Something else"

    class Status(models.TextChoices):
        OPEN = "open", "Open"
        IN_PROGRESS = "in_progress", "In progress"
        WAITING = "waiting", "Waiting for customer"
        RESOLVED = "resolved", "Resolved"

    reference = models.CharField(max_length=20, unique=True, default=new_ticket_reference, editable=False)
    name = models.CharField(max_length=120)
    email = models.EmailField()
    phone = models.CharField(max_length=30, blank=True)
    order_reference = models.CharField(max_length=20, blank=True)
    order = models.ForeignKey("orders.Order", on_delete=models.SET_NULL, null=True, blank=True, related_name="tickets")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="tickets")
    category = models.CharField(max_length=20, choices=Category.choices, default=Category.OTHER)
    subject = models.CharField(max_length=160)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.OPEN)
    assigned_to = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="assigned_tickets", limit_choices_to={"is_staff": True}
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]
        indexes = [models.Index(fields=["status", "-updated_at"])]

    def __str__(self):
        return f"{self.reference}: {self.subject}"


class TicketMessage(models.Model):
    ticket = models.ForeignKey(Ticket, on_delete=models.CASCADE, related_name="messages")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    from_customer = models.BooleanField(default=True)
    internal = models.BooleanField(default=False, help_text="Internal notes are never emailed to the customer.")
    body = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]
