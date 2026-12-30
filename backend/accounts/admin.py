from django import forms
from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from django.contrib.auth.forms import UserChangeForm

from .models import User
from .profile import ProfileValueError, format_dni, normalize_dni, normalize_job_title


class ProfileChangeForm(UserChangeForm):
    # Declared here so dotted input is not rejected by the model's digits-only length.
    dni = forms.CharField(label="DNI", required=False)
    job_title = forms.CharField(label="Job title", required=False, strip=False)

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.initial["dni"] = format_dni(self.instance.dni)

    def clean_dni(self):
        try:
            return normalize_dni(self.cleaned_data["dni"])
        except ProfileValueError as e:
            raise forms.ValidationError(str(e))

    def clean_job_title(self):
        try:
            return normalize_job_title(self.cleaned_data["job_title"])
        except ProfileValueError as e:
            raise forms.ValidationError(str(e))


@admin.register(User)
class UserAdminConfig(UserAdmin):
    form = ProfileChangeForm
    ordering = ("email",)
    list_display = ("email", "first_name", "last_name", "is_active", "is_staff")
    search_fields = ("email", "first_name", "last_name")
    fieldsets = (
        (None, {"fields": ("email", "password")}),
        ("Profile", {"fields": ("first_name", "last_name", "dni", "job_title")}),
        ("Permissions", {"fields": ("is_active", "is_staff", "is_superuser", "groups", "user_permissions")}),
        ("Dates", {"fields": ("last_login", "date_joined")}),
    )
    readonly_fields = ("date_joined",)
    add_fieldsets = (
        (None, {"classes": ("wide",), "fields": ("email", "first_name", "last_name", "password1", "password2", "is_staff")}),
    )

    def get_form(self, request, obj=None, **kwargs):
        form = super().get_form(request, obj, **kwargs)
        if obj is None:
            for field in User.REQUIRED_FIELDS:
                form.base_fields[field].required = True
        return form
