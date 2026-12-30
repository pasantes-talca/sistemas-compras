from django.urls import path
from rest_framework.routers import SimpleRouter

from .photo_views import PhotoPreviewView, PhotoSaveView
from .views import SignatureViewSet

router = SimpleRouter()
# Route avoids the word "signatures": ad-block filter lists (Brave Shields, AdBlock) block it.
router.register("sign-marks",SignatureViewSet, basename="signature")
urlpatterns = [
    path("sign-marks/from-photo/preview/", PhotoPreviewView.as_view()),
    path("sign-marks/from-photo/", PhotoSaveView.as_view()),
    *router.urls,
]
