from rest_framework import status
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from . import services
from .errors import IdentityError


class ConfirmPasswordView(APIView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "identity_confirm"

    def post(self, request):
        try:
            token, confirmation = services.create_password_confirmation(
                request.user, request.data.get("password"), request.data.get("fileSha256")
            )
        except IdentityError as e:
            return Response({"detail": str(e), "code": e.code}, status=status.HTTP_400_BAD_REQUEST)
        return Response({"confirmationToken": token, "expiresAt": confirmation.expires_at})
