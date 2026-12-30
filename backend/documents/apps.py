from django.apps import AppConfig
from reportlab import rl_config


class DocumentsConfig(AppConfig):
    name = "documents"

    def ready(self):
        # ASCII85 makes every generated PDF stream 25% larger and email does not need it.
        rl_config.useA85 = 0
