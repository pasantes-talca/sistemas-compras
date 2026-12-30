from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ("documents", "0003_document_identity_method"),
    ]

    operations = [
        migrations.RemoveField(model_name="document", name="biometric_verified"),
        migrations.RemoveField(model_name="document", name="biometric_verified_at"),
    ]
