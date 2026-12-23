from django.conf import settings
from django.db import transaction
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect
from rest_framework import permissions, serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.orders.models import Order

from .models import Ticket, TicketMessage


class ContactSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=120)
    email = serializers.EmailField()
    phone = serializers.CharField(max_length=30, required=False, allow_blank=True, default="")
    order_reference = serializers.CharField(max_length=20, required=False, allow_blank=True, default="")
    category = serializers.ChoiceField(choices=Ticket.Category.choices, default=Ticket.Category.OTHER)
    subject = serializers.CharField(max_length=160)
    message = serializers.CharField(max_length=5000)


@method_decorator(csrf_protect, name="dispatch")
class ContactView(APIView):
    """POST /api/support/ — the Contact page form. Creates a support ticket."""

    permission_classes = [permissions.AllowAny]
    throttle_scope = "newsletter"

    def post(self, request):
        from apps.notifications.services import _mail, notify

        s = ContactSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        d = s.validated_data
        ref = d["order_reference"].strip().upper()
        order = Order.objects.filter(reference=ref, email__iexact=d["email"]).first() if ref else None
        with transaction.atomic():
            ticket = Ticket.objects.create(
                name=d["name"].strip(),
                email=d["email"].strip().lower(),
                phone=d["phone"].strip(),
                order_reference=ref,
                order=order,
                user=request.user if request.user.is_authenticated else None,
                category=d["category"],
                subject=d["subject"].strip(),
            )
            TicketMessage.objects.create(ticket=ticket, body=d["message"].strip(), from_customer=True)
            notify("support", f"New support request: {ticket.subject}", f"{ticket.name} · {ticket.get_category_display()}", link=f"/admin/support/{ticket.reference}", module="support")
        from apps.store.models import StoreSettings

        store = StoreSettings.get()
        transaction.on_commit(
            lambda: _mail(
                f"We've got your message · {ticket.reference}",
                f"Hi {ticket.name.split()[0]},\n\nThanks for getting in touch. We've received your message about “{ticket.subject}” and will reply soon.\n\nYour reference is {ticket.reference}.\n\n{store.store_name}",
                [ticket.email],
            )
        )
        return Response({"reference": ticket.reference, "detail": "Thanks! We've received your message and will reply by email."}, status=status.HTTP_201_CREATED)
