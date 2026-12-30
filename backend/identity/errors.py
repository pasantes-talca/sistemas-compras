class IdentityError(Exception):
    """Failure while confirming identity. `message` is safe to show; `code` is stable and machine-readable."""

    default_code = "confirmation_invalid"

    def __init__(self, message, code=None):
        super().__init__(message)
        self.code = code or self.default_code
