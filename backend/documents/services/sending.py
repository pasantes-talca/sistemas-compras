import hashlib

from django.core.files.base import ContentFile
from django.db import transaction
from django.utils import timezone

from accounts import profile
from identity import services as identity_services

from ..models import Document
from . import conversion, delivery, purchase_fields, placement as placement_service, stamping, validation


def send_document(
    *, sender, signature, upload, message, ip, purchase="", supplier="",
    assertion=None, confirmation_token=None, placement_input=None
):
    """Validate, convert, stamp, persist and queue the signed PDF for the invoices mailbox.

    Exactly one of `assertion` (WebAuthn, bound to the SHA-256 of the original
    upload) or `confirmation_token` (password confirmation for that same hash) is
    required. Raises validation.FileValidationError, conversion.ConversionError
    or identity.errors.IdentityError before anything is written. Raises
    delivery.MailboxNotConfigured / delivery.AttachmentTooLarge (upload too big) before the
    identity confirmation is consumed, as does accounts.profile.ProfileIncomplete (no DNI). A signed result that is too
    big is kept: delivery.AttachmentTooLarge then carries the saved document, marked failed.

    Nothing is emailed here; the `send_deliveries` worker sends the pending attempt.

    `purchase` and `supplier` (both required) are validated first, with the
    placement checks, so a typo never burns the single-use identity confirmation.

    `placement_input` (required) is a dict with `mode` ("manual"), `x`, `y`, `width` and optional
    `page`. Its cheap checks run before the identity check so a typo does not burn the
    single-use confirmation; checks that need the page size run after conversion.
    """
    mailbox = delivery.get_mailbox()
    profile.require_complete(sender)
    placement_service.parse_mode((placement_input or {}).get("mode"))
    manual = placement_service.parse_manual(placement_input)
    purchase, supplier = purchase_fields.clean(purchase, supplier)
    raw = upload.read()
    kind, safe_name = validation.validate_upload(upload.name, raw)
    delivery.check_size(len(raw))
    identity = identity_services.verify_identity(
        sender,
        file_sha256=hashlib.sha256(raw).hexdigest(),
        assertion=assertion,
        confirmation_token=confirmation_token,
    )
    pdf = conversion.to_pdf(raw, kind)
    with signature.image.open("rb") as f:
        sig_png = f.read()
    now = timezone.now()
    signer = {"dni": sender.dni, "job_title": sender.job_title}
    aspect = stamping.png_aspect(sig_png)
    count, _, page_w, page_h = placement_service.page_dims(pdf, manual.page)
    chosen = placement_service.resolve_manual(
        manual, page_count=count, aspect=aspect, page_w=page_w, page_h=page_h,
        caption_lines=len(stamping.caption_lines(sender.name, now, **signer)),
    )
    signed = stamping.stamp_pdf(pdf, sig_png, sender.name, now, placement=chosen, **signer)

    too_large = None
    with transaction.atomic():
        doc = Document(
            sender=sender,
            signature=signature,
            original_filename=safe_name,
            content_type=validation.CONTENT_TYPES[kind],
            file_size=len(raw),
            sha256=stamping.sha256_hex(signed),
            message=message,
            purchase=purchase,
            supplier=supplier,
            sender_ip=ip,
            identity_method=identity.method,
            identity_verified_at=identity.verified_at,
            webauthn_credential=identity.credential,
            placement_mode=chosen.mode,
            placement_page=chosen.page,
            placement_x=chosen.x,
            placement_y=chosen.y,
            placement_width=chosen.width,
        )
        doc.original_file.save("original", ContentFile(raw), save=False)
        doc.signed_file.save("signed.pdf", ContentFile(signed), save=False)
        doc.save()
        try:
            delivery.check_size(len(signed), doc)
        except delivery.AttachmentTooLarge as e:
            delivery.record_failure(doc, mailbox, sender, e)
            too_large = e  # raised after the commit, so the document is kept
        else:
            delivery.queue(doc, mailbox, sender)
    if too_large:
        raise too_large
    return doc
