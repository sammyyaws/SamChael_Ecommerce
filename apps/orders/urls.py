from django.urls import path

from . import views

urlpatterns = [
    path("orders/", views.OrderListCreateView.as_view(), name="orders"),
    path("orders/quote/", views.QuoteView.as_view(), name="orders-quote"),
    path("orders/promo/", views.PromoCheckView.as_view(), name="orders-promo"),
    path("orders/track/", views.TrackOrderView.as_view(), name="orders-track"),
]
