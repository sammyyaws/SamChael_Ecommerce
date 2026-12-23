from django.contrib import admin

from .models import Payment


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):
    list_display = ["reference", "order", "kind", "provider", "method", "amount", "currency", "status", "created_at"]
    list_filter = ["kind", "provider", "status", "method"]
    search_fields = ["reference", "provider_reference", "order__reference", "order__email"]
    readonly_fields = [f.name for f in Payment._meta.fields]

    def has_add_permission(self, request):
        return False
