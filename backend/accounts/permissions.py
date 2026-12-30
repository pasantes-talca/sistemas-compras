from rest_framework.permissions import BasePermission


class IsSuperUser(BasePermission):
    """Superusers only. DRF's IsAdminUser is not enough: it only checks is_staff."""

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.is_superuser)
