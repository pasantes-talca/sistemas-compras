import io
import re
import unicodedata
import zipfile

from django.conf import settings

ALLOWED_EXTENSIONS = {
    "pdf": {"pdf"},
    "png": {"png"},
    "jpg": {"jpg", "jpeg"},
    "doc": {"doc"},
    "docx": {"docx"},
}
CONTENT_TYPES = {
    "pdf": "application/pdf",
    "png": "image/png",
    "jpg": "image/jpeg",
    "doc": "application/msword",
    "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}


class FileValidationError(ValueError):
    pass


def detect_kind(data: bytes):
    """Detect the real file type from magic bytes. Returns None when unsupported."""
    head = data[:2048]
    if b"%PDF-" in head[:1024] and head.lstrip(b"\x00 \t\r\n").startswith(b"%PDF-"):
        return "pdf"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if data.startswith(b"\xff\xd8\xff"):
        return "jpg"
    if data.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"):
        return "doc"
    if data.startswith(b"PK\x03\x04"):
        try:
            with zipfile.ZipFile(io.BytesIO(data)) as z:
                if "word/document.xml" in z.namelist():
                    return "docx"
        except zipfile.BadZipFile:
            return None
    return None


def sanitize_filename(name: str) -> str:
    name = unicodedata.normalize("NFKD", name or "").encode("ascii", "ignore").decode()
    name = name.replace("\\", "/").split("/")[-1]
    stem, dot, ext = name.rpartition(".")
    if not dot:
        stem, ext = name, ""
    stem = re.sub(r"[^A-Za-z0-9._ -]+", "_", stem).strip(" ._-")
    stem = re.sub(r"\.{2,}", ".", stem)[:100] or "documento"
    ext = re.sub(r"[^A-Za-z0-9]", "", ext).lower()[:5]
    return f"{stem}.{ext}" if ext else stem


def validate_upload(filename: str, data: bytes):
    """Return (kind, safe_filename) or raise FileValidationError."""
    if not data:
        raise FileValidationError("El archivo está vacío.")
    if len(data) > settings.DOCUMENT_MAX_BYTES:
        raise FileValidationError(
            f"El archivo es demasiado grande. El límite es de {settings.DOCUMENT_MAX_BYTES // (1024 * 1024)} MB."
            if settings.DOCUMENT_MAX_BYTES >= 1024 * 1024
            else f"El archivo es demasiado grande. El límite es de {settings.DOCUMENT_MAX_BYTES} bytes."
        )
    safe = sanitize_filename(filename)
    ext = safe.rpartition(".")[2].lower() if "." in safe else ""
    if not any(ext in exts for exts in ALLOWED_EXTENSIONS.values()):
        raise FileValidationError("Tipo de archivo no admitido. Use PDF, JPG, PNG, DOC o DOCX.")
    kind = detect_kind(data)
    if kind is None:
        raise FileValidationError("El contenido del archivo no es un PDF, una imagen ni un documento de Word admitido.")
    if ext not in ALLOWED_EXTENSIONS[kind]:
        raise FileValidationError("La extensión del archivo no coincide con su contenido.")
    return kind, safe
