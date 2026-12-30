import dj_database_url

CONN_MAX_AGE = 60


def database_settings(config, default_url: str) -> dict:
    """Use DATABASE_URL if set, else the DB_* variables, else `default_url`."""
    url = config("DATABASE_URL", default="")
    host = config("DB_HOST", default="")
    if host and not url:
        return {
            "ENGINE": "django.db.backends.postgresql",
            "HOST": host,
            "PORT": int(config("DB_PORT", default="") or 5432),
            # No defaults: an incomplete configuration must not fall back to SQLite.
            "NAME": config("DB_NAME"),
            "USER": config("DB_USER"),
            "PASSWORD": config("DB_PASSWORD"),
            "CONN_MAX_AGE": CONN_MAX_AGE,
            "CONN_HEALTH_CHECKS": True,
        }
    return dj_database_url.parse(url or default_url, conn_max_age=CONN_MAX_AGE, conn_health_checks=True)
