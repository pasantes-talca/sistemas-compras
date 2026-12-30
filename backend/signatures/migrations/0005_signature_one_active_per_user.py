from django.db import migrations, models


class Migration(migrations.Migration):
    # Separate from the data step so PostgreSQL never mixes row updates and DDL in one transaction.
    dependencies = [("signatures", "0004_keep_one_active_signature")]

    operations = [
        migrations.AddConstraint(
            model_name="signature",
            constraint=models.UniqueConstraint(
                condition=models.Q(("deleted_at__isnull", True)),
                fields=("user",),
                name="signature_one_active_per_user",
                violation_error_message="Este usuario ya tiene una firma activa.",
            ),
        ),
    ]
