from django.db import migrations, models


def backfill_identity(apps, schema_editor):
    Document = apps.get_model("documents", "Document")
    Document.objects.filter(biometric_verified=True).update(
        identity_method="webauthn", identity_verified_at=models.F("biometric_verified_at")
    )


def restore_biometric(apps, schema_editor):
    Document = apps.get_model("documents", "Document")
    Document.objects.filter(identity_method="webauthn").update(
        biometric_verified=True, biometric_verified_at=models.F("identity_verified_at")
    )


class Migration(migrations.Migration):

    dependencies = [
        ("documents", "0002_document_biometric_verified_and_more"),
    ]

    operations = [
        migrations.AddField(
            model_name="document",
            name="identity_method",
            field=models.CharField(
                blank=True, choices=[("webauthn", "Webauthn"), ("password", "Password")], max_length=10, null=True
            ),
        ),
        migrations.AddField(
            model_name="document",
            name="identity_verified_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.RunPython(backfill_identity, restore_biometric),
    ]
