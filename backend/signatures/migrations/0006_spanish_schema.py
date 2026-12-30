import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models

import config.storage
import signatures.models


class Migration(migrations.Migration):
    dependencies = [
        ("signatures", "0005_signature_one_active_per_user"),
        # Pins the order around the user table rename; reversing fails on SQLite otherwise.
        ("accounts", "0004_spanish_schema"),
    ]

    operations = [
        migrations.AlterModelTable("signature", "firma"),
        migrations.AlterField("signature", "user", models.ForeignKey(
            db_column="usuario_id", on_delete=django.db.models.deletion.CASCADE, related_name="signatures",
            to=settings.AUTH_USER_MODEL)),
        migrations.AlterField("signature", "name", models.CharField(db_column="nombre", max_length=100)),
        migrations.AlterField("signature", "image", models.FileField(
            db_column="imagen", storage=config.storage.PrivateStorage(),
            upload_to=signatures.models.signature_upload_to)),
        migrations.AlterField("signature", "source", models.CharField(
            choices=[("drawn", "Drawn"), ("photo", "Photo")], db_column="origen", db_default="drawn",
            default="drawn", max_length=10)),
        migrations.AlterField("signature", "created_at",
                              models.DateTimeField(auto_now_add=True, db_column="fecha_alta")),
        migrations.AlterField("signature", "deleted_at",
                              models.DateTimeField(blank=True, db_column="fecha_baja", null=True)),
    ]
