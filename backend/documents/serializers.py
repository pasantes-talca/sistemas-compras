from rest_framework import serializers
from rest_framework.exceptions import APIException

from signatures.models import Signature


class SignatureUnavailable(APIException):
    """The posted signature was replaced or deleted. `code` lets the client reload instead of guessing."""

    status_code = 400
    default_detail = {
        "detail": "Su firma ya no está disponible. Revise la firma actual y vuelva a ubicarla.",
        "code": "signature_unavailable",
        "errors": {"signatureId": ["No se encontró la firma."]},
    }


def _active_signature(user, pk):
    signature = Signature.objects.filter(pk=pk, user=user, deleted_at__isnull=True).first()
    if signature is None:
        raise SignatureUnavailable()
    return signature


class DocumentCreateSerializer(serializers.Serializer):
    file = serializers.FileField()
    signatureId = serializers.UUIDField()
    message = serializers.CharField(allow_blank=True, required=False, default="", max_length=2000)
    # Kept as plain strings: documents.services.purchase_fields validates them and raises
    # errors with stable `code` values, which DRF field errors cannot carry.
    purchase = serializers.CharField(allow_blank=True, required=False, default="")
    supplier = serializers.CharField(allow_blank=True, required=False, default="")
    webauthnAssertion = serializers.CharField(allow_blank=True, required=False, default="")
    identityConfirmation = serializers.CharField(allow_blank=True, required=False, default="")
    # Placement values stay strings here: documents.services.placement parses them and
    # raises errors with stable `code` values, which DRF field errors cannot carry.
    placementMode = serializers.CharField(allow_blank=True, required=False, default="")
    placementX = serializers.CharField(allow_blank=True, required=False, default="")
    placementY = serializers.CharField(allow_blank=True, required=False, default="")
    placementWidth = serializers.CharField(allow_blank=True, required=False, default="")
    placementPage = serializers.CharField(allow_blank=True, required=False, default="")

    def validate_message(self, value):
        return value.strip()

    def validate(self, attrs):
        attrs["signature"] = _active_signature(self.context["request"].user, attrs["signatureId"])
        return attrs


class DocumentSerializer(serializers.Serializer):
    """Output shape matches the frontend `SentDocument` type, plus sender info."""

    id = serializers.CharField()
    fileName = serializers.CharField(source="original_filename")
    fileType = serializers.CharField(source="content_type")
    fileSize = serializers.IntegerField(source="file_size")
    recipientEmail = serializers.CharField(source="recipient_email")
    deliveryStatus = serializers.CharField(source="delivery_status")
    deliveryError = serializers.CharField(source="delivery_error")
    deliveredAt = serializers.DateTimeField(source="delivered_at", allow_null=True)
    senderId = serializers.CharField(source="sender_id")
    senderName = serializers.CharField(source="sender.name")
    signatureName = serializers.CharField(source="signature.name")
    message = serializers.CharField()
    purchase = serializers.CharField()
    supplier = serializers.CharField()
    sentAt = serializers.DateTimeField(source="created_at")
    sha256 = serializers.CharField()
    identityMethod = serializers.CharField(source="identity_method", allow_null=True)

    placement = serializers.SerializerMethodField()

    def get_placement(self, obj):
        if obj.placement_mode is None:
            return None
        return {
            "mode": obj.placement_mode,
            "page": obj.placement_page,
            "x": obj.placement_x,
            "y": obj.placement_y,
            "width": obj.placement_width,
        }


class PlacementPreviewSerializer(serializers.Serializer):
    file = serializers.FileField()
    signatureId = serializers.UUIDField()

    def validate(self, attrs):
        attrs["signature"] = _active_signature(self.context["request"].user, attrs["signatureId"])
        return attrs
