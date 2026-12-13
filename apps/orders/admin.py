from django.contrib import admin

from .models import Order, OrderItem, PromoCode


class OrderItemInline(admin.TabularInline):
    model = OrderItem
    extra = 0
    can_delete = False
    fields = ["product_name", "sku", "options", "unit_price", "quantity", "line_total", "bundle"]
    readonly_fields = fields

    def has_add_permission(self, request, obj=None):
        return False


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = ["reference", "full_name", "email", "total", "status", "payment_status", "payment_method", "created_at"]
    list_filter = ["status", "payment_status", "payment_method", "created_at"]
    search_fields = ["reference", "email", "first_name", "last_name", "phone"]
    date_hierarchy = "created_at"
    inlines = [OrderItemInline]
    readonly_fields = [
        "reference",
        "user",
        "currency",
        "subtotal",
        "discount",
        "shipping",
        "tax",
        "total",
        "promo_code",
        "payment_method",
        "created_at",
        "updated_at",
    ]
    fieldsets = [
        (None, {"fields": ["reference", "status", "payment_status", "payment_method", "user", "created_at", "updated_at"]}),
        ("Customer", {"fields": ["first_name", "last_name", "email", "phone"]}),
        ("Shipping address", {"fields": ["street", "city", "postal_code"]}),
        ("Totals", {"fields": ["currency", "subtotal", "discount", "promo_code", "shipping", "tax", "total"]}),
        ("Internal", {"fields": ["notes"]}),
    ]
    actions = ["mark_confirmed", "mark_shipped", "mark_delivered"]

    @admin.action(description="Mark as confirmed")
    def mark_confirmed(self, request, queryset):
        queryset.update(status=Order.Status.CONFIRMED)

    @admin.action(description="Mark as shipped")
    def mark_shipped(self, request, queryset):
        queryset.update(status=Order.Status.SHIPPED)

    @admin.action(description="Mark as delivered")
    def mark_delivered(self, request, queryset):
        queryset.update(status=Order.Status.DELIVERED)


@admin.register(PromoCode)
class PromoCodeAdmin(admin.ModelAdmin):
    list_display = ["code", "percent_off", "min_subtotal", "times_used", "max_uses", "starts_at", "ends_at", "is_active"]
    list_editable = ["is_active"]
    search_fields = ["code"]
    readonly_fields = ["times_used"]
