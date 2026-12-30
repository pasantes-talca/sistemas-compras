from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from . import views

urlpatterns = [
    path("auth/token/", views.LoginView.as_view()),
    path("auth/token/refresh/", TokenRefreshView.as_view()),
    path("users/me/", views.MeView.as_view()),
    path("users/", views.RecipientListView.as_view()),
    path("admin/users/", views.AdminUserListView.as_view()),
    path("admin/users/<uuid:pk>/", views.AdminUserDetailView.as_view()),
    path("admin/users/<uuid:pk>/password/", views.AdminUserPasswordView.as_view()),
]
