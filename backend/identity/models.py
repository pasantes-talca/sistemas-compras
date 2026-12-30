from django.conf import settings
from django.db import models


class IdentityConfirmation(models.Model):
    """Single-use proof that the user re-entered their password for one specific file."""

    class Method(models.TextChoices):
        PASSWORD = "password"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="identity_confirmations")
    token_hash = models.CharField(max_length=64, unique=True, help_text="SHA-256 of the token; the token is never stored")
    file_sha256 = models.CharField(max_length=64)
    method = models.CharField(max_length=12, choices=Method.choices, default=Method.PASSWORD)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return f"{self.method} confirmation for {self.user}"
