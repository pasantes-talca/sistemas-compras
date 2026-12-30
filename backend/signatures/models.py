import uuid

from django.conf import settings
from django.db import models

from config.storage import private_storage


def signature_upload_to(instance, filename):
    return f"signatures/{instance.user_id}/{uuid.uuid4().hex}.png"


class Signature(models.Model):
    SOURCE_CHOICES = [("drawn", "Drawn"), ("photo", "Photo")]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="signatures", db_column="usuario_id"
    )
    name = models.CharField(max_length=100, db_column="nombre")
    image = models.FileField(upload_to=signature_upload_to, storage=private_storage, db_column="imagen")
    source = models.CharField(
        max_length=10, choices=SOURCE_CHOICES, default="drawn", db_default="drawn", db_column="origen"
    )
    created_at = models.DateTimeField(auto_now_add=True, db_column="fecha_alta")
    deleted_at = models.DateTimeField(null=True, blank=True, db_column="fecha_baja")

    class Meta:
        db_table = "firma"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["user"],
                condition=models.Q(deleted_at__isnull=True),
                name="signature_one_active_per_user",
                violation_error_message="Este usuario ya tiene una firma activa.",
            )
        ]

    def __str__(self):
        return f"{self.name} ({self.user})"
