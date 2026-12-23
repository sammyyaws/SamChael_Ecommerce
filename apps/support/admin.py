from django.contrib import admin

from .models import Ticket, TicketMessage


class TicketMessageInline(admin.TabularInline):
    model = TicketMessage
    extra = 0


@admin.register(Ticket)
class TicketAdmin(admin.ModelAdmin):
    list_display = ["reference", "subject", "name", "category", "status", "assigned_to", "updated_at"]
    list_filter = ["status", "category"]
    search_fields = ["reference", "subject", "name", "email", "order_reference"]
    inlines = [TicketMessageInline]
