from django.db import migrations


class Migration(migrations.Migration):
    # In-app notifications were removed. The app stays installed, with no models, only so this
    # drop runs on databases that already applied 0001.
    dependencies = [("notifications", "0001_initial")]

    operations = [migrations.DeleteModel(name="Notification")]
