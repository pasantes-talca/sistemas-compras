from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("accounts", "0003_split_name")]

    operations = [
        migrations.RemoveField("user", "name"),
        migrations.AlterModelTable("user", "usuario"),
        migrations.AlterField("user", "first_name", models.CharField(db_column="nombre", max_length=150)),
        migrations.AlterField("user", "last_name",
                              models.CharField(blank=True, db_column="apellido", max_length=150)),
        migrations.AlterField("user", "password",
                              models.CharField(db_column="contrasena", max_length=128, verbose_name="password")),
        migrations.AlterField("user", "is_active", models.BooleanField(db_column="activo", default=True)),
        migrations.AlterField("user", "date_joined",
                              models.DateTimeField(auto_now_add=True, db_column="fecha_alta")),
    ]
