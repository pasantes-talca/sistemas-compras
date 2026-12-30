from django.urls import path

from . import views

urlpatterns = [
    path("documents/", views.DocumentListCreateView.as_view()),
    path("documents/placement-preview/", views.PlacementPreviewView.as_view()),
    path("documents/destination/", views.DestinationView.as_view()),
    path("documents/<uuid:pk>/", views.DocumentDetailView.as_view()),
    path("documents/<uuid:pk>/resend/", views.DocumentResendView.as_view()),
    path("documents/<uuid:pk>/download/", views.DocumentDownloadView.as_view()),
]
