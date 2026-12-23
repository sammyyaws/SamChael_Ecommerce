from django.contrib import admin

from .models import FAQ, Announcement, Banner, Page

admin.site.register(Announcement)
admin.site.register(Banner)
admin.site.register(FAQ)


@admin.register(Page)
class PageAdmin(admin.ModelAdmin):
    list_display = ["title", "slug", "is_published", "show_in_footer", "updated_at"]
    prepopulated_fields = {"slug": ["title"]}
