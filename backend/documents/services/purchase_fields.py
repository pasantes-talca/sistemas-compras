MAX_LENGTH = 120


class PurchaseFieldError(ValueError):
    """Bad purchase / supplier text. `code` is stable and machine-readable."""

    def __init__(self, message, code):
        super().__init__(message)
        self.code = code


def _clean_one(value, name, label, title) -> str:
    text = (value or "").strip()
    if not text:
        raise PurchaseFieldError(f"Ingrese {label}.", f"{name}_required")
    if len(text) > MAX_LENGTH:
        raise PurchaseFieldError(
            f"El campo «{title}» admite como máximo {MAX_LENGTH} caracteres.", f"{name}_too_long"
        )
    return text


def clean(purchase, supplier) -> tuple[str, str]:
    """Trim and validate the hand-typed purchase and supplier (both required)."""
    return (
        _clean_one(purchase, "purchase", "lo que se compró", "Qué se compró"),
        _clean_one(supplier, "supplier", "el proveedor", "Proveedor"),
    )
