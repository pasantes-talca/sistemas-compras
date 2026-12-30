import logging
from datetime import timedelta
from email.utils import formataddr, parseaddr

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.mail import EmailMessage, get_connection
from django.core.validators import validate_email
from django.db import connection, transaction
from django.utils import timezone

from ..models import Delivery, Document
from . import validation
from .stamping import STAMP_TIME_ZONE

logger = logging.getLogger(__name__)

MAX_ERROR_LENGTH = 200


class MailboxNotConfigured(Exception):
    code = "mailbox_not_configured"

    def __init__(self):
        super().__init__("El envío de facturas no está disponible: falta el buzón de facturas o no es válido. Consulte a un administrador.")


class AttachmentTooLarge(ValueError):
    code = "attachment_too_large"

    def __init__(self, size, limit, document=None):
        mb = limit // (1024 * 1024) or 1
        super().__init__(f"La factura firmada es demasiado grande para enviarla por correo (límite: {mb} MB).")
        self.size = size
        self.document = document


def get_mailbox() -> str:
    """The configured invoices mailbox, or raise MailboxNotConfigured."""
    value = (getattr(settings, "INVOICE_MAILBOX", "") or "").strip()
    try:
        validate_email(value)
    except ValidationError:
        raise MailboxNotConfigured() from None
    return value


def check_size(size: int, document=None) -> None:
    limit = settings.INVOICE_ATTACHMENT_MAX_BYTES
    if size > limit:
        raise AttachmentTooLarge(size, limit, document)


def single_line(value: str) -> str:
    """Collapse CR/LF (header injection safety) into single spaces."""
    return " ".join((value or "").replace("\r", " ").replace("\n", " ").split())


def attachment_name(doc) -> str:
    stem = doc.original_filename.rpartition(".")[0] or doc.original_filename
    return validation.sanitize_filename(f"firmado-{stem}.pdf")


def _domain(address: str) -> str:
    return parseaddr(address)[1].rpartition("@")[2].lower()


def sends_as_user(user) -> bool:
    """Only addresses in the DEFAULT_FROM_EMAIL domain can be used as From; the mail server rejects others."""
    domain = _domain(user.email)
    return bool(domain) and domain == _domain(settings.DEFAULT_FROM_EMAIL)


def _personal_address(user) -> list[str]:
    """The user's address, or nothing when the account logs in with a word that is not an email."""
    try:
        validate_email(user.email)
    except ValidationError:
        return []
    return [user.email]


def build_message(doc, mailbox: str, pdf: bytes) -> EmailMessage:
    sender = single_line(doc.sender.name)
    subject = f"{sender} envió una factura firmada: {single_line(doc.purchase)} ({single_line(doc.supplier)})"
    lines = [
        f"Compra: {doc.purchase}",
        f"Proveedor: {doc.supplier}",
    ]
    if doc.message:
        lines.append(f"Mensaje: {doc.message}")
    lines += [
        f"Archivo original: {doc.original_filename}",
        f"Fecha: {doc.created_at.astimezone(STAMP_TIME_ZONE):%d/%m/%Y %H:%M} (hora de Argentina)",
        "",
        "La factura firmada está adjunta.",
    ]
    personal = _personal_address(doc.sender)
    msg = EmailMessage(
        subject=subject,
        body="\n".join(lines) + "\n",
        from_email=formataddr((sender, doc.sender.email)) if sends_as_user(doc.sender) else settings.DEFAULT_FROM_EMAIL,
        to=[mailbox],
        cc=[a for a in personal if a.lower() != mailbox.lower()],
        reply_to=personal,
    )
    msg.attach(attachment_name(doc), pdf, "application/pdf")
    return msg


def _short_error(exc: Exception) -> str:
    # Class name plus a trimmed one-line message; SMTP errors carry server replies, never our credentials.
    # NUL bytes are dropped: PostgreSQL rejects them, and the row could then never leave `pending`.
    text = single_line(f"{type(exc).__name__}: {exc}".replace("\x00", ""))
    password = getattr(settings, "EMAIL_HOST_PASSWORD", "")
    if password:
        text = text.replace(password, "***")
    return text[:MAX_ERROR_LENGTH]


def _from_address(user) -> str:
    return user.email if sends_as_user(user) else settings.DEFAULT_FROM_EMAIL[:254]


def queue(doc, mailbox: str, user) -> Delivery:
    """Add a pending attempt, triggered by `user`. The `send_deliveries` worker emails it.

    Joins the caller's transaction on purpose, so a new document and its first attempt are
    committed together. The pending row is the queue entry: it stays until a worker records
    the outcome, even if a process dies.
    """
    now = timezone.now()
    previous = doc.deliveries.values_list("created_at", flat=True).first()
    if previous and previous >= now:
        # Coarse clocks (Windows) can repeat a timestamp; "latest attempt" must stay unambiguous.
        now = previous + timedelta(microseconds=1)
    return Delivery.objects.create(
        document=doc,
        triggered_by=user,
        from_address=_from_address(doc.sender),
        to_address=mailbox,
        created_at=now,
    )


def record_failure(doc, mailbox: str, user, error: Exception) -> None:
    """Log an attempt that cannot be sent, without queueing it."""
    _fail(queue(doc, mailbox, user), str(error))


def resend(doc, mailbox: str, user) -> None:
    """Queue the stored signed PDF again, unless the latest attempt is still pending.

    Raises AttachmentTooLarge after logging a failed attempt.
    """
    too_large = None
    with transaction.atomic():
        # Serializes concurrent resends of one document. The worker locks only delivery rows,
        # so this never waits for an email being sent.
        Document.objects.select_for_update().get(pk=doc.pk)
        if doc.deliveries.values_list("status", flat=True).first() == Delivery.Status.PENDING:
            return
        try:
            check_size(doc.signed_file.size, doc)
        except AttachmentTooLarge as e:
            record_failure(doc, mailbox, user, e)
            too_large = e  # raised after the commit, so the failed attempt is kept
        else:
            queue(doc, mailbox, user)
    if too_large:
        raise too_large


def _fail(attempt: Delivery, message: str) -> None:
    attempt.status = Delivery.Status.FAILED
    attempt.error = message[:MAX_ERROR_LENGTH]
    attempt.save(update_fields=["status", "error"])


def send_timeout(size: int) -> int:
    """Socket timeout for one message. EMAIL_TIMEOUT is per socket operation, but sending the
    whole message body counts as one, so large attachments get extra time (100 KB/s floor)."""
    encoded = size * 4 // 3  # base64
    return settings.EMAIL_TIMEOUT + -(-encoded // 100_000)  # rounded up


def _send(attempt: Delivery) -> None:
    """Email one claimed attempt and record the outcome on it."""
    # Loaded outside the `try`: a database error here must leave the row pending, not failed.
    doc = attempt.document
    sender = doc.sender
    try:
        with doc.signed_file.open("rb") as f:
            pdf = f.read()
        check_size(len(pdf), doc)
        message = build_message(doc, attempt.to_address, pdf)
        message.connection = get_connection(timeout=send_timeout(len(pdf)))
        message.send(fail_silently=False)
    except AttachmentTooLarge as e:
        _fail(attempt, str(e))
    except Exception as exc:
        logger.exception("Could not email document %s", doc.pk)
        _fail(attempt, _short_error(exc))
    else:
        attempt.status = Delivery.Status.SENT
        attempt.from_address = _from_address(sender)
        attempt.delivered_at = timezone.now()
        attempt.save(update_fields=["status", "from_address", "delivered_at"])


def send_next() -> Delivery | None:
    """Claim the oldest pending attempt, email it and return it; None when nothing is pending.

    The row stays locked until the outcome is committed, so two workers never send the same
    one, and a worker that dies releases it still pending. Delivery is therefore at least once:
    dying after the mail server accepted the message but before the commit sends it again.
    """
    with transaction.atomic():
        attempt = (
            Delivery.objects.filter(status=Delivery.Status.PENDING)
            .order_by("created_at", "pk")
            # Ignored by databases without row locks (SQLite).
            .select_for_update(skip_locked=connection.features.has_select_for_update_skip_locked)
            .first()
        )
        if attempt is not None:
            _send(attempt)
    return attempt
