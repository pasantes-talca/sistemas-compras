from django.utils import timezone
from rest_framework import mixins, status, viewsets
from rest_framework.response import Response

from .models import Signature
from .serializers import SignatureSerializer
from .services import SignatureConflict


def conflict_response(e: SignatureConflict) -> Response:
    return Response({"detail": str(e), "code": e.code}, status=status.HTTP_409_CONFLICT)


class SignatureViewSet(
    mixins.ListModelMixin, mixins.CreateModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet
):
    serializer_class = SignatureSerializer
    pagination_class = None

    def get_queryset(self):
        return Signature.objects.filter(user=self.request.user, deleted_at__isnull=True)

    def create(self, request, *args, **kwargs):
        try:
            return super().create(request, *args, **kwargs)
        except SignatureConflict as e:
            return conflict_response(e)

    def perform_destroy(self, instance):
        # Soft delete: sent documents still reference the signature (PROTECT) and its image.
        # Filtered update: a delete racing a replacement must not rewrite the audit timestamp.
        Signature.objects.filter(pk=instance.pk, deleted_at__isnull=True).update(deleted_at=timezone.now())
