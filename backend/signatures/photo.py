"""Turn a photo of a handwritten signature into a transparent PNG that contains only the ink.

Pillow only (no numpy / OpenCV). Pipeline: orient + downscale, estimate the paper
illumination, measure how much darker each pixel is than its local paper, map that to a
soft alpha ramp, take the ink colour from the original pixels, crop to the ink.
"""

import io
from dataclasses import dataclass

from django.conf import settings
from PIL import Image, ImageFilter, ImageMath, ImageOps, UnidentifiedImageError

MAX_SIDE = 2000
CROP_PADDING = 8
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP"}
HEIC_BRANDS = {b"heic", b"heix", b"hevc", b"hevx", b"heim", b"heis", b"mif1", b"msf1", b"heif"}

DEFAULT_SENSITIVITY = 50
# Relative darkness (0 = paper, 1 = black) where alpha starts. Higher sensitivity -> lower cut.
CUT_AT_SENSITIVITY_0 = 0.34
CUT_AT_SENSITIVITY_100 = 0.04
RAMP_WIDTH = 0.12  # alpha goes 0 -> 255 over this much extra darkness
ALPHA_FLOOR = 10  # alpha at or below this is paper noise
MIN_INK_PIXELS = 30

# Ink colour handling lives here. To force a fixed colour later, return a solid layer
# (e.g. Image.new("RGB", rgb.size, (20, 33, 61))) from `ink_color_layer`.
INK_DARKEN = 0.85


class PhotoError(Exception):
    def __init__(self, code: str, detail: str):
        super().__init__(detail)
        self.code = code
        self.detail = detail


@dataclass
class ProcessedPhoto:
    png: bytes
    width: int
    height: int


def parse_sensitivity(raw) -> int:
    if raw is None or str(raw).strip() == "":
        return DEFAULT_SENSITIVITY
    try:
        value = int(str(raw).strip())
    except ValueError:
        raise PhotoError("invalid_sensitivity", "La sensibilidad debe ser un número entero de 0 a 100.")
    if not 0 <= value <= 100:
        raise PhotoError("invalid_sensitivity", "La sensibilidad debe ser un número entero de 0 a 100.")
    return value


def _load(raw: bytes) -> Image.Image:
    max_bytes = settings.SIGNATURE_PHOTO_MAX_BYTES
    if len(raw) > max_bytes:
        raise PhotoError("photo_too_large", f"La foto es demasiado grande. El límite es de {max_bytes // (1024 * 1024)} MB.")
    if raw[4:8] == b"ftyp" and raw[8:12] in HEIC_BRANDS:
        raise PhotoError(
            "heic_not_supported",
            "No se admiten fotos HEIC. Configure la cámara en JPEG (o «más compatible») e inténtelo de nuevo.",
        )
    try:
        probe = Image.open(io.BytesIO(raw))
        probe.verify()
        img = Image.open(io.BytesIO(raw))
        fmt = img.format
        width, height = img.size
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError, Image.DecompressionBombError):
        raise PhotoError("invalid_image", "El archivo no es una imagen válida.")
    if fmt not in ALLOWED_FORMATS:
        raise PhotoError("unsupported_format", "Use una foto JPG, PNG o WEBP.")
    if width * height > settings.SIGNATURE_PHOTO_MAX_PIXELS:
        raise PhotoError("image_dimensions_too_large", "Las dimensiones de la foto son demasiado grandes.")
    try:
        if fmt == "JPEG":
            img.draft("RGB", (MAX_SIDE * 2, MAX_SIDE * 2))
        img.load()
    except (OSError, SyntaxError, ValueError, Image.DecompressionBombError):
        raise PhotoError("invalid_image", "El archivo no es una imagen válida.")
    img = ImageOps.exif_transpose(img)
    if img.mode in ("RGBA", "LA", "P"):
        img = img.convert("RGBA")
        flat = Image.new("RGB", img.size, (255, 255, 255))
        flat.paste(img, mask=img.getchannel("A"))
        img = flat
    else:
        img = img.convert("RGB")
    if max(img.size) > MAX_SIDE:
        img.thumbnail((MAX_SIDE, MAX_SIDE), Image.LANCZOS)
    return img


def _paper_estimate(gray: Image.Image) -> Image.Image:
    """Smooth paper brightness: strokes are removed by a max filter, then blurred."""
    scale = 400 / max(gray.size)
    small = gray.resize((max(1, round(gray.width * scale)), max(1, round(gray.height * scale))), Image.BILINEAR)
    small = small.filter(ImageFilter.MaxFilter(9))
    small = small.filter(ImageFilter.GaussianBlur(max(2, min(small.size) / 30)))
    return small.resize(gray.size, Image.BICUBIC)


def _darkness(gray: Image.Image) -> Image.Image:
    """Float image: 0 where pixel matches the local paper, towards 1 for darker pixels."""
    paper = _paper_estimate(gray)
    return ImageMath.lambda_eval(
        lambda a: 1.0 - a["g"] / (a["p"] + 1.0), g=gray.convert("F"), p=paper.convert("F")
    )


def _alpha_from_darkness(dark: Image.Image, sensitivity: int) -> Image.Image:
    cut = CUT_AT_SENSITIVITY_0 + (CUT_AT_SENSITIVITY_100 - CUT_AT_SENSITIVITY_0) * sensitivity / 100
    alpha = ImageMath.lambda_eval(
        lambda a: (a["d"] - cut) * (255.0 / RAMP_WIDTH), d=dark
    )
    alpha = alpha.convert("L")  # F -> L saturates to 0..255
    alpha = alpha.point(lambda v: 0 if v <= ALPHA_FLOOR else v)
    # Opening drops isolated specks of 1-2 px while keeping pen strokes.
    return alpha.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))


def ink_color_layer(rgb: Image.Image) -> Image.Image:
    """RGB layer holding the ink colour: original colour, taken from the darkest nearby pixels
    (so soft stroke edges do not pick up whitish paper) and slightly darkened."""
    ink = rgb.filter(ImageFilter.MinFilter(5))
    return ink.point(lambda v: int(v * INK_DARKEN))


def process_photo(raw: bytes, sensitivity: int = DEFAULT_SENSITIVITY) -> ProcessedPhoto:
    rgb = _load(raw)
    gray = rgb.convert("L")
    alpha = _alpha_from_darkness(_darkness(gray), sensitivity)

    bbox = alpha.getbbox()
    if bbox is None or sum(alpha.crop(bbox).histogram()[129:]) < MIN_INK_PIXELS:
        raise PhotoError("no_ink_detected", "No se detectó tinta. Use un bolígrafo más oscuro, mejore la luz o suba la sensibilidad.")

    out = ink_color_layer(rgb).convert("RGBA")
    out.putalpha(alpha)
    left, top, right, bottom = bbox
    out = out.crop(
        (
            max(0, left - CROP_PADDING),
            max(0, top - CROP_PADDING),
            min(out.width, right + CROP_PADDING),
            min(out.height, bottom + CROP_PADDING),
        )
    )
    buf = io.BytesIO()
    out.save(buf, "PNG", optimize=True)
    return ProcessedPhoto(png=buf.getvalue(), width=out.width, height=out.height)
