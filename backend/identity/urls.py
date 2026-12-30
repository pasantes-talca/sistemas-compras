from django.urls import path

from . import views

urlpatterns = [
    path("identity/confirm-password/", views.ConfirmPasswordView.as_view()),
]
