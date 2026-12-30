from django.contrib import admin

from .models import IdentityConfirmation


@admin.register(IdentityConfirmation)
class IdentityConfirmationAdmin(admin.ModelAdmin):
    list_display = ("user", "method", "created_at", "expires_at", "used_at")
    readonly_fields = ("token_hash",)
