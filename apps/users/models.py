from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    """Customers and staff. Customers sign in with their email; username is set to the email."""

    email = models.EmailField(unique=True)
    phone = models.CharField(max_length=30, blank=True)
    marketing_opt_in = models.BooleanField(default=False, help_text="Agreed to receive drops and styling emails.")

    def __str__(self) -> str:
        return self.email or self.username

    @property
    def full_name(self) -> str:
        return self.get_full_name() or self.email.split("@")[0]


class Subscriber(models.Model):
    """Newsletter ("Private Client List") sign-ups, including people without an account."""

    email = models.EmailField(unique=True)
    source = models.CharField(max_length=40, blank=True, help_text="Where they signed up, e.g. footer or signup.")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.email
