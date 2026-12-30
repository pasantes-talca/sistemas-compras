import hashlib
import re
import secrets
from dataclasses import dataclass
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from webauthn_auth import services as webauthn_services

from .errors import IdentityError
from .models import IdentityConfirmation

SHA256_RE = re.compile(r"^[0-9a-f]{64}$")


@dataclass
class VerifiedIdentity:
    method: str  # "webauthn" | "password"
    verified_at: object
    credential: object = None


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def create_password_confirmation(user, password, file_sha256):
    """Check the password and mint a single-use token bound to `file_sha256`. Returns (token, confirmation)."""
    if not isinstance(password, str) or not password or not SHA256_RE.match(file_sha256 or ""):
        raise IdentityError("Se requieren la contraseña y el valor fileSha256 en hexadecimal en minúsculas.", "invalid_request")
    if not user.check_password(password):
        raise IdentityError("Contraseña incorrecta.", "incorrect_password")
    token = secrets.token_urlsafe(32)
    with transaction.atomic():
        IdentityConfirmation.objects.filter(user=user, used_at__isnull=True).delete()
        confirmation = IdentityConfirmation.objects.create(
            user=user,
            token_hash=_hash(token),
            file_sha256=file_sha256,
            method=IdentityConfirmation.Method.PASSWORD,
            expires_at=timezone.now() + timedelta(seconds=settings.IDENTITY_CONFIRMATION_TTL_SECONDS),
        )
    return token, confirmation


def consume_password_confirmation(user, token: str, file_sha256: str) -> IdentityConfirmation:
    """Single-use: burned as soon as it is looked up, even if a later check fails."""
    with transaction.atomic():
        row = IdentityConfirmation.objects.select_for_update().filter(user=user, token_hash=_hash(token)).first()
        if row is None or row.used_at is not None:
            raise IdentityError("La confirmación de identidad no es válida o ya se usó.", "confirmation_invalid")
        row.used_at = timezone.now()
        row.save(update_fields=["used_at"])
    if row.expires_at < timezone.now():
        raise IdentityError("La confirmación de identidad venció. Confirme de nuevo.", "confirmation_expired")
    if row.file_sha256 != file_sha256:
        raise IdentityError("La confirmación de identidad corresponde a otro archivo.", "file_mismatch")
    return row


def verify_identity(user, *, file_sha256, assertion=None, confirmation_token=None) -> VerifiedIdentity:
    """Require exactly one of a WebAuthn assertion or a password confirmation token."""
    if assertion is None and not confirmation_token:
        raise IdentityError("Confirme su identidad antes de firmar.", "identity_required")
    if assertion is not None and confirmation_token:
        raise IdentityError("Envíe una sola confirmación de identidad.", "confirmation_invalid")
    if assertion is not None:
        credential = webauthn_services.verify_assertion(user, assertion, file_sha256)
        return VerifiedIdentity("webauthn", timezone.now(), credential)
    row = consume_password_confirmation(user, confirmation_token, file_sha256)
    return VerifiedIdentity("password", row.used_at)
