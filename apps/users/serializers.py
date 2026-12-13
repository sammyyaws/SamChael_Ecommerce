from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers

from .models import Subscriber

User = get_user_model()


def user_payload(user) -> dict:
    """The frontend's User type."""
    from .roles import access_for

    return {"id": str(user.pk), "email": user.email, "fullName": user.full_name, "isStaff": bool(access_for(user))}


class RegisterSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=150, trim_whitespace=True)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    marketing_opt_in = serializers.BooleanField(default=False)

    def validate_email(self, value):
        value = value.strip().lower()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("An account with this email already exists. Try signing in.")
        return value

    def validate(self, attrs):
        first, _, last = attrs["full_name"].partition(" ")
        candidate = User(username=attrs["email"], email=attrs["email"], first_name=first, last_name=last)
        validate_password(attrs["password"], user=candidate)
        return attrs

    def create(self, data):
        first, _, last = data["full_name"].partition(" ")
        user = User.objects.create_user(
            username=data["email"],
            email=data["email"],
            password=data["password"],
            first_name=first,
            last_name=last.strip(),
            marketing_opt_in=data["marketing_opt_in"],
        )
        if data["marketing_opt_in"]:
            Subscriber.objects.get_or_create(email=user.email, defaults={"source": "signup"})
        return user


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(trim_whitespace=False)


class SubscriberSerializer(serializers.Serializer):
    email = serializers.EmailField()
    source = serializers.CharField(max_length=40, required=False, default="footer")


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField()


class PasswordResetConfirmSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    password = serializers.CharField(trim_whitespace=False)
