from datetime import timedelta
from pathlib import Path

from decouple import Csv, config
from django.core.exceptions import ImproperlyConfigured

from .database import database_settings

BASE_DIR = Path(__file__).resolve().parent.parent

DEBUG = config("DEBUG", default=False, cast=bool)
SECRET_KEY = config("SECRET_KEY", default="insecure-dev-key-change-me" if DEBUG else "")
if not DEBUG and SECRET_KEY in ("", "insecure-dev-key-change-me"):
    raise ImproperlyConfigured("Set SECRET_KEY to a long random value when DEBUG is False.")
ALLOWED_HOSTS = config("ALLOWED_HOSTS", default="localhost,127.0.0.1", cast=Csv())

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "corsheaders",
    "rest_framework",
    "accounts",
    "signatures",
    "documents",
    "notifications",
    "webauthn_auth",
    "identity",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ]
        },
    }
]

DATABASES = {
    "default": database_settings(config, f"sqlite:///{BASE_DIR / 'db.sqlite3'}")
}

AUTH_USER_MODEL = "accounts.User"
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "es"
TIME_ZONE = "UTC"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# Private storage. MEDIA_URL is intentionally NOT routed in urls.py:
# files are only reachable through authenticated views.
MEDIA_URL = "private-media/"
MEDIA_ROOT = BASE_DIR / "private_media"

DOCUMENT_MAX_BYTES = config("DOCUMENT_MAX_BYTES", default=10 * 1024 * 1024, cast=int)
SIGNATURE_MAX_BYTES = config("SIGNATURE_MAX_BYTES", default=500 * 1024, cast=int)
SIGNATURE_PHOTO_MAX_BYTES = config("SIGNATURE_PHOTO_MAX_BYTES", default=10 * 1024 * 1024, cast=int)
SIGNATURE_PHOTO_MAX_PIXELS = config("SIGNATURE_PHOTO_MAX_PIXELS", default=50_000_000, cast=int)
SOFFICE_PATH = config("SOFFICE_PATH", default="")
SOFFICE_TIMEOUT_SECONDS = 60

CACHES = {
    "default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"},
    # PDFs converted from Word, so signing reuses the one made for the preview. Kept in memory
    # because they are invoices; a miss (restart, another process) only converts again.
    "conversions": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
        "LOCATION": "conversions",
        "TIMEOUT": 30 * 60,
        "OPTIONS": {"MAX_ENTRIES": 20},
    },
}
USE_X_FORWARDED_FOR = config("USE_X_FORWARDED_FOR", default=False, cast=bool)

# WebAuthn (biometric confirmation). RP ID must match the frontend host name.
WEBAUTHN_RP_ID = config("WEBAUTHN_RP_ID", default="localhost")
WEBAUTHN_RP_NAME = config("WEBAUTHN_RP_NAME", default="Invoice Desk")
WEBAUTHN_ORIGINS = config("WEBAUTHN_ORIGINS", default="http://localhost:5173,http://127.0.0.1:5173", cast=Csv())
WEBAUTHN_CHALLENGE_TTL_SECONDS = 300

# Password re-entry before signing: single-use token lifetime and brute-force throttle.
IDENTITY_CONFIRMATION_TTL_SECONDS = 300

DATA_UPLOAD_MAX_MEMORY_SIZE = 2 * 1024 * 1024
FILE_UPLOAD_MAX_MEMORY_SIZE = 12 * 1024 * 1024

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": ["rest_framework_simplejwt.authentication.JWTAuthentication"],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "EXCEPTION_HANDLER": "config.exceptions.api_exception_handler",
    "DEFAULT_THROTTLE_RATES": {"identity_confirm": config("IDENTITY_CONFIRM_RATE", default="5/min")},
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=30),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=1),
}

CORS_ALLOWED_ORIGINS = config(
    "CORS_ALLOWED_ORIGINS", default="http://localhost:5173,http://127.0.0.1:5173", cast=Csv()
)
CORS_EXPOSE_HEADERS = ["Content-Disposition"]

EMAIL_BACKEND = config("EMAIL_BACKEND", default="django.core.mail.backends.console.EmailBackend")
EMAIL_HOST = config("EMAIL_HOST", default="localhost")
EMAIL_PORT = config("EMAIL_PORT", default=25, cast=int)
EMAIL_HOST_USER = config("EMAIL_HOST_USER", default="")
EMAIL_HOST_PASSWORD = config("EMAIL_HOST_PASSWORD", default="")
EMAIL_USE_TLS = config("EMAIL_USE_TLS", default=False, cast=bool)
DEFAULT_FROM_EMAIL = config("DEFAULT_FROM_EMAIL", default="no-reply@example.com")
# Seconds per SMTP socket operation, not a total limit. Without it a stalled server blocks forever.
EMAIL_TIMEOUT = config("EMAIL_TIMEOUT", default=30, cast=int)
# Every signed invoice is emailed to this one mailbox. Empty/invalid -> sending fails fast with 503.
INVOICE_MAILBOX = config("INVOICE_MAILBOX", default="")
# Gmail rejects messages over 25 MB including base64 overhead (~33%), so cap the raw PDF lower.
INVOICE_ATTACHMENT_MAX_BYTES = config("INVOICE_ATTACHMENT_MAX_BYTES", default=20 * 1024 * 1024, cast=int)

if not DEBUG:
    SECURE_CONTENT_TYPE_NOSNIFF = True
    SESSION_COOKIE_SECURE = config("SECURE_COOKIES", default=True, cast=bool)
    CSRF_COOKIE_SECURE = SESSION_COOKIE_SECURE
    SECURE_SSL_REDIRECT = config("SECURE_SSL_REDIRECT", default=True, cast=bool)
    SECURE_HSTS_SECONDS = config("SECURE_HSTS_SECONDS", default=31536000, cast=int)
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SECURE_HSTS_PRELOAD = True
    X_FRAME_OPTIONS = "DENY"
