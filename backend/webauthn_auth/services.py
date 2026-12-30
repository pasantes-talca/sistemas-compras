import json
import re
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from webauthn import (
    generate_authentication_options,
    generate_registration_options,
    verify_authentication_response,
    verify_registration_response,
)
from webauthn.helpers import base64url_to_bytes, bytes_to_base64url, options_to_json_dict
from webauthn.helpers.exceptions import InvalidAuthenticationResponse, InvalidRegistrationResponse, WebAuthnException
from webauthn.helpers.structs import (
    AuthenticatorAttachment,
    AuthenticatorSelectionCriteria,
    PublicKeyCredentialDescriptor,
    ResidentKeyRequirement,
    UserVerificationRequirement,
)

from identity.errors import IdentityError

from .models import WebAuthnChallenge, WebAuthnCredential

SHA256_RE = re.compile(r"^[0-9a-f]{64}$")


class WebAuthnError(IdentityError):
    """Message is safe to show to the end user. `code` is the stable machine-readable reason."""


def _challenge_from_credential(credential: dict) -> str:
    try:
        raw = base64url_to_bytes(credential["response"]["clientDataJSON"])
        return json.loads(raw)["challenge"]
    except (KeyError, TypeError, ValueError):
        raise WebAuthnError("La respuesta biométrica no tiene un formato válido.")


def _new_challenge(user, purpose, challenge_bytes, file_sha256=None):
    WebAuthnChallenge.objects.filter(user=user, purpose=purpose, used_at__isnull=True).delete()
    return WebAuthnChallenge.objects.create(
        user=user,
        purpose=purpose,
        challenge=bytes_to_base64url(challenge_bytes),
        file_sha256=file_sha256,
        expires_at=timezone.now() + timedelta(seconds=settings.WEBAUTHN_CHALLENGE_TTL_SECONDS),
    )


def _consume_challenge(user, purpose, credential: dict) -> WebAuthnChallenge:
    """Single-use: the challenge is burned as soon as it is looked up."""
    value = _challenge_from_credential(credential)
    with transaction.atomic():
        ch = (
            WebAuthnChallenge.objects.select_for_update()
            .filter(user=user, purpose=purpose, challenge=value)
            .first()
        )
        if ch is None or ch.used_at is not None:
            raise WebAuthnError("La solicitud biométrica no es válida o ya se usó.")
        ch.used_at = timezone.now()
        ch.save(update_fields=["used_at"])
    if ch.expires_at < timezone.now():
        raise WebAuthnError("La solicitud biométrica venció. Inténtelo de nuevo.", "confirmation_expired")
    return ch


def _descriptor(cred: WebAuthnCredential) -> PublicKeyCredentialDescriptor:
    return PublicKeyCredentialDescriptor(id=base64url_to_bytes(cred.credential_id))


def registration_options(user) -> dict:
    opts = generate_registration_options(
        rp_id=settings.WEBAUTHN_RP_ID,
        rp_name=settings.WEBAUTHN_RP_NAME,
        user_id=str(user.pk).encode(),
        user_name=user.email,
        user_display_name=user.name or user.email,
        authenticator_selection=AuthenticatorSelectionCriteria(
            authenticator_attachment=AuthenticatorAttachment.PLATFORM,
            resident_key=ResidentKeyRequirement.PREFERRED,
            user_verification=UserVerificationRequirement.REQUIRED,
        ),
        exclude_credentials=[_descriptor(c) for c in user.webauthn_credentials.all()],
    )
    _new_challenge(user, WebAuthnChallenge.Purpose.REGISTER, opts.challenge)
    return options_to_json_dict(opts)


def register_credential(user, credential: dict, label: str) -> WebAuthnCredential:
    ch = _consume_challenge(user, WebAuthnChallenge.Purpose.REGISTER, credential)
    try:
        verified = verify_registration_response(
            credential=credential,
            expected_challenge=base64url_to_bytes(ch.challenge),
            expected_rp_id=settings.WEBAUTHN_RP_ID,
            expected_origin=list(settings.WEBAUTHN_ORIGINS),
            require_user_verification=True,
        )
    except (InvalidRegistrationResponse, WebAuthnException, ValueError, KeyError, TypeError):
        raise WebAuthnError("No se pudo verificar este dispositivo. Inténtelo de nuevo.", "registration_failed")
    cred_id = bytes_to_base64url(verified.credential_id)
    if WebAuthnCredential.objects.filter(credential_id=cred_id).exists():
        raise WebAuthnError("Este dispositivo ya está registrado.", "registration_failed")
    transports = credential.get("response", {}).get("transports") or []
    return WebAuthnCredential.objects.create(
        user=user,
        credential_id=cred_id,
        public_key=verified.credential_public_key,
        sign_count=verified.sign_count,
        transports=transports if isinstance(transports, list) else [],
        label=(label or "").strip()[:100] or "Este dispositivo",
    )


def authentication_options(user, file_sha256: str) -> dict:
    if not SHA256_RE.match(file_sha256 or ""):
        raise WebAuthnError("fileSha256 debe ser un SHA-256 en hexadecimal en minúsculas.", "invalid_request")
    creds = list(user.webauthn_credentials.all())
    if not creds:
        raise WebAuthnError("No hay ningún dispositivo biométrico registrado.", "no_credential")
    opts = generate_authentication_options(
        rp_id=settings.WEBAUTHN_RP_ID,
        allow_credentials=[_descriptor(c) for c in creds],
        user_verification=UserVerificationRequirement.REQUIRED,
    )
    _new_challenge(user, WebAuthnChallenge.Purpose.AUTHENTICATE, opts.challenge, file_sha256)
    return options_to_json_dict(opts)


def parse_assertion(raw: str) -> dict:
    try:
        data = json.loads(raw)
    except ValueError:
        raise WebAuthnError("La respuesta biométrica no tiene un formato válido.")
    if not isinstance(data, dict):
        raise WebAuthnError("La respuesta biométrica no tiene un formato válido.")
    return data


def verify_assertion(user, assertion: dict, file_sha256: str) -> WebAuthnCredential:
    """Verify a biometric assertion bound to `file_sha256`. Raises WebAuthnError."""
    ch = _consume_challenge(user, WebAuthnChallenge.Purpose.AUTHENTICATE, assertion)
    if ch.file_sha256 != file_sha256:
        raise WebAuthnError("La confirmación biométrica corresponde a otro archivo.", "file_mismatch")
    cred_id = assertion.get("id") if isinstance(assertion.get("id"), str) else ""
    cred = user.webauthn_credentials.filter(credential_id=cred_id).first()
    if cred is None:
        raise WebAuthnError("Esta llave de acceso no está registrada en su cuenta.")
    try:
        verified = verify_authentication_response(
            credential=assertion,
            expected_challenge=base64url_to_bytes(ch.challenge),
            expected_rp_id=settings.WEBAUTHN_RP_ID,
            expected_origin=list(settings.WEBAUTHN_ORIGINS),
            credential_public_key=bytes(cred.public_key),
            credential_current_sign_count=cred.sign_count,
            require_user_verification=True,
        )
    except (InvalidAuthenticationResponse, WebAuthnException, ValueError, KeyError, TypeError):
        raise WebAuthnError("No se pudo verificar la confirmación biométrica.")
    if not verified.user_verified:
        raise WebAuthnError("La confirmación biométrica no verificó al usuario.")
    cred.sign_count = verified.new_sign_count
    cred.last_used_at = timezone.now()
    cred.save(update_fields=["sign_count", "last_used_at"])
    return cred
