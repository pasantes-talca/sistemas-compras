import hashlib
import io
from datetime import datetime
from zoneinfo import ZoneInfo

from pypdf import PdfReader, PdfWriter, Transformation
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.pdfgen import canvas

from accounts.profile import format_dni

from . import placement as placement_service

BOX_W, BOX_H = 200, 70
# Timestamps are stored in UTC; the printed day is the one the signer saw on their calendar.
STAMP_TIME_ZONE = ZoneInfo("America/Argentina/Buenos_Aires")


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def caption_lines(signer: str, when: datetime, dni: str = "", job_title: str = "") -> list[str]:
    """The caption, top to bottom. Blank values leave their line out."""
    lines = [f"Firmado por {signer}"]
    if dni:
        lines.append(f"DNI {format_dni(dni)}")
    if job_title:
        lines.append(job_title)
    lines.append(when.astimezone(STAMP_TIME_ZONE).strftime("%d/%m/%Y %H:%M:%S"))
    return lines


def caption_layout(lines: list[str]) -> dict:
    """What a client needs to draw the caption like the PDF does. Widths are at font size 1."""
    return {
        "lines": [{"text": t, "width": stringWidth(t, "Helvetica", 1)} for t in lines],
        "refPageWidth": placement_service.REF_PAGE_WIDTH_PT,
        "ruleGap": placement_service.CAPTION_RULE_GAP_PT,
        "lineHeight": placement_service.CAPTION_LINE_PT,
        "fontSize": placement_service.CAPTION_FONT_PT,
    }


def _fit_font_size(lines: list[str], size: float, max_width: float) -> float:
    """Shrink `size` until the longest caption line fits `max_width`."""
    longest = max(stringWidth(t, "Helvetica", 1) for t in lines)
    return min(size, max_width / longest)


def _overlay(width: float, height: float, signature_png: bytes, lines: list[str]) -> bytes:
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=(width, height))
    margin = 36
    x, y = margin, margin
    img = ImageReader(io.BytesIO(signature_png))
    iw, ih = img.getSize()
    scale = min(BOX_W / iw, BOX_H / ih)
    pitch, gap = placement_service.CAPTION_LINE_PT, placement_service.CAPTION_RULE_GAP_PT
    rule_y = y + len(lines) * pitch + gap  # the last baseline sits 1pt above the margin
    c.drawImage(img, x, rule_y + gap, iw * scale, ih * scale, mask="auto")
    c.setLineWidth(0.5)
    c.line(x, rule_y, x + BOX_W, rule_y)
    c.setFont("Helvetica", _fit_font_size(lines, placement_service.CAPTION_FONT_PT, BOX_W))
    for i, text in enumerate(lines):
        c.drawString(x, y + 1 + (len(lines) - 1 - i) * pitch, text)
    c.save()
    return buf.getvalue()


def png_aspect(signature_png: bytes) -> float:
    """Width / height of the signature image."""
    iw, ih = ImageReader(io.BytesIO(signature_png)).getSize()
    return iw / ih


def _placed_overlay(
    width: float,
    height: float,
    signature_png: bytes,
    lines: list[str],
    placement: "placement_service.Placement",
) -> bytes:
    """Overlay in DISPLAY orientation: signature at the normalized box, caption underneath."""
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=(width, height))
    img = ImageReader(io.BytesIO(signature_png))
    iw, ih = img.getSize()
    scale = width / placement_service.REF_PAGE_WIDTH_PT
    box_w = placement.width * width
    box_h = box_w * ih / iw
    left = placement.x * width
    top = height - placement.y * height
    bottom = top - box_h
    c.drawImage(img, left, bottom, box_w, box_h, mask="auto")
    c.setLineWidth(0.5 * scale)
    rule_y = bottom - placement_service.CAPTION_RULE_GAP_PT * scale
    c.line(left, rule_y, left + box_w, rule_y)
    c.setFont("Helvetica", _fit_font_size(lines, placement_service.CAPTION_FONT_PT * scale, box_w))
    for i, text in enumerate(lines):
        c.drawString(left, rule_y - (i + 1) * placement_service.CAPTION_LINE_PT * scale, text)
    c.save()
    return buf.getvalue()


def _display_to_page_ctm(page):
    """Matrix taking DISPLAY-space points to the page's own (unrotated) user space."""
    box = page.cropbox
    ox, oy = float(box.left), float(box.bottom)
    w, h = float(box.width), float(box.height)
    rotation = page.rotation % 360
    if rotation == 90:
        return (0, 1, -1, 0, ox + w, oy)
    if rotation == 180:
        return (-1, 0, 0, -1, ox + w, oy + h)
    if rotation == 270:
        return (0, -1, 1, 0, ox, oy + h)
    return (1, 0, 0, 1, ox, oy)


def stamp_pdf(
    pdf: bytes,
    signature_png: bytes,
    signer: str,
    when: datetime,
    placement: "placement_service.Placement | None" = None,
    *,
    dni: str = "",
    job_title: str = "",
) -> bytes:
    """Stamp the signature, signer name, DNI, job title and local date. `when` must be timezone-aware.

    With `placement` (normalized, top-left origin, 1-based page) the stamp goes exactly
    there. Without it, it lands at the bottom-left of the last page (legacy behaviour).
    """
    lines = caption_lines(signer, when, dni, job_title)
    writer = PdfWriter(clone_from=io.BytesIO(pdf))
    if placement is None:
        page = writer.pages[-1]
        w, h = float(page.mediabox.width), float(page.mediabox.height)
        overlay = PdfReader(io.BytesIO(_overlay(w, h, signature_png, lines))).pages[0]
        page.merge_page(overlay)
        out = io.BytesIO()
        writer.write(out)
        return out.getvalue()
    page = writer.pages[placement.page - 1]
    box = page.cropbox
    dw, dh = float(box.width), float(box.height)
    if page.rotation % 180:
        dw, dh = dh, dw
    overlay = PdfReader(
        io.BytesIO(_placed_overlay(dw, dh, signature_png, lines, placement))
    ).pages[0]
    page.merge_transformed_page(overlay, Transformation(ctm=_display_to_page_ctm(page)))
    out = io.BytesIO()
    writer.write(out)
    return out.getvalue()
