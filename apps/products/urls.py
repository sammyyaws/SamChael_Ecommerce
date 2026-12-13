from django.urls import path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter(trailing_slash=True)
router.register("categories", views.CategoryViewSet, basename="category")
router.register("products", views.ProductViewSet, basename="product")
router.register("bundles", views.BundleViewSet, basename="bundle")
router.register("reviews", views.ReviewViewSet, basename="review")

urlpatterns = [
    path("filters/", views.FilterGroupListView.as_view(), name="filters"),
    *router.urls,
]
