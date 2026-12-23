import secrets

from django.db import migrations, models

import apps.users.models


def fill_tokens(apps, schema_editor):
    Subscriber = apps.get_model("users", "Subscriber")
    for sub in Subscriber.objects.filter(token=""):
        sub.token = secrets.token_hex(16)
        sub.save(update_fields=["token"])


class Migration(migrations.Migration):
    dependencies = [("users", "0003_user_admin_modules_user_role")]

    operations = [
        migrations.AddField(model_name="subscriber", name="token", field=models.CharField(default="", editable=False, max_length=32)),
        migrations.RunPython(fill_tokens, migrations.RunPython.noop),
        migrations.AlterField(
            model_name="subscriber",
            name="token",
            field=models.CharField(
                default=apps.users.models.new_token, editable=False, help_text="For one-click unsubscribe links.", max_length=32, unique=True
            ),
        ),
    ]
