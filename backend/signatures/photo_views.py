from rest_framework import status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

import base64

from .photo import PhotoError, parse_sensitivity, process_photo
from .serializers import SignatureSerializer
from .services import SignatureConflict, save_signature
from .views import conflict_response


def _error(e: PhotoError) -> Response:
    return Response({"detail": e.detail, "code": e.code}, status=status.HTTP_400_BAD_REQUEST)


def _process_request(request):
    upload = request.FILES.get("photo")
    if upload is None:
        raise PhotoError("photo_required", "Elija una foto de su firma.")
    sensitivity = parse_sensitivity(request.data.get("sensitivity"))
    return process_photo(upload.read(), sensitivity)


class PhotoPreviewView(APIView):
    """Stateless: processes the photo and returns the transparent PNG. Nothing is stored."""

    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        try:
            result = _process_request(request)
        except PhotoError as e:
            return _error(e)
        return Response(
            {
                "dataUrl": "data:image/png;base64," + base64.b64encode(result.png).decode(),
                "width": result.width,
                "height": result.height,
            }
        )


class PhotoSaveView(APIView):
    """Reprocesses the photo on the server, so the stored PNG never comes from the client."""

    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        name = str(request.data.get("name", "")).strip()
        if not name or len(name) > 100:
            return _error(PhotoError("invalid_name", "Ingrese un nombre de hasta 100 caracteres."))
        try:
            result = _process_request(request)
        except PhotoError as e:
            return _error(e)
        try:
            sig = save_signature(
                user=request.user,
                name=name,
                png=result.png,
                source="photo",
                replace_id=str(request.data.get("replaceId", "")).strip(),
            )
        except SignatureConflict as e:
            return conflict_response(e)
        return Response(SignatureSerializer(sig, context={"request": request}).data, status=status.HTTP_201_CREATED)
