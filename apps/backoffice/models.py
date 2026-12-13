from django.conf import settings
from django.db import models


class ActivityLog(models.Model):
    """Audit trail of staff actions in the dashboard (and staff sign-ins)."""

    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="activity")
    actor_email = models.EmailField(blank=True, help_text="Kept even if the staff account is deleted.")
    action = models.CharField(max_length=40)
    module = models.CharField(max_length=30)
    object_type = models.CharField(max_length=40, blank=True)
    object_id = models.CharField(max_length=40, blank=True)
    object_repr = models.CharField(max_length=200, blank=True)
    description = models.CharField(max_length=500)
    changes = models.JSONField(default=dict, blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [models.Index(fields=["module", "-created_at"]), models.Index(fields=["actor", "-created_at"])]

    def __str__(self):
        return f"{self.actor_email or 'system'}: {self.description}"
