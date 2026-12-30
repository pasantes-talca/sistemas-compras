from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from . import services
from .models import WebAuthnCredential


class CredentialSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    label = serializers.CharField()
    createdAt = serializers.DateTimeField(source="created_at")
    lastUsedAt = serializers.DateTimeField(source="last_used_at")


def bad(message, code="invalid_request"):
    return Response({"detail": message, "code": code}, status=status.HTTP_400_BAD_REQUEST)


class RegisterOptionsView(APIView):
    def post(self, request):
        return Response(services.registration_options(request.user))


class RegisterVerifyView(APIView):
    def post(self, request):
        credential = request.data.get("credential")
        if not isinstance(credential, dict):
            return bad("Falta el campo credential.")
        label = request.data.get("label", "")
        if not isinstance(label, str):
            return bad("El campo label debe ser texto.")
        try:
            cred = services.register_credential(request.user, credential, label)
        except services.WebAuthnError as e:
            return bad(str(e), e.code)
        return Response(CredentialSerializer(cred).data, status=status.HTTP_201_CREATED)


class CredentialListView(APIView):
    def get(self, request):
        return Response(CredentialSerializer(request.user.webauthn_credentials.all(), many=True).data)


class CredentialDetailView(APIView):
    def _get(self, request, pk):
        return get_object_or_404(WebAuthnCredential, pk=pk, user=request.user)

    def patch(self, request, pk):
        cred = self._get(request, pk)
        label = request.data.get("label")
        if not isinstance(label, str) or not label.strip():
            return bad("Falta el campo label.")
        cred.label = label.strip()[:100]
        cred.save(update_fields=["label"])
        return Response(CredentialSerializer(cred).data)

    def delete(self, request, pk):
        self._get(request, pk).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class AuthenticateOptionsView(APIView):
    def post(self, request):
        sha = request.data.get("fileSha256")
        if not isinstance(sha, str):
            return bad("Falta el campo fileSha256.")
        try:
            return Response(services.authentication_options(request.user, sha))
        except services.WebAuthnError as e:
            return bad(str(e), e.code)
