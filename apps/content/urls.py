from django.urls import path

from . import views

urlpatterns = [
    path("content/home/", views.HomeContentView.as_view(), name="content-home"),
    path("content/pages/", views.PageListView.as_view(), name="content-pages"),
    path("content/pages/<slug:slug>/", views.PageDetailView.as_view(), name="content-page"),
    path("content/faqs/", views.FAQListView.as_view(), name="content-faqs"),
]
