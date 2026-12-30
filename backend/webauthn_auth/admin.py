from django.contrib import admin

from .models import WebAuthnChallenge, WebAuthnCredential


@admin.register(WebAuthnCredential)
class WebAuthnCredentialAdmin(admin.ModelAdmin):
    list_display = ("label", "user", "sign_count", "created_at", "last_used_at")
    search_fields = ("label", "user__email", "credential_id")
    readonly_fields = ("credential_id", "public_key", "sign_count", "created_at", "last_used_at")


@admin.register(WebAuthnChallenge)
class WebAuthnChallengeAdmin(admin.ModelAdmin):
    list_display = ("user", "purpose", "created_at", "expires_at", "used_at")
    list_filter = ("purpose",)
