from django.contrib import admin

from .models import Delivery, Document


class ReadOnlyAdminMixin:
    """Audit trail: rows are written by the sending flow only."""

    def has_add_permission(self, request, obj=None):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


class DeliveryInline(ReadOnlyAdminMixin, admin.TabularInline):
    model = Delivery
    fields = ("created_at", "triggered_by", "from_address", "to_address", "status", "error", "delivered_at")
    readonly_fields = fields


@admin.register(Document)
class DocumentAdmin(admin.ModelAdmin):
    list_display = ("original_filename", "sender", "recipient_email", "delivery_status", "identity_method", "created_at")
    list_filter = ("identity_method",)
    search_fields = ("original_filename", "sender__email", "deliveries__to_address", "sha256")
    # Audit trail: nothing is editable once sent.
    readonly_fields = [f.name for f in Document._meta.fields]
    inlines = [DeliveryInline]

    def get_queryset(self, request):
        return super().get_queryset(request).select_related("sender").prefetch_related("deliveries")

    def has_add_permission(self, request):
        return False


@admin.register(Delivery)
class DeliveryAdmin(ReadOnlyAdminMixin, admin.ModelAdmin):
    list_display = ("created_at", "document", "triggered_by", "from_address", "to_address", "status")
    list_filter = ("status",)
    list_select_related = ("document__sender", "triggered_by")
    search_fields = ("document__original_filename", "triggered_by__email", "to_address")
