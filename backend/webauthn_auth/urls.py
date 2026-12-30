from django.urls import path

from . import views

urlpatterns = [
    path("webauthn/register/options/", views.RegisterOptionsView.as_view()),
    path("webauthn/register/verify/", views.RegisterVerifyView.as_view()),
    path("webauthn/credentials/", views.CredentialListView.as_view()),
    path("webauthn/credentials/<int:pk>/", views.CredentialDetailView.as_view()),
    path("webauthn/authenticate/options/", views.AuthenticateOptionsView.as_view()),
]
