# Generated for Plane onboarding implementation stories.

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("db", "0121_alter_estimate_type"),
    ]

    operations = [
        migrations.AddField(
            model_name="issue",
            name="last_activity_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
    ]
