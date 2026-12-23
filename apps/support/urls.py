from django.urls import path

from . import views

urlpatterns = [path("support/", views.ContactView.as_view(), name="support-contact")]
