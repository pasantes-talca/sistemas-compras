from django.db import migrations
from django.utils import timezone


def keep_newest_active(apps, schema_editor):
    """Soft-delete every active signature except the newest one of each user. Nothing is hard-deleted."""
    Signature = apps.get_model("signatures", "Signature")
    manager = Signature.objects.using(schema_editor.connection.alias)
    seen, extra = set(), []
    rows = manager.filter(deleted_at__isnull=True).order_by("user_id", "-created_at", "-pk")
    for pk, user_id in rows.values_list("pk", "user_id").iterator():
        if user_id in seen:
            extra.append(pk)
        seen.add(user_id)
    now = timezone.now()
    for start in range(0, len(extra), 500):
        manager.filter(pk__in=extra[start : start + 500]).update(deleted_at=now)


class Migration(migrations.Migration):
    dependencies = [("signatures", "0003_signature_source")]
    # The reverse keeps the rows soft-deleted: which ones were active is not recorded.
    operations = [migrations.RunPython(keep_newest_active, migrations.RunPython.noop)]
