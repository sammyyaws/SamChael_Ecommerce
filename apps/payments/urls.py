from django.urls import path

from . import views

urlpatterns = [
    path("payments/verify/", views.VerifyPaymentView.as_view(), name="payment-verify"),
    path("payments/paystack/webhook/", views.PaystackWebhookView.as_view(), name="paystack-webhook"),
    path("orders/<str:reference>/pay/", views.PayOrderView.as_view(), name="order-pay"),
]
