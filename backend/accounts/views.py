from django.shortcuts import get_object_or_404
from rest_framework.generics import ListAPIView, ListCreateAPIView, UpdateAPIView
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenObtainPairView

from .models import User
from .permissions import IsSuperUser
from .serializers import (
    AdminUserCreateSerializer,
    AdminUserSerializer,
    EmailTokenSerializer,
    ProfileSerializer,
    SetPasswordSerializer,
    UserSerializer,
)


class LoginView(TokenObtainPairView):
    serializer_class = EmailTokenSerializer


class MeView(APIView):
    def get(self, request):
        return Response(ProfileSerializer(request.user).data)

    def patch(self, request):
        ser = ProfileSerializer(request.user, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        ser.save()
        return Response(ser.data)


class RecipientListView(ListAPIView):
    """Active users except the caller. `?role=recipient` is accepted and ignored."""

    serializer_class = UserSerializer
    pagination_class = None

    def get_queryset(self):
        return User.objects.filter(is_active=True).exclude(pk=self.request.user.pk).order_by("first_name", "last_name")


class AdminUserListView(ListCreateAPIView):
    """Every account, active or not. Accounts are never deleted: signed invoices must keep their author."""

    permission_classes = [IsSuperUser]
    pagination_class = None
    queryset = User.objects.order_by("first_name", "last_name", "email")

    def get_serializer_class(self):
        return AdminUserCreateSerializer if self.request.method == "POST" else AdminUserSerializer


class AdminUserDetailView(UpdateAPIView):
    permission_classes = [IsSuperUser]
    serializer_class = AdminUserSerializer
    queryset = User.objects.all()
    http_method_names = ["patch", "options"]


class AdminUserPasswordView(APIView):
    permission_classes = [IsSuperUser]

    def post(self, request, pk):
        user = get_object_or_404(User, pk=pk)
        ser = SetPasswordSerializer(data=request.data, context={"account": user})
        ser.is_valid(raise_exception=True)
        user.set_password(ser.validated_data["password"])
        user.save(update_fields=["password"])
        return Response(status=204)
