"""The signer's printable data (DNI and job title): validation, normalization and display.

Shared by the profile API, the admin form, the stamp and the send requirement.
"""

import re
import unicodedata

DNI_MAX_DIGITS = 8
JOB_TITLE_MAX = 80  # also keeps the stamp caption readable: the caption shrinks to fit its longest line


class ProfileValueError(ValueError):
    """Bad profile value. `message` is safe to show to the user."""


class ProfileIncomplete(Exception):
    """The signer is missing data that must be printed on the stamp."""

    code = "profile_incomplete"

    def __init__(self, message="Complete su DNI en «Mi perfil» antes de firmar facturas."):
        super().__init__(message)


def normalize_dni(raw: str) -> str:
    """Digits only, accepting dots and spaces. Blank stays blank."""
    if not raw.strip():
        return ""
    digits = re.sub(r"[.\s]", "", raw)
    if not re.fullmatch(r"[0-9]{7,8}", digits):
        raise ProfileValueError("El DNI debe tener 7 u 8 dígitos.")
    return digits


def format_dni(digits: str) -> str:
    """12345678 -> 12.345.678."""
    groups = []
    while digits:
        groups.insert(0, digits[-3:])
        digits = digits[:-3]
    return ".".join(groups)


def normalize_job_title(raw: str) -> str:
    title = " ".join(raw.split())
    if any(unicodedata.category(c).startswith("C") for c in title):
        raise ProfileValueError("El puesto contiene caracteres no permitidos.")
    if len(title) > JOB_TITLE_MAX:
        raise ProfileValueError(f"El puesto admite como máximo {JOB_TITLE_MAX} caracteres.")
    return title


def require_complete(user) -> None:
    """Raise ProfileIncomplete unless `user` has a valid DNI. The job title is optional."""
    try:
        complete = bool(normalize_dni(user.dni))
    except ProfileValueError:
        complete = False
    if not complete:
        raise ProfileIncomplete()
