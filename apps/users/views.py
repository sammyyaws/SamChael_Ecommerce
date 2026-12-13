"""Session-based auth for the Next.js frontend.

Flow: GET /api/auth/csrf/ sets the csrftoken cookie; the frontend sends it back as the
X-CSRFToken header on every POST. Login sets an HttpOnly session cookie.
"""

from django.contrib.auth import authenticate, get_user_model, login, logout
from django.http import JsonResponse
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Subscriber
from .serializers import LoginSerializer, RegisterSerializer, SubscriberSerializer, user_payload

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
