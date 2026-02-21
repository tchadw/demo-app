from django.urls import path, include

from core import views as core_views

urlpatterns = [
    path("api/health", core_views.health, name="health"),
    path("api/", include("users.urls")),
]
