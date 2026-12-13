from django.urls import path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register("products", views.ProductAdminViewSet, basename="admin-product")
router.register("categories", views.CategoryAdminViewSet, basename="admin-category")
router.register("orders", views.OrderAdminViewSet, basename="admin-order")
router.register("inventory", views.InventoryViewSet, basename="admin-inventory")
router.register("customers", views.CustomerAdminViewSet, basename="admin-customer")
router.register("staff", views.StaffAdminViewSet, basename="admin-staff")
router.register("activity", views.ActivityViewSet, basename="admin-activity")

urlpatterns = [
    path("me/", views.AdminMeView.as_view(), name="admin-me"),
    path("roles/", views.RolesView.as_view(), name="admin-roles"),
    path("dashboard/", views.DashboardView.as_view(), name="admin-dashboard"),
    *router.urls,
]
