from django.contrib import admin

from .models import Broadcast, Notification


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ["created_at", "kind", "module", "title"]
    list_filter = ["kind", "module"]


@admin.register(Broadcast)
class BroadcastAdmin(admin.ModelAdmin):
    list_display = ["sent_at", "subject", "recipients", "sent_by"]
