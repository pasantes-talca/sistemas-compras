from django.db import migrations


def split_name(apps, schema_editor):
    """First word to first_name, the rest to last_name (blank for single-word names)."""
    users = apps.get_model("accounts", "User").objects.using(schema_editor.connection.alias)
    for user in users.all().iterator():
        first, _, last = " ".join(user.name.split()).partition(" ")
        users.filter(pk=user.pk).update(first_name=first, last_name=last)


def join_name(apps, schema_editor):
    users = apps.get_model("accounts", "User").objects.using(schema_editor.connection.alias)
    for user in users.all().iterator():
        users.filter(pk=user.pk).update(name=f"{user.first_name} {user.last_name}".strip()[:150])


class Migration(migrations.Migration):
    # Separate from the schema steps so PostgreSQL never mixes row updates and DDL in one transaction.
    dependencies = [("accounts", "0002_add_first_and_last_name")]

    operations = [migrations.RunPython(split_name, join_name)]
