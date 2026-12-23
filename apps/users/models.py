from django.contrib.auth.models import AbstractUser
from django.db import models

from .roles import Role


def new_token() -> str:
    import secrets

    return secrets.token_hex(16)


class User(AbstractUser):
    """Customers and staff. Customers sign in with their email; username is set to the email.

    Staff have is_staff=True and a role; their dashboard access comes from the role
    (see roles.py) unless admin_modules overrides it.
    """

    email = models.EmailField(unique=True)
    phone = models.CharField(max_length=30, blank=True)
    marketing_opt_in = models.BooleanField(default=False, help_text="Agreed to receive drops and styling emails.")
    role = models.CharField(max_length=30, choices=Role.choices, blank=True, help_text="Staff role. Leave empty for customers.")
    admin_modules = models.JSONField(
        null=True,
        blank=True,
        help_text='Optional override of the role\'s access, e.g. {"orders": "manage", "inventory": "view"}.',
    )

    def __str__(self) -> str:
        return self.email or self.username

    @property
    def full_name(self) -> str:
        return self.get_full_name() or self.email.split("@")[0]


class Subscriber(models.Model):
    """Newsletter ("Private Client List") sign-ups, including people without an account."""

    email = models.EmailField(unique=True)
    token = models.CharField(max_length=32, unique=True, default=new_token, editable=False, help_text="For one-click unsubscribe links.")
    source = models.CharField(max_length=40, blank=True, help_text="Where they signed up, e.g. footer or signup.")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.email
