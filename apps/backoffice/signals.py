from django.contrib.auth.signals import user_logged_in, user_logged_out
from django.dispatch import receiver

from apps.users.roles import access_for

from .audit import record


@receiver(user_logged_in)
def staff_logged_in(sender, request, user, **kwargs):
    if access_for(user):
        record(request, "login", "staff", f"{user.email} signed in", obj=user, user=user)


@receiver(user_logged_out)
def staff_logged_out(sender, request, user, **kwargs):
    if user is not None and access_for(user):
        record(request, "logout", "staff", f"{user.email} signed out", obj=user, user=user)
