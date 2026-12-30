from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ('documents', '0006_document_invoice_reference_origin'),
    ]

    operations = [
        migrations.RenameField(model_name='document', old_name='invoice_reference', new_name='purchase'),
        migrations.RenameField(model_name='document', old_name='origin', new_name='supplier'),
    ]
