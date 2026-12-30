from django.core.files.storage import FileSystemStorage


class PrivateStorage(FileSystemStorage):
    """Stores under MEDIA_ROOT but never exposes a public URL."""

    def url(self, name):
        raise ValueError("Private files have no public URL. Serve them through an authenticated view.")


private_storage = PrivateStorage()
