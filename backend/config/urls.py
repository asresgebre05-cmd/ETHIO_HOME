from django.contrib import admin
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from rest_framework.routers import DefaultRouter
from rest_framework.throttling import ScopedRateThrottle
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from marketplace.views import (
    FavoriteViewSet,
    FraudReportViewSet,
    NotificationViewSet,
    LocationViewSet,
    OwnerVerificationViewSet,
    PaymentCheckoutView,
    PropertyViewSet,
    ProfileView,
    RegistrationView,
    SyncView,
    ViewingRequestViewSet,
)

router = DefaultRouter()
router.register("properties", PropertyViewSet, basename="property")
router.register("favorites", FavoriteViewSet, basename="favorite")
router.register("viewings", ViewingRequestViewSet, basename="viewing")
router.register("reports", FraudReportViewSet, basename="fraud-report")
router.register("notifications", NotificationViewSet, basename="notification")
router.register("locations", LocationViewSet, basename="location")
router.register("verifications", OwnerVerificationViewSet, basename="verification")


class ThrottledTokenObtainPairView(TokenObtainPairView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/auth/register/", RegistrationView.as_view(), name="register"),
    path("api/auth/token/", ThrottledTokenObtainPairView.as_view(), name="token_obtain_pair"),
    path("api/auth/token/refresh/", TokenRefreshView.as_view(), name="token_refresh"),
    path("api/profile/", ProfileView.as_view(), name="profile"),
    path("api/sync/", SyncView.as_view(), name="sync"),
    path("api/payments/checkout/", PaymentCheckoutView.as_view(), name="payment-checkout"),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger-ui"),
    path("api/", include(router.urls)),
]
