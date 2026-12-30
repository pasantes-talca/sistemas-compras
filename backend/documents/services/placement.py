"""Where the signature stamp goes on the page.

All geometry is NORMALIZED: x, y, width are fractions of the page width/height with the
origin at the top-left, so a box means the same thing at any page size or preview DPI.
The stamp is the signature image (`width` wide, height from the PNG aspect ratio) plus a
caption strip below it; `box_height` returns the height of both together.
"""

import io
import math
from dataclasses import dataclass

import pypdfium2 as pdfium
from PIL import Image

DEFAULT_WIDTH = 0.25  # initial stamp width offered by the placement picker
MANUAL_MIN_WIDTH = 0.05  # manual width must be strictly greater

REF_PAGE_WIDTH_PT = 595.0  # A4: caption metrics are defined here and scale with page width
# Caption strip below the signature, in points at REF_PAGE_WIDTH_PT.
CAPTION_RULE_GAP_PT = 2.0  # signature image to rule
CAPTION_LINE_PT = 9.0  # baseline to baseline; the first baseline is one line below the rule
CAPTION_DESCENT_PT = 4.0  # below the last baseline, for descenders
CAPTION_FONT_PT = 8.0  # shrunk when the longest line is wider than the signature
DEFAULT_CAPTION_LINES = 3  # signer, DNI and date; a job title adds one


class PlacementError(ValueError):
    """Bad placement input. `message` is safe to show; `code` is stable and machine-readable."""

    def __init__(self, message, code):
        super().__init__(message)
        self.code = code


@dataclass(frozen=True)
class Placement:
    mode: str  # "manual"
    page: int  # 1-based
    x: float
    y: float
    width: float


@dataclass(frozen=True)
class ManualInput:
    x: float
    y: float
    width: float
    page: int | None


def caption_height(page_w: float, page_h: float, lines: int = DEFAULT_CAPTION_LINES) -> float:
    """Normalized height of a caption strip with `lines` text lines."""
    points = CAPTION_RULE_GAP_PT + lines * CAPTION_LINE_PT + CAPTION_DESCENT_PT
    return points * (page_w / REF_PAGE_WIDTH_PT) / page_h


def box_height(width: float, aspect: float, page_w: float, page_h: float, lines: int = DEFAULT_CAPTION_LINES) -> float:
    """Normalized height of the whole stamp (image + caption) for a normalized `width`."""
    return width * page_w / aspect / page_h + caption_height(page_w, page_h, lines)


# ---------------------------------------------------------------- input parsing

def parse_mode(raw) -> str:
    """The sender must always say where the signature goes: only manual placement is accepted."""
    mode = raw.strip().lower() if isinstance(raw, str) else raw
    if mode != "manual":
        raise PlacementError("Indique dónde va la firma en la página.", "invalid_placement_mode")
    return mode


def _number(raw) -> float:
    try:
        value = float(str(raw).strip())
    except (TypeError, ValueError):
        raise PlacementError("Los valores de posición deben ser números.", "placement_invalid_number")
    if not math.isfinite(value):
        raise PlacementError("Los valores de posición deben ser números finitos.", "placement_invalid_number")
    return value


def parse_manual(data) -> ManualInput:
    """Cheap validation that needs no page data. `data` has x, y, width and optional page."""
    for key in ("x", "y", "width"):
        if data.get(key) in (None, ""):
            raise PlacementError("La colocación manual requiere x, y y ancho.", "placement_missing_fields")
    x, y, width = _number(data["x"]), _number(data["y"]), _number(data["width"])
    if not (0 <= x <= 1 and 0 <= y <= 1 and width <= 1):
        raise PlacementError("x, y y el ancho deben estar entre 0 y 1.", "placement_out_of_range")
    if width <= MANUAL_MIN_WIDTH:
        raise PlacementError(
            f"La firma es demasiado pequeña. Su ancho debe superar el {MANUAL_MIN_WIDTH:.0%} del ancho de la página.",
            "placement_width_too_small",
        )
    if x + width > 1 + 1e-9:
        raise PlacementError("La firma sobrepasa el borde derecho de la página.", "placement_out_of_bounds")
    page = data.get("page")
    page_no = None
    if page not in (None, ""):
        try:
            page_no = int(str(page).strip())
        except ValueError:
            raise PlacementError("La página debe ser un número entero a partir de 1.", "invalid_page")
        if page_no < 1:
            raise PlacementError("La página debe ser un número entero a partir de 1.", "invalid_page")
    return ManualInput(x=x, y=y, width=width, page=page_no)


def resolve_manual(
    m: ManualInput, *, page_count: int, aspect: float, page_w: float, page_h: float,
    caption_lines: int = DEFAULT_CAPTION_LINES,
) -> Placement:
    """Check a parsed manual box against the real page; `page_w/page_h` are those of the chosen page."""
    page = m.page if m.page is not None else page_count
    if page > page_count:
        raise PlacementError(f"El documento tiene {page_count} {'página' if page_count == 1 else 'páginas'}; la página {page} no existe.", "invalid_page")
    if m.y + box_height(m.width, aspect, page_w, page_h, caption_lines) > 1 + 1e-9:
        raise PlacementError("La firma sobrepasa el borde inferior de la página.", "placement_out_of_bounds")
    return Placement("manual", page, m.x, m.y, m.width)


# ---------------------------------------------------------------- PDF pages

def _open(pdf: bytes):
    try:
        return pdfium.PdfDocument(pdf)
    except pdfium.PdfiumError as e:
        raise PlacementError("No se pudo leer el PDF.", "unreadable_document") from e


def _clamp_page(page_count, page):
    return page_count if page is None else min(max(page, 1), page_count)


def page_dims(pdf: bytes, page: int | None = None):
    """(page_count, page_number, width_pt, height_pt) with rotation applied."""
    doc = _open(pdf)
    try:
        count = len(doc)
        number = _clamp_page(count, page)
        w, h = doc[number - 1].get_size()
        return count, number, float(w), float(h)
    finally:
        doc.close()


def render_page_png(pdf: bytes, page: int | None = None, max_width: int = 900) -> bytes:
    doc = _open(pdf)
    try:
        number = _clamp_page(len(doc), page)
        pg = doc[number - 1]
        scale = min(max_width / pg.get_width(), 2.0)
        img = pg.render(scale=scale).to_pil().convert("RGB")
        if img.width > max_width:
            img = img.resize((max_width, max(1, round(img.height * max_width / img.width))), Image.LANCZOS)
    finally:
        doc.close()
    out = io.BytesIO()
    img.save(out, "PNG", optimize=True)
    return out.getvalue()
