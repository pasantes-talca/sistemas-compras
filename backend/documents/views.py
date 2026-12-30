from django.conf import settings
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Document
import base64

from .serializers import DocumentCreateSerializer, DocumentSerializer, PlacementPreviewSerializer
from accounts.profile import ProfileIncomplete
from identity.errors import IdentityError
from webauthn_auth import services as webauthn_services

from .services import conversion, delivery, purchase_fields, placement, sending, stamping, validation


def client_ip(request):
    if settings.USE_X_FORWARDED_FOR:
        fwd = request.META.get("HTTP_X_FORWARDED_FOR", "")
        if fwd:
            return fwd.split(",")[0].strip() or None
    return request.META.get("REMOTE_ADDR") or None


def base_qs():
    return Document.objects.select_related("sender", "signature").prefetch_related("deliveries")


def own_or_404(request, pk):
    return get_object_or_404(base_qs().filter(sender=request.user), pk=pk)


def too_large_response(e):
    body = {"detail": str(e), "code": e.code}
    if e.document is not None:
        body["documentId"] = str(e.document.pk)
    return Response(body, status=status.HTTP_400_BAD_REQUEST)


class DocumentListCreateView(APIView):
    parser_classes = [MultiPartParser, FormParser]

    def get(self, request):
        docs = base_qs().filter(sender=request.user)
        return Response(DocumentSerializer(docs, many=True).data)

    def post(self, request):
        ser = DocumentCreateSerializer(data=request.data, context={"request": request})
        ser.is_valid(raise_exception=True)
        d = ser.validated_data
        try:
            raw_assertion = d.get("webauthnAssertion", "")
            assertion = webauthn_services.parse_assertion(raw_assertion) if raw_assertion else None
            doc = sending.send_document(
                sender=request.user,
                signature=d["signature"],
                upload=d["file"],
                message=d["message"],
                purchase=d.get("purchase", ""),
                supplier=d.get("supplier", ""),
                ip=client_ip(request),
                assertion=assertion,
                confirmation_token=d.get("identityConfirmation", ""),
                placement_input={
                    "mode": d.get("placementMode", ""),
                    "x": d.get("placementX", ""),
                    "y": d.get("placementY", ""),
                    "width": d.get("placementWidth", ""),
                    "page": d.get("placementPage", ""),
                },
            )
        except delivery.MailboxNotConfigured as e:
            return Response({"detail": str(e), "code": e.code}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except ProfileIncomplete as e:
            return Response({"detail": str(e), "code": e.code}, status=status.HTTP_400_BAD_REQUEST)
        except delivery.AttachmentTooLarge as e:
            return too_large_response(e)
        except purchase_fields.PurchaseFieldError as e:
            return Response({"detail": str(e), "code": e.code}, status=status.HTTP_400_BAD_REQUEST)
        except placement.PlacementError as e:
            return Response({"detail": str(e), "code": e.code}, status=status.HTTP_400_BAD_REQUEST)
        except IdentityError as e:
            return Response({"detail": str(e), "code": e.code}, status=status.HTTP_400_BAD_REQUEST)
        except validation.FileValidationError as e:
            return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except conversion.ConversionError as e:
            return Response({"detail": str(e)}, status=status.HTTP_422_UNPROCESSABLE_ENTITY)
        doc = base_qs().get(pk=doc.pk)
        return Response(DocumentSerializer(doc).data, status=status.HTTP_201_CREATED)


class DestinationView(APIView):
    """Where signed invoices are emailed, so the UI can say so before sending."""

    def get(self, request):
        try:
            return Response({"configured": True, "mailbox": delivery.get_mailbox()})
        except delivery.MailboxNotConfigured:
            return Response({"configured": False, "mailbox": ""})


class DocumentResendView(APIView):
    """Queue the stored signed PDF for the current mailbox. No re-signing, no identity step.

    Answers 202 with the document: the worker sends it later. While an attempt is pending no
    other one is queued. Resending a document that was already delivered is allowed: the sender may need to
    re-deliver it after the mailbox changed or the mail was lost.
    """

    def post(self, request, pk):
        doc = own_or_404(request, pk)
        try:
            delivery.resend(doc, delivery.get_mailbox(), request.user)
        except delivery.MailboxNotConfigured as e:
            return Response({"detail": str(e), "code": e.code}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except delivery.AttachmentTooLarge as e:
            return too_large_response(e)
        return Response(DocumentSerializer(base_qs().get(pk=doc.pk)).data, status=status.HTTP_202_ACCEPTED)


class PlacementPreviewView(APIView):
    """Stateless: render the last page of an upload so the sender can place the signature on it."""

    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        ser = PlacementPreviewSerializer(data=request.data, context={"request": request})
        ser.is_valid(raise_exception=True)
        upload, signature = ser.validated_data["file"], ser.validated_data["signature"]
        try:
            raw = upload.read()
            kind, _ = validation.validate_upload(upload.name, raw)
            pdf = conversion.to_pdf(raw, kind)
            with signature.image.open("rb") as f:
                aspect = stamping.png_aspect(f.read())
            page_count, page, page_w, page_h = placement.page_dims(pdf)
            png = placement.render_page_png(pdf, page)
        except validation.FileValidationError as e:
            return Response({"detail": str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except conversion.ConversionError as e:
            return Response({"detail": str(e)}, status=status.HTTP_422_UNPROCESSABLE_ENTITY)
        except placement.PlacementError as e:
            return Response({"detail": str(e), "code": e.code}, status=status.HTTP_422_UNPROCESSABLE_ENTITY)
        # The DNI line is reserved even while it is missing: sending requires it.
        lines = stamping.caption_lines(request.user.name, timezone.now(), request.user.dni, request.user.job_title)
        if not request.user.dni:
            lines.insert(1, "DNI sin completar")
        return Response(
            {
                "pageCount": page_count,
                "page": page,
                "pageWidth": page_w,
                "pageHeight": page_h,
                "captionHeight": placement.caption_height(page_w, page_h, len(lines)),
                "caption": stamping.caption_layout(lines),
                "signatureAspect": aspect,
                "defaultWidth": placement.DEFAULT_WIDTH,
                "previewDataUrl": "data:image/png;base64," + base64.b64encode(png).decode(),
            }
        )


class DocumentDetailView(APIView):
    def get(self, request, pk):
        return Response(DocumentSerializer(own_or_404(request, pk)).data)


class DocumentDownloadView(APIView):
    def get(self, request, pk):
        doc = own_or_404(request, pk)
        stem = doc.original_filename.rpartition(".")[0] or doc.original_filename
        filename = validation.sanitize_filename(f"{stem}-firmado.pdf")
        return FileResponse(
            doc.signed_file.open("rb"),
            as_attachment=True,
            filename=filename,
            content_type="application/pdf",
        )
