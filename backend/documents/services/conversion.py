import hashlib
import io
import shutil
import subprocess
import tempfile
from pathlib import Path

from django.conf import settings
from django.core.cache import caches
from PIL import Image, UnidentifiedImageError
from pypdf import PdfReader
from pypdf.errors import PyPdfError
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas

from . import msword


class ConversionError(Exception):
    pass


class ConversionUnavailable(ConversionError):
    pass


def find_soffice():
    configured = getattr(settings, "SOFFICE_PATH", "")
    if configured and Path(configured).exists():
        return configured
    for name in ("soffice", "libreoffice"):
        found = shutil.which(name)
        if found:
            return found
    for candidate in (
        r"C:\Program Files\LibreOffice\program\soffice.exe",
        r"C:\Program Files (x86)\LibreOffice\program\soffice.exe",
    ):
        if Path(candidate).exists():
            return candidate
    return None


def _image_to_pdf(data: bytes) -> bytes:
    try:
        img = Image.open(io.BytesIO(data))
        img.load()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
        raise ConversionError("No se pudo leer la imagen.")
    # ReportLab embeds a JPEG's own bytes only when it opens the file itself. Decoding it first
    # would store raw pixels, several times larger to email.
    source = ImageReader(io.BytesIO(data)) if img.format == "JPEG" and img.mode in ("RGB", "L") else None
    if img.mode in ("RGBA", "LA", "P"):
        img = img.convert("RGBA")
        bg = Image.new("RGB", img.size, (255, 255, 255))
        bg.paste(img, mask=img.split()[-1])
        img = bg
    else:
        img = img.convert("RGB")
    page_w, page_h = A4
    margin = 36
    max_w, max_h = page_w - 2 * margin, page_h - 2 * margin
    scale = min(max_w / img.width, max_h / img.height)
    w, h = img.width * scale, img.height * scale
    out = io.BytesIO()
    c = canvas.Canvas(out, pagesize=A4)
    c.drawImage(source or ImageReader(img), (page_w - w) / 2, page_h - margin - h, w, h)
    c.showPage()
    c.save()
    return out.getvalue()


def _word_to_pdf(data: bytes, kind: str) -> bytes:
    soffice = find_soffice()
    if not soffice and not msword.is_available():
        raise ConversionUnavailable(
            "La conversión de Word no está disponible: el servidor no tiene Microsoft Word ni LibreOffice. "
            "Adjunte un PDF o una imagen."
        )
    # Word can hold the file a moment after a forced stop; that must not hide the real error.
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        src = Path(tmp) / f"input.{kind}"
        src.write_bytes(data)
        out = Path(tmp) / "input.pdf"
        profile = Path(tmp) / "profile"
        cmd = [
            soffice,
            f"-env:UserInstallation={profile.as_uri()}",
            "--headless",
            "--norestore",
            "--convert-to",
            "pdf",
            "--outdir",
            tmp,
            str(src),
        ]
        try:
            if soffice:
                subprocess.run(
                    cmd, check=True, capture_output=True, timeout=settings.SOFFICE_TIMEOUT_SECONDS
                )
            else:
                msword.convert(src, out, settings.SOFFICE_TIMEOUT_SECONDS)
        except subprocess.TimeoutExpired:
            raise ConversionError("La conversión de Word superó el tiempo de espera.")
        except (subprocess.CalledProcessError, OSError):
            raise ConversionError("Falló la conversión de Word.")
        if not out.exists():
            raise ConversionError("La conversión de Word no generó ningún archivo.")
        return out.read_bytes()


def to_pdf(data: bytes, kind: str) -> bytes:
    """Return PDF bytes for any supported kind. Raises ConversionError subclasses."""
    if kind == "pdf":
        try:
            reader = PdfReader(io.BytesIO(data))
            if reader.is_encrypted:
                raise ConversionError("No se admiten PDF cifrados.")
            if len(reader.pages) == 0:
                raise ConversionError("El PDF no tiene páginas.")
        except (PyPdfError, ValueError, OSError, KeyError, AttributeError):
            raise ConversionError("El PDF está dañado o no se puede leer.")
        return data
    if kind in ("png", "jpg"):
        return _image_to_pdf(data)
    if kind in ("doc", "docx"):
        key = f"{kind}-{hashlib.sha256(data).hexdigest()}"
        pdf = caches["conversions"].get(key)
        if pdf is None:
            pdf = _word_to_pdf(data, kind)
            caches["conversions"].set(key, pdf)
        return pdf
    raise ConversionError("Tipo de archivo no admitido.")
