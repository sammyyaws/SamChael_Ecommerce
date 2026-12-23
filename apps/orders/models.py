import secrets
import string

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone

REFERENCE_ALPHABET = string.ascii_uppercase.replace("O", "").replace("I", "") + "23456789"


def new_reference() -> str:
    return "SC-" + "".join(secrets.choice(REFERENCE_ALPHABET) for _ in range(8))


def new_pickup_code() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


class Campaign(models.Model):
    """A promotional campaign that groups promo codes, e.g. "Black Friday 2026"."""

    name = models.CharField(max_length=120)
    description = models.TextField(blank=True)
    starts_at = models.DateTimeField(null=True, blank=True)
    ends_at = models.DateTimeField(null=True, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.name

    def is_running(self) -> bool:
        now = timezone.now()
        return self.is_active and not (self.starts_at and now < self.starts_at) and not (self.ends_at and now > self.ends_at)


class PromoCode(models.Model):
    class DiscountType(models.TextChoices):
        PERCENT = "percent", "Percentage off"
        FIXED = "fixed", "Fixed amount off"

    code = models.CharField(max_length=40, unique=True, help_text="Stored in capitals; shoppers can type any case.")
    description = models.CharField(max_length=200, blank=True)
    campaign = models.ForeignKey(Campaign, on_delete=models.SET_NULL, null=True, blank=True, related_name="codes")
    discount_type = models.CharField(max_length=10, choices=DiscountType.choices, default=DiscountType.PERCENT)
    percent_off = models.PositiveSmallIntegerField(null=True, blank=True, validators=[MinValueValidator(1), MaxValueValidator(90)])
    amount_off = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True, validators=[MinValueValidator(0)])
    max_discount = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True, help_text="Cap on the discount for percentage codes. Empty: no cap."
    )
    products = models.ManyToManyField("products.Product", blank=True, related_name="promo_codes", help_text="Limit to these products.")
    categories = models.ManyToManyField(
        "products.Category", blank=True, related_name="promo_codes", help_text="Limit to these categories (includes subcategories)."
    )
    min_subtotal = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    starts_at = models.DateTimeField(null=True, blank=True)
    ends_at = models.DateTimeField(null=True, blank=True)
    max_uses = models.PositiveIntegerField(null=True, blank=True, help_text="Leave empty for unlimited.")
    times_used = models.PositiveIntegerField(default=0, editable=False)
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["code"]

    def __str__(self):
        return f"{self.code} ({self.summary})"

    @property
    def summary(self) -> str:
        if self.discount_type == self.DiscountType.FIXED:
            return f"{self.amount_off} off"
        cap = f", up to {self.max_discount}" if self.max_discount else ""
        return f"{self.percent_off}% off{cap}"

    def clean(self):
        from django.core.exceptions import ValidationError

        if self.discount_type == self.DiscountType.PERCENT and not self.percent_off:
            raise ValidationError({"percent_off": "Enter the percentage."})
        if self.discount_type == self.DiscountType.FIXED and not self.amount_off:
            raise ValidationError({"amount_off": "Enter the amount."})

    def save(self, *args, **kwargs):
        self.code = self.code.strip().upper()
        super().save(*args, **kwargs)

    def problem(self, subtotal) -> str | None:
        """Why the code can't be used for this subtotal, or None if it can."""
        now = timezone.now()
        if not self.is_active or (self.starts_at and now < self.starts_at) or (self.ends_at and now > self.ends_at):
            return "That code isn't valid."
        if self.campaign_id and not self.campaign.is_running():
            return "That code isn't valid."
        if self.max_uses is not None and self.times_used >= self.max_uses:
            return "That code has been fully used."
        if subtotal < self.min_subtotal:
            return f"That code needs a subtotal of at least {self.min_subtotal}."
        return None


class Order(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        CONFIRMED = "confirmed", "Confirmed"
        PROCESSING = "processing", "Processing"
        READY = "ready", "Ready for fulfilment"
        SHIPPED = "shipped", "Shipped"
        READY_FOR_PICKUP = "ready_for_pickup", "Ready for pickup"
        DELIVERED = "delivered", "Delivered"
        PICKED_UP = "picked_up", "Picked up"
        CANCELLED = "cancelled", "Cancelled"
        RETURNED = "returned", "Returned"
        REFUNDED = "refunded", "Refunded"

    class Fulfilment(models.TextChoices):
        DELIVERY = "delivery", "Home delivery"
        PICKUP = "pickup", "Store pickup"

    class PaymentMethod(models.TextChoices):
        CARD = "card", "Card"
        MOMO = "momo", "Mobile Money"
        CASH_ON_DELIVERY = "cash_delivery", "Cash on delivery"
        CASH_ON_PICKUP = "cash_pickup", "Cash on pickup"
        BNPL = "bnpl", "Pay in 4"  # kept for old orders; not offered

    ONLINE_METHODS = ("card", "momo")

    class PaymentStatus(models.TextChoices):
        UNPAID = "unpaid", "Unpaid"
        PENDING = "pending", "Awaiting payment"
        PAID = "paid", "Paid"
        FAILED = "failed", "Payment failed"
        PARTIALLY_REFUNDED = "partially_refunded", "Partly refunded"
        REFUNDED = "refunded", "Refunded"

    reference = models.CharField(max_length=20, unique=True, default=new_reference, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="orders")

    email = models.EmailField()
    phone = models.CharField(max_length=30)
    first_name = models.CharField(max_length=80)
    last_name = models.CharField(max_length=80)
    street = models.CharField(max_length=200, blank=True)
    city = models.CharField(max_length=100, blank=True)
    postal_code = models.CharField(max_length=20, blank=True)

    delivery_zone = models.ForeignKey("store.DeliveryZone", on_delete=models.SET_NULL, null=True, blank=True, related_name="orders")
    delivery_zone_name = models.CharField(max_length=80, blank=True)
    rider = models.ForeignKey("store.Rider", on_delete=models.SET_NULL, null=True, blank=True, related_name="orders")
    tracking_number = models.CharField(max_length=80, blank=True)
    tracking_url = models.URLField(blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)
    received_by = models.CharField(max_length=80, blank=True, help_text="Who received the delivery.")
    failed_deliveries = models.PositiveSmallIntegerField(default=0)

    pickup_location = models.ForeignKey("store.PickupLocation", on_delete=models.SET_NULL, null=True, blank=True, related_name="orders")
    pickup_location_name = models.CharField(max_length=80, blank=True)
    pickup_code = models.CharField(max_length=6, blank=True, help_text="Given to the customer when the order is ready for pickup.")
    collected_at = models.DateTimeField(null=True, blank=True)
    collected_by = models.CharField(max_length=80, blank=True, help_text="Name of the person who collected it.")
    handed_over_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+", help_text="Staff member who handed it over."
    )

    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    fulfilment_method = models.CharField(max_length=10, choices=Fulfilment.choices, default=Fulfilment.DELIVERY)
    payment_method = models.CharField(max_length=20, choices=PaymentMethod.choices)
    payment_status = models.CharField(max_length=20, choices=PaymentStatus.choices, default=PaymentStatus.UNPAID)
    paid_at = models.DateTimeField(null=True, blank=True)
    amount_refunded = models.DecimalField(max_digits=10, decimal_places=2, default=0)

    currency = models.CharField(max_length=3)
    subtotal = models.DecimalField(max_digits=10, decimal_places=2)
    discount = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    shipping = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    tax = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    total = models.DecimalField(max_digits=10, decimal_places=2)
    promo_code = models.CharField(max_length=40, blank=True)

    notes = models.TextField(blank=True, help_text="Internal notes; not shown to the customer.")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["email"]), models.Index(fields=["status", "-created_at"])]

    def __str__(self):
        return self.reference

    @property
    def full_name(self) -> str:
        return f"{self.first_name} {self.last_name}".strip()

    @property
    def is_pickup(self) -> bool:
        return self.fulfilment_method == self.Fulfilment.PICKUP

    @property
    def pays_online(self) -> bool:
        return self.payment_method in self.ONLINE_METHODS

    @property
    def amount_paid(self):
        from decimal import Decimal

        return self.total if self.payment_status in (self.PaymentStatus.PAID, self.PaymentStatus.PARTIALLY_REFUNDED, self.PaymentStatus.REFUNDED) else Decimal(0)


class OrderItem(models.Model):
    """A line on an order. Name, SKU and price are copied so later product edits don't change past orders."""

    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="items")
    product = models.ForeignKey("products.Product", on_delete=models.SET_NULL, null=True, related_name="+")
    bundle = models.ForeignKey("products.Bundle", on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    product_name = models.CharField(max_length=160)
    sku = models.CharField(max_length=60)
    image_url = models.URLField(max_length=1000, blank=True)
    options = models.JSONField(default=dict, blank=True)
    unit_price = models.DecimalField(max_digits=10, decimal_places=2)
    quantity = models.PositiveIntegerField()
    line_total = models.DecimalField(max_digits=10, decimal_places=2)

    class Meta:
        ordering = ["id"]

    def __str__(self):
        return f"{self.quantity} × {self.product_name}"


class OrderStatusEvent(models.Model):
    """One entry in an order's history: who moved it to which status, and why."""

    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="events")
    from_status = models.CharField(max_length=20, blank=True)
    to_status = models.CharField(max_length=20, choices=Order.Status.choices)
    note = models.CharField(max_length=255, blank=True)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="+")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]

    def __str__(self):
        return f"{self.order}: {self.from_status or 'new'} → {self.to_status}"
