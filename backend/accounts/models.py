import uuid

from django.contrib.auth.base_user import AbstractBaseUser, BaseUserManager
from django.contrib.auth.models import PermissionsMixin
from django.db import models

from .profile import DNI_MAX_DIGITS, JOB_TITLE_MAX


class UserManager(BaseUserManager):
    use_in_migrations = True

    def _create(self, email, password, **extra):
        if not email:
            raise ValueError("Email is required.")
        for field in self.model.REQUIRED_FIELDS:
            extra[field] = (extra.get(field) or "").strip()
            if not extra[field]:
                raise ValueError("First name and last name are required.")
        user = self.model(email=self.normalize_email(email).strip().lower(), **extra)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_user(self, email, password=None, **extra):
        extra.setdefault("is_staff", False)
        extra.setdefault("is_superuser", False)
        return self._create(email, password, **extra)

    def create_superuser(self, email, password=None, **extra):
        extra.setdefault("is_staff", True)
        extra.setdefault("is_superuser", True)
        return self._create(email, password, **extra)


class User(AbstractBaseUser, PermissionsMixin):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    email = models.EmailField(unique=True)
    first_name = models.CharField(max_length=150, db_column="nombre")
    # Blank only for accounts that had a single-word name; new users need both (see UserManager and admin).
    last_name = models.CharField(max_length=150, blank=True, db_column="apellido")
    # Overrides AbstractBaseUser only to name the column; it still holds Django's password hash.
    password = models.CharField("password", max_length=128, db_column="contrasena")
    # Both are printed on the stamp; see accounts.profile. A DNI (digits only) is required to sign.
    dni = models.CharField("DNI", max_length=DNI_MAX_DIGITS, blank=True, default="", db_column="dni")
    job_title = models.CharField("job title", max_length=JOB_TITLE_MAX, blank=True, default="", db_column="puesto")
    is_active = models.BooleanField(default=True, db_column="activo")
    is_staff = models.BooleanField(default=False)
    date_joined = models.DateTimeField(auto_now_add=True, db_column="fecha_alta")

    objects = UserManager()
    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["first_name", "last_name"]

    class Meta:
        db_table = "usuario"

    @property
    def name(self) -> str:
        """Full name, as printed on the stamp and in emails."""
        return f"{self.first_name} {self.last_name}".strip()

    def save(self, *args, **kwargs):
        self.email = self.email.strip().lower()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.name} <{self.email}>"
