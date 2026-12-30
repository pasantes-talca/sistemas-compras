from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("accounts", "0001_initial")]

    operations = [
        migrations.AddField("user", "first_name", models.CharField(default="", max_length=150), preserve_default=False),
        migrations.AddField("user", "last_name", models.CharField(blank=True, default="", max_length=150),
                            preserve_default=False),
        # A default lets the reverse of 0004 re-add the column on a table that already has rows.
        migrations.AlterField("user", "name", models.CharField(blank=True, default="", max_length=150)),
    ]
