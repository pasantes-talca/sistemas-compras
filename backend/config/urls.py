from django.contrib import admin
from django.urls import include, path

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include("accounts.urls")),
    path("api/", include("signatures.urls")),
    path("api/", include("documents.urls")),
    path("api/", include("webauthn_auth.urls")),
    path("api/", include("identity.urls")),
]
