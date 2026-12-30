import uuid

import django.db.models.deletion
import django.utils.timezone
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("documents", "0008_email_delivery"),
        # Pins the order around the user table rename; reversing fails on SQLite otherwise.
        ("accounts", "0004_spanish_schema"),
    ]

    operations = [
        migrations.CreateModel(
            name="Delivery",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("from_address", models.CharField(blank=True, db_column="remitente", default="", max_length=254)),
                ("to_address", models.EmailField(db_column="destinatario", max_length=254)),
                ("status", models.CharField(
                    choices=[("pending", "Pending"), ("sent", "Sent"), ("failed", "Failed")], db_column="estado",
                    default="pending", max_length=10)),
                ("error", models.CharField(blank=True, default="", max_length=200)),
                ("created_at", models.DateTimeField(db_column="fecha", default=django.utils.timezone.now)),
                ("delivered_at", models.DateTimeField(blank=True, db_column="fecha_envio", null=True)),
                ("document", models.ForeignKey(
                    db_column="factura_id", on_delete=django.db.models.deletion.PROTECT, related_name="deliveries",
                    to="documents.document")),
                ("triggered_by", models.ForeignKey(
                    db_column="usuario_id", on_delete=django.db.models.deletion.PROTECT,
                    related_name="triggered_deliveries", to=settings.AUTH_USER_MODEL)),
            ],
            options={"db_table": "envio", "ordering": ["-created_at"], "verbose_name_plural": "deliveries"},
        ),
    ]
