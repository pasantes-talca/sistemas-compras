from django.contrib import admin

from .models import Signature


@admin.register(Signature)
class SignatureAdmin(admin.ModelAdmin):
    list_display = ("name", "user", "created_at", "deleted_at")
    list_filter = ("deleted_at",)
    search_fields = ("name", "user__email")
    readonly_fields = ("created_at",)
