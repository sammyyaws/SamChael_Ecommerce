from rest_framework import permissions
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import DeliveryZone, PickupLocation, StoreSettings


class StoreInfoView(APIView):
    """GET /api/store/ → public store details and checkout options."""

    permission_classes = [permissions.AllowAny]

    def get(self, request):
        from apps.payments.services import online_methods_available

        s = StoreSettings.get()
        online = online_methods_available()
        return Response(
            {
                "name": s.store_name,
                "tagline": s.tagline,
                "logo": request.build_absolute_uri(s.logo.url) if s.logo else None,
                "contact": {
                    "email": s.contact_email,
                    "phone": s.contact_phone,
                    "whatsapp": s.whatsapp,
                    "address": s.address,
                    "hours": s.operating_hours,
                    "instagram": s.instagram,
                    "tiktok": s.tiktok,
                },
                "currency": s.currency,
                "taxRate": float(s.tax_rate),
                "taxLabel": s.tax_label,
                "freeShippingThreshold": float(s.free_shipping_threshold) if s.free_shipping_threshold is not None else None,
                "deliveryZones": [
                    {
                        "id": z.pk,
                        "name": z.name,
                        "areas": z.areas,
                        "fee": float(z.fee),
                        "freeOver": float(z.free_over) if z.free_over is not None else None,
                        "estimatedDays": z.estimated_days,
                    }
                    for z in DeliveryZone.objects.filter(is_active=True)
                ],
                "pickupLocations": (
                    [
                        {"id": p.pk, "name": p.name, "address": p.address, "city": p.city, "phone": p.phone, "openingHours": p.opening_hours, "instructions": p.instructions}
                        for p in PickupLocation.objects.filter(is_active=True)
                    ]
                    if s.allow_pickup
                    else []
                ),
                "paymentMethods": {
                    "card": online["card"],
                    "momo": online["momo"],
                    "cashOnDelivery": s.allow_cash_on_delivery,
                    "cashOnPickup": s.allow_cash_on_pickup,
                },
            }
        )
