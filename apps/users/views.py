"""Session-based auth for the Next.js frontend.

Flow: GET /api/auth/csrf/ sets the csrftoken cookie; the frontend sends it back as the
X-CSRFToken header on every POST. Login sets an HttpOnly session cookie.
"""

from django.contrib.auth import authenticate, get_user_model, login, logout
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils.encoding import force_str
from django.utils.http import urlsafe_base64_decode
from django.http import JsonResponse
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Subscriber
from .emails import send_password_reset
from .serializers import (
    LoginSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    RegisterSerializer,
    SubscriberSerializer,
    user_payload,
)

User = get_user_model()


@method_decorator(ensure_csrf_cookie, name="dispatch")
class CsrfView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        return Response({"detail": "CSRF cookie set."})


@method_decorator(csrf_protect, name="dispatch")
class RegisterView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth"

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        login(request, user, backend="django.contrib.auth.backends.ModelBackend")
        return Response(user_payload(user), status=status.HTTP_201_CREATED)


@method_decorator(csrf_protect, name="dispatch")
class LoginView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth"

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"].strip()
        match = User.objects.filter(email__iexact=email).only("username").first()
        user = (
            authenticate(request, username=match.username, password=serializer.validated_data["password"]) if match else None
        )
        if user is None:
            return Response({"detail": "Invalid email or password."}, status=status.HTTP_400_BAD_REQUEST)
        login(request, user)
        from apps.store.models import StoreSettings

        from .roles import access_for

        if access_for(user):  # staff sessions expire sooner (Store settings → security)
            request.session.set_expiry(StoreSettings.get().staff_session_hours * 3600)
        return Response(user_payload(user))


class LogoutView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        logout(request)
        return Response(status=status.HTTP_204_NO_CONTENT)


class MeView(APIView):
    """The signed-in user, or null. Returns 200 either way so page loads don't log errors."""

    permission_classes = [permissions.AllowAny]

    def get(self, request):
        if request.user.is_authenticated:
            return Response(user_payload(request.user))
        return JsonResponse(None, safe=False)  # DRF sends an empty body for None; send JSON null instead


@method_decorator(csrf_protect, name="dispatch")
class NewsletterView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_scope = "newsletter"

    def post(self, request):
        serializer = SubscriberSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"].strip().lower()
        sub, created = Subscriber.objects.get_or_create(email=email, defaults={"source": serializer.validated_data["source"]})
        if not created and not sub.is_active:
            sub.is_active = True
            sub.save(update_fields=["is_active"])
        # Same answer either way, so the endpoint can't be used to check who is subscribed.
        return Response({"detail": "Thanks, you're on the list."}, status=status.HTTP_201_CREATED)


@method_decorator(csrf_protect, name="dispatch")
class PasswordResetRequestView(APIView):
    """POST {email}. Always answers the same way so it can't reveal who has an account."""

    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth"

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = User.objects.filter(email__iexact=serializer.validated_data["email"].strip(), is_active=True).first()
        if user and user.has_usable_password():
            send_password_reset(user)
        return Response({"detail": "If an account exists for that email, we've sent a link to reset your password."})


@method_decorator(csrf_protect, name="dispatch")
class PasswordResetConfirmView(APIView):
    """POST {uid, token, password}. The token works once: changing the password invalidates it."""

    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth"
    invalid = "This reset link is invalid or has expired. Please request a new one."

    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        try:
            user = User.objects.get(pk=force_str(urlsafe_base64_decode(data["uid"])), is_active=True)
        except (User.DoesNotExist, ValueError, TypeError, OverflowError):
            user = None
        if user is None or not default_token_generator.check_token(user, data["token"]):
            return Response({"detail": self.invalid}, status=status.HTTP_400_BAD_REQUEST)
        try:
            validate_password(data["password"], user=user)
        except DjangoValidationError as e:
            return Response({"password": list(e.messages)}, status=status.HTTP_400_BAD_REQUEST)
        user.set_password(data["password"])
        user.save(update_fields=["password"])
        return Response({"detail": "Your password has been reset. You can now sign in."})


class UnsubscribeView(APIView):
    """GET /api/newsletter/unsubscribe/?token=… (the link in promotional emails)."""

    permission_classes = [permissions.AllowAny]

    def get(self, request):
        from django.http import HttpResponse

        updated = Subscriber.objects.filter(token=request.query_params.get("token", "")).update(is_active=False)
        message = "You've been unsubscribed." if updated else "That unsubscribe link isn't valid."
        return HttpResponse(f"<!doctype html><title>Unsubscribe</title><p style='font-family:sans-serif;margin:3rem'>{message}</p>")
