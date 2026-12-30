from django.contrib.auth import get_user_model
from django.core.files.base import ContentFile
from django.db import IntegrityError, transaction
from django.db.models import F
from django.utils import timezone

from .models import Signature


class SignatureConflict(Exception):
    MESSAGES = {
        "signature_exists": "Ya tiene una firma guardada. Revísela y vuelva a guardar para reemplazarla.",
        "signature_changed": "La firma cambió en otra sesión. Revísela e inténtelo de nuevo.",
    }

    def __init__(self, code):
        super().__init__(self.MESSAGES[code])
        self.code = code


def save_signature(*, user, name, png, source, replace_id=""):
    """Create the user's signature, or atomically replace the one identified by `replace_id`.

    `png` must already be validated. The previous row and image are kept (soft delete).
    """
    signature = Signature(user=user, name=name, source=source)
    try:
        with transaction.atomic():
            # A no-op write first: it locks the user row on PostgreSQL and takes the write
            # lock on SQLite (which ignores SELECT ... FOR UPDATE), so saves run one at a time.
            get_user_model().objects.filter(pk=user.pk).update(is_active=F("is_active"))
            current = Signature.objects.filter(user=user, deleted_at__isnull=True).first()
            if current is not None and not replace_id:
                raise SignatureConflict("signature_exists")
            if replace_id and (current is None or str(current.pk) != replace_id.lower()):
                raise SignatureConflict("signature_changed")
            if current is not None:
                # Must precede the insert: the unique index is checked immediately.
                current.deleted_at = timezone.now()
                current.save(update_fields=["deleted_at"])
            signature.image.save("signature.png", ContentFile(png), save=False)
            signature.save()
    except Exception as error:
        # No row references the new file once the transaction rolls back.
        if signature.image:
            signature.image.delete(save=False)
        if isinstance(error, IntegrityError):
            raise SignatureConflict("signature_changed") from error
        raise
    return signature
