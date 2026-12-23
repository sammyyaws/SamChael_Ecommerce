from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path, re_path
from django.views.static import serve


def health(_request):
    return JsonResponse({"status": "ok"})


admin.site.site_header = "SamChael Admin"
admin.site.site_title = "SamChael Admin"
admin.site.index_title = "Store management"

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health/", health),
    path("api/", include("apps.products.urls")),
    path("api/", include("apps.users.urls")),
    path("api/", include("apps.payments.urls")),
    path("api/", include("apps.orders.urls")),
    path("api/", include("apps.store.urls")),
    path("api/", include("apps.content.urls")),
    path("api/", include("apps.support.urls")),
    path("api/admin/", include("apps.backoffice.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
elif settings.SERVE_MEDIA:
    # static() only works with DEBUG on; this serves uploads in the Docker setup.
    urlpatterns += [re_path(r"^media/(?P<path>.*)$", serve, {"document_root": settings.MEDIA_ROOT})]
