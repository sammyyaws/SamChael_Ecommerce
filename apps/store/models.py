from decimal import Decimal

from django.conf import settings
from django.core.cache import cache
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

SETTINGS_CACHE_KEY = "store-settings"


class Currency(models.TextChoices):
    GHS = "GHS", "Ghana cedi (GH₵)"
    USD = "USD", "US dollar ($)"
    NGN = "NGN", "Nigerian naira (₦)"
    KES = "KES", "Kenyan shilling (KSh)"
    ZAR = "ZAR", "South African rand (R)"


class StoreSettings(models.Model):
    """One row of store-wide settings, edited from the dashboard. Use StoreSettings.get()."""

    store_name = models.CharField(max_length=80, default="SamChael")
    tagline = models.CharField(max_length=160, blank=True)
    logo = models.ImageField(upload_to="store/", blank=True)
    contact_email = models.EmailField(blank=True)
    contact_phone = models.CharField(max_length=30, blank=True)
    whatsapp = models.CharField(max_length=30, blank=True, help_text="Number with country code, e.g. +233 20 000 0000.")
    address = models.CharField(max_length=255, blank=True)
    operating_hours = models.TextField(blank=True, help_text="One line per day or range, e.g. Mon–Fri: 9am–6pm.")
    instagram = models.URLField(blank=True)
    tiktok = models.URLField(blank=True)

    currency = models.CharField(
        max_length=3,
        choices=Currency.choices,
        default=Currency.USD,
        help_text="Also set NEXT_PUBLIC_CURRENCY on the website so prices display in the same currency.",
    )
    tax_rate = models.DecimalField(
        max_digits=5, decimal_places=4, default=Decimal("0.08"), validators=[MinValueValidator(0), MaxValueValidator(1)],
        help_text="0.08 means 8%. Applied after discounts.",
    )
    tax_label = models.CharField(max_length=40, default="Tax")
    free_shipping_threshold = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True, help_text="Orders at or above this get free delivery. Empty: never."
    )

    allow_card = models.BooleanField("accept card (Paystack)", default=True)
    allow_momo = models.BooleanField("accept Mobile Money (Paystack)", default=True)
    allow_cash_on_delivery = models.BooleanField(default=True)
    allow_cash_on_pickup = models.BooleanField(default=True)
    allow_pickup = models.BooleanField("offer store pickup", default=True)

    staff_alert_emails = models.TextField(blank=True, help_text="Emails that receive staff alerts, separated by commas.")
    alert_new_orders = models.BooleanField(default=True)
    alert_low_stock = models.BooleanField(default=True)
    alert_payments = models.BooleanField(default=True)
    alert_cancellations = models.BooleanField(default=True)
    alert_support = models.BooleanField(default=True)
    customer_order_emails = models.BooleanField(default=True, help_text="Email customers when their order is placed or changes.")
    customer_order_sms = models.BooleanField(default=False, help_text="Also text customers (needs an SMS provider).")
    sms_sender_id = models.CharField(max_length=11, blank=True, help_text="Name shown as the SMS sender, up to 11 letters.")

    staff_session_hours = models.PositiveIntegerField(
        default=12, validators=[MinValueValidator(1), MaxValueValidator(720)], help_text="Staff are signed out after this long."
    )
    unpaid_order_hours = models.PositiveIntegerField(
        default=48, help_text="Online-payment orders still unpaid after this long are cancelled and their stock released."
    )

    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = verbose_name_plural = "store settings"

    def __str__(self):
        return "Store settings"

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)
        cache.delete(SETTINGS_CACHE_KEY)

    @classmethod
    def get(cls) -> "StoreSettings":
        obj = cache.get(SETTINGS_CACHE_KEY)
        if obj is None:
            store = settings.STORE
            obj, _ = cls.objects.get_or_create(
                pk=1,
                defaults={
                    "currency": store["CURRENCY"],
                    "tax_rate": Decimal(str(store["TAX_RATE"])),
                    "free_shipping_threshold": Decimal(str(store["FREE_SHIPPING_THRESHOLD"])) if store["FREE_SHIPPING_THRESHOLD"] else None,
                    "store_name": settings.STORE_NAME,
                },
            )
            cache.set(SETTINGS_CACHE_KEY, obj, 300)
        return obj

    @property
    def alert_recipients(self) -> list[str]:
        return [e.strip() for e in self.staff_alert_emails.replace(";", ",").split(",") if e.strip()]


class DeliveryZone(models.Model):
    name = models.CharField(max_length=80, help_text='e.g. "Accra & Tema".')
    areas = models.TextField(blank=True, help_text="Towns or areas covered, shown to shoppers.")
    fee = models.DecimalField(max_digits=10, decimal_places=2, validators=[MinValueValidator(0)])
    free_over = models.DecimalField(
        max_digits=10, decimal_places=2, null=True, blank=True, help_text="Free delivery at or above this subtotal. Empty: use the store setting."
    )
    estimated_days = models.CharField(max_length=40, blank=True, help_text='e.g. "1–2 business days".')
    is_active = models.BooleanField(default=True)
    position = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["position", "name"]

    def __str__(self):
        return self.name


class PickupLocation(models.Model):
    name = models.CharField(max_length=80)
    address = models.CharField(max_length=255)
    city = models.CharField(max_length=80, blank=True)
    phone = models.CharField(max_length=30, blank=True)
    opening_hours = models.TextField(blank=True)
    instructions = models.CharField(max_length=255, blank=True, help_text="Shown to the customer, e.g. what to bring.")
    is_active = models.BooleanField(default=True)
    position = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["position", "name"]

    def __str__(self):
        return self.name


class Rider(models.Model):
    """Someone who delivers orders: a staff rider or an external courier."""

    name = models.CharField(max_length=80)
    phone = models.CharField(max_length=30, blank=True)
    company = models.CharField(max_length=80, blank=True, help_text="Courier company, if any.")
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["-is_active", "name"]

    def __str__(self):
        return f"{self.name} ({self.company})" if self.company else self.name
