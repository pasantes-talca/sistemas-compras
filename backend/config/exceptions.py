import math

from django.http import Http404
from rest_framework.exceptions import Throttled
from rest_framework.views import exception_handler


def _first_message(data):
    if isinstance(data, dict):
        for key, value in data.items():
            msg = _first_message(value)
            if msg:
                return msg if key in ("detail", "non_field_errors") else f"{key}: {msg}"
    elif isinstance(data, (list, tuple)):
        for item in data:
            msg = _first_message(item)
            if msg:
                return msg
    elif data is not None:
        return str(data)
    return ""


def api_exception_handler(exc, context):
    """Guarantee a human-readable `detail` string on every error response."""
    response = exception_handler(exc, context)
    if response is not None and isinstance(exc, Throttled):
        wait = math.ceil(exc.wait) if exc.wait else 60
        response.data = {"detail": f"Demasiados intentos. Inténtelo de nuevo en {wait} {'segundo' if wait == 1 else 'segundos'}.", "code": "throttled"}
        return response
    if response is not None and isinstance(exc, Http404):
        # get_object_or_404 raises an English message that LANGUAGE_CODE does not translate.
        response.data = {"detail": "No se encontró el elemento solicitado."}
        return response
    if response is not None and isinstance(response.data, (dict, list)):
        if not (isinstance(response.data, dict) and isinstance(response.data.get("detail"), str)):
            response.data = {"detail": _first_message(response.data) or "Solicitud no válida.",
                             "errors": response.data}
    return response
