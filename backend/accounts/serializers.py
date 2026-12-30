from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from .models import User
from .profile import ProfileValueError, normalize_dni, normalize_job_title


class UserSerializer(serializers.ModelSerializer):
    id = serializers.CharField(read_only=True)
    name = serializers.CharField(read_only=True)

    class Meta:
        model = User
        fields = ("id", "name", "email")


class ProfileFieldsMixin:
    """Validation of the two values printed on the stamp, for any serializer that writes them."""

    def validate_dni(self, value):
        try:
            return normalize_dni(value)
        except ProfileValueError as e:
            raise serializers.ValidationError(str(e))

    def validate_jobTitle(self, value):
        try:
            return normalize_job_title(value)
        except ProfileValueError as e:
            raise serializers.ValidationError(str(e))


class ProfileSerializer(ProfileFieldsMixin, UserSerializer):
    """The caller's own account. Only `dni` and `jobTitle` can be written; other keys are ignored."""

    isSuperuser = serializers.BooleanField(source="is_superuser", read_only=True)
    dni = serializers.CharField(required=False, allow_blank=True)
    jobTitle = serializers.CharField(source="job_title", required=False, allow_blank=True, trim_whitespace=False)

    class Meta(UserSerializer.Meta):
        fields = UserSerializer.Meta.fields + ("dni", "jobTitle", "isSuperuser")
        read_only_fields = ("email",)

    def update(self, instance, validated_data):
        for field, value in validated_data.items():
            setattr(instance, field, value)
        instance.save(update_fields=list(validated_data))
        return instance


EMAIL_TAKEN = "Ya existe una cuenta con ese correo electrónico."


def check_password_strength(password, user):
    try:
        validate_password(password, user=user)
    except DjangoValidationError as e:
        raise serializers.ValidationError({"password": e.messages})


class AdminUserSerializer(ProfileFieldsMixin, serializers.ModelSerializer):
    """An account as a superuser manages it. Privilege fields are never writable."""

    id = serializers.CharField(read_only=True)
    email = serializers.EmailField(max_length=254)
    firstName = serializers.CharField(source="first_name", max_length=150)
    lastName = serializers.CharField(source="last_name", max_length=150, allow_blank=True)
    dni = serializers.CharField(required=False, allow_blank=True)
    jobTitle = serializers.CharField(source="job_title", required=False, allow_blank=True, trim_whitespace=False)
    isActive = serializers.BooleanField(source="is_active", required=False)
    isSuperuser = serializers.BooleanField(source="is_superuser", read_only=True)
    dateJoined = serializers.DateTimeField(source="date_joined", read_only=True)
    lastLogin = serializers.DateTimeField(source="last_login", read_only=True)

    class Meta:
        model = User
        fields = (
            "id", "email", "firstName", "lastName", "dni", "jobTitle",
            "isActive", "isSuperuser", "dateJoined", "lastLogin",
        )

    def validate_email(self, value):
        # Addresses are stored lowercase, so compare without case.
        value = value.strip().lower()
        others = User.objects.filter(email__iexact=value)
        if self.instance:
            others = others.exclude(pk=self.instance.pk)
        if others.exists():
            raise serializers.ValidationError(EMAIL_TAKEN)
        return value

    def validate_lastName(self, value):
        # Only accounts that already had a single-word name may keep a blank one.
        if not value and not (self.instance and not self.instance.last_name):
            raise serializers.ValidationError("Este campo no puede estar en blanco.")
        return value

    def validate_isActive(self, value):
        if not value and self.instance and self.instance.pk == self.context["request"].user.pk:
            raise serializers.ValidationError("No puede desactivar su propia cuenta.")
        return value

    def update(self, instance, validated_data):
        for field, value in validated_data.items():
            setattr(instance, field, value)
        try:
            with transaction.atomic():
                instance.save(update_fields=list(validated_data))
        except IntegrityError:
            # Another request took the address between validation and save.
            raise serializers.ValidationError({"email": [EMAIL_TAKEN]})
        return instance


class AdminUserCreateSerializer(AdminUserSerializer):
    password = serializers.CharField(write_only=True)

    class Meta(AdminUserSerializer.Meta):
        fields = AdminUserSerializer.Meta.fields + ("password",)

    def validate(self, attrs):
        candidate = User(**{k: v for k, v in attrs.items() if k in ("email", "first_name", "last_name")})
        check_password_strength(attrs["password"], candidate)
        return attrs

    def create(self, validated_data):
        try:
            with transaction.atomic():
                return User.objects.create_user(**validated_data)
        except IntegrityError:
            raise serializers.ValidationError({"email": [EMAIL_TAKEN]})


class SetPasswordSerializer(serializers.Serializer):
    """`context["account"]` is the user whose password is being replaced."""

    password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        check_password_strength(attrs["password"], self.context["account"])
        return attrs


class EmailTokenSerializer(TokenObtainPairSerializer):
    username_field = "email"

    def validate(self, attrs):
        attrs["email"] = str(attrs.get("email", "")).strip().lower()
        data = super().validate(attrs)
        data["user"] = {**UserSerializer(self.user).data, "isSuperuser": self.user.is_superuser}
        return data
