from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.core.mail import send_mail
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode


def password_reset_link(user) -> str:
    uid = urlsafe_base64_encode(force_bytes(user.pk))
    token = default_token_generator.make_token(user)
    return f"{settings.FRONTEND_URL.rstrip('/')}/reset-password/{uid}/{token}"


def send_password_reset(user) -> None:
    """Email a one-time link to set a new password. The link expires after PASSWORD_RESET_TIMEOUT."""
    minutes = settings.PASSWORD_RESET_TIMEOUT // 60
    name = user.first_name or "there"
    send_mail(
        subject=f"Reset your {settings.STORE_NAME} password",
        message=(
            f"Hi {name},\n\n"
            f"We received a request to reset the password for your {settings.STORE_NAME} account.\n\n"
            f"Set a new password here (the link works once and expires in {minutes} minutes):\n"
            f"{password_reset_link(user)}\n\n"
            "If you didn't ask for this, you can ignore this email; your password won't change.\n\n"
            f"{settings.STORE_NAME}"
        ),
        from_email=settings.DEFAULT_FROM_EMAIL,
        recipient_list=[user.email],
    )
