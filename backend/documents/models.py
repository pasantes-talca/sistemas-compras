import uuid

from django.conf import settings
from django.db import models
from django.utils import timezone

from config.storage import private_storage


def original_upload_to(instance, filename):
    return f"documents/original/{uuid.uuid4().hex}.bin"


def signed_upload_to(instance, filename):
    return f"documents/signed/{uuid.uuid4().hex}.pdf"


class Document(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="sent_documents", db_column="usuario_id"
    )
    signature = models.ForeignKey(
        "signatures.Signature", on_delete=models.PROTECT, related_name="documents", db_column="firma_id"
    )
    original_file = models.FileField(upload_to=original_upload_to, storage=private_storage, db_column="archivo_original")
    signed_file = models.FileField(upload_to=signed_upload_to, storage=private_storage, db_column="archivo_firmado")
    original_filename = models.CharField(max_length=255, db_column="nombre_archivo")
    content_type = models.CharField(max_length=100, db_column="tipo_contenido")
    file_size = models.PositiveBigIntegerField(default=0, db_column="tamano")
    sha256 = models.CharField(max_length=64, help_text="SHA-256 of the final signed PDF")
    message = models.TextField(blank=True, db_column="mensaje")
    purchase = models.CharField(max_length=120, blank=True, default="", db_column="compra")
    supplier = models.CharField(max_length=120, blank=True, default="", db_column="proveedor")
    sender_ip = models.GenericIPAddressField(null=True, blank=True, db_column="ip")

    class IdentityMethod(models.TextChoices):
        WEBAUTHN = "webauthn"
        PASSWORD = "password"

    identity_method = models.CharField(
        max_length=10, choices=IdentityMethod.choices, null=True, blank=True, db_column="identidad_metodo"
    )
    identity_verified_at = models.DateTimeField(null=True, blank=True, db_column="identidad_fecha")
    webauthn_credential = models.ForeignKey(
        "webauthn_auth.WebAuthnCredential",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="documents",
        db_column="credencial_webauthn_id",
    )

    class PlacementMode(models.TextChoices):
        AUTO = "auto"
        MANUAL = "manual"

    # Where the stamp went: normalized to the page (top-left origin). Null on rows that predate placement.
    placement_mode = models.CharField(
        max_length=6, choices=PlacementMode.choices, null=True, blank=True, db_column="ubicacion_modo"
    )
    placement_page = models.PositiveIntegerField(
        null=True, blank=True, help_text="1-based page number", db_column="ubicacion_pagina"
    )
    placement_x = models.FloatField(null=True, blank=True, db_column="ubicacion_x")
    placement_y = models.FloatField(null=True, blank=True, db_column="ubicacion_y")
    placement_width = models.FloatField(null=True, blank=True, db_column="ubicacion_ancho")
    created_at = models.DateTimeField(auto_now_add=True, db_column="fecha")

    class Meta:
        db_table = "factura"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.original_filename} ({self.sender})"

    # Delivery state is not stored here: it is read from the latest attempt. Lists must
    # prefetch "deliveries" to avoid one query per document.
    @property
    def latest_delivery(self):
        return next(iter(self.deliveries.all()), None)

    @property
    def recipient_email(self) -> str:
        latest = self.latest_delivery
        return latest.to_address if latest else ""

    @property
    def delivery_status(self) -> str:
        latest = self.latest_delivery
        return latest.status if latest else Delivery.Status.PENDING

    @property
    def delivery_error(self) -> str:
        latest = self.latest_delivery
        return latest.error if latest else ""

    @property
    def delivered_at(self):
        latest = self.latest_delivery
        return latest.delivered_at if latest else None


class Delivery(models.Model):
    """One email attempt. A resend adds a row; earlier rows are never rewritten."""

    class Status(models.TextChoices):
        PENDING = "pending"
        SENT = "sent"
        FAILED = "failed"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    document = models.ForeignKey(Document, on_delete=models.PROTECT, related_name="deliveries", db_column="factura_id")
    triggered_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="triggered_deliveries", db_column="usuario_id"
    )
    # Not an EmailField: DEFAULT_FROM_EMAIL may be "Name <address>". Blank on rows that predate this table.
    from_address = models.CharField(max_length=254, blank=True, default="", db_column="remitente")
    to_address = models.EmailField(db_column="destinatario")
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.PENDING, db_column="estado")
    error = models.CharField(max_length=200, blank=True, default="")
    created_at = models.DateTimeField(default=timezone.now, db_column="fecha")
    delivered_at = models.DateTimeField(null=True, blank=True, db_column="fecha_envio")

    class Meta:
        db_table = "envio"
        ordering = ["-created_at"]
        verbose_name_plural = "deliveries"

    def __str__(self):
        return f"{self.status} to {self.to_address}"
