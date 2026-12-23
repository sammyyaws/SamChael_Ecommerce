from django.urls import path
from rest_framework.routers import DefaultRouter

from . import views, views_more, views_ops

router = DefaultRouter()
router.register("products", views.ProductAdminViewSet, basename="admin-product")
router.register("categories", views.CategoryAdminViewSet, basename="admin-category")
router.register("orders", views.OrderAdminViewSet, basename="admin-order")
router.register("inventory", views.InventoryViewSet, basename="admin-inventory")
router.register("customers", views.CustomerAdminViewSet, basename="admin-customer")
router.register("staff", views.StaffAdminViewSet, basename="admin-staff")
router.register("activity", views.ActivityViewSet, basename="admin-activity")
router.register("riders", views_ops.RiderViewSet, basename="admin-rider")
router.register("delivery-zones", views_ops.DeliveryZoneViewSet, basename="admin-zone")
router.register("pickup-locations", views_ops.PickupLocationViewSet, basename="admin-pickup-location")
router.register("pickups", views_ops.PickupViewSet, basename="admin-pickup")
router.register("payments", views_ops.PaymentAdminViewSet, basename="admin-payment")
router.register("notifications", views_ops.NotificationViewSet, basename="admin-notification")
router.register("broadcasts", views_ops.BroadcastViewSet, basename="admin-broadcast")
router.register("campaigns", views_more.CampaignViewSet, basename="admin-campaign")
router.register("promo-codes", views_more.PromoCodeViewSet, basename="admin-promo")
router.register("reviews", views_more.ReviewAdminViewSet, basename="admin-review")
router.register("announcements", views_more.AnnouncementViewSet, basename="admin-announcement")
router.register("banners", views_more.BannerViewSet, basename="admin-banner")
router.register("pages", views_more.PageViewSet, basename="admin-page")
router.register("faqs", views_more.FAQViewSet, basename="admin-faq")
router.register("support", views_more.TicketViewSet, basename="admin-ticket")

urlpatterns = [
    path("me/", views.AdminMeView.as_view(), name="admin-me"),
    path("roles/", views.RolesView.as_view(), name="admin-roles"),
    path("dashboard/", views.DashboardView.as_view(), name="admin-dashboard"),
    path("settings/", views_ops.StoreSettingsView.as_view(), name="admin-settings"),
    path("reports/", views_more.ReportListView.as_view(), name="admin-reports"),
    path("reports/<str:kind>/", views_more.ReportView.as_view(), name="admin-report"),
    *router.urls,
]
