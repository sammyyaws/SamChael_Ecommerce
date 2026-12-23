from django.urls import path

from . import views

urlpatterns = [path("store/", views.StoreInfoView.as_view(), name="store-info")]
