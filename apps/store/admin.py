from django.contrib import admin

from .models import DeliveryZone, PickupLocation, Rider, StoreSettings


@admin.register(StoreSettings)
class StoreSettingsAdmin(admin.ModelAdmin):
    def has_add_permission(self, request):
        return not StoreSettings.objects.exists()

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(DeliveryZone)
class DeliveryZoneAdmin(admin.ModelAdmin):
    list_display = ["name", "fee", "free_over", "estimated_days", "is_active", "position"]
    list_editable = ["fee", "is_active", "position"]


@admin.register(PickupLocation)
class PickupLocationAdmin(admin.ModelAdmin):
    list_display = ["name", "city", "phone", "is_active", "position"]
    list_editable = ["is_active", "position"]


@admin.register(Rider)
class RiderAdmin(admin.ModelAdmin):
    list_display = ["name", "phone", "company", "is_active"]
