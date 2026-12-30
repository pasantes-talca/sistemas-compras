import base64
import binascii
import io
import logging
import re

from django.conf import settings
from PIL import Image, UnidentifiedImageError
from rest_framework import serializers

from .models import Signature
from .services import save_signature

logger = logging.getLogger(__name__)

DATA_URL_RE = re.compile(r"^data:image/png;base64,(?P<b64>[A-Za-z0-9+/=\s]+)$")
MAX_DIMENSION = 3000


def decode_png_data_url(value: str) -> bytes:
    match = DATA_URL_RE.match(value or "")
    if not match:
        raise serializers.ValidationError("La firma debe ser una URL de datos PNG.")
    try:
        raw = base64.b64decode(match.group("b64"), validate=False)
    except (binascii.Error, ValueError):
        raise serializers.ValidationError("La imagen de la firma no es base64 válido.")
    if len(raw) > settings.SIGNATURE_MAX_BYTES:
        raise serializers.ValidationError(
            f"La imagen de la firma es demasiado grande. El límite es de {settings.SIGNATURE_MAX_BYTES // 1024} KB."
        )
    try:
        with Image.open(io.BytesIO(raw)) as img:
            if img.format != "PNG":
                raise serializers.ValidationError("La imagen de la firma debe ser PNG.")
            if max(img.size) > MAX_DIMENSION:
                raise serializers.ValidationError("Las dimensiones de la imagen de la firma son demasiado grandes.")
            img.load()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
        raise serializers.ValidationError("La imagen de la firma no es un PNG válido.")
    return raw


class SignatureSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)
    name = serializers.CharField(max_length=100)
    dataUrl = serializers.CharField(write_only=True)
    replaceId = serializers.CharField(write_only=True, required=False, allow_blank=True, default="")
    createdAt = serializers.DateTimeField(source="created_at", read_only=True)

    class Meta:
        model = Signature
        fields = ("id", "name", "dataUrl", "replaceId", "source", "createdAt")
        read_only_fields = ("source",)

    def validate_name(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("El nombre es obligatorio.")
        return value

    def validate_dataUrl(self, value):
        return decode_png_data_url(value)

    def create(self, validated_data):
        return save_signature(
            user=self.context["request"].user,
            name=validated_data["name"],
            png=validated_data["dataUrl"],
            source="drawn",
            replace_id=validated_data["replaceId"],
        )

    def to_representation(self, instance):
        data = super().to_representation(instance)
        try:
            with instance.image.open("rb") as f:
                data["dataUrl"] = "data:image/png;base64," + base64.b64encode(f.read()).decode()
        except (OSError, ValueError):
            logger.warning("Signature %s image is missing or unreadable.", instance.pk)
            data["dataUrl"] = None
        return data
