from django.db import IntegrityError, transaction
from django.http import FileResponse
import json
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import decorators, filters, mixins, permissions, response, status, viewsets
from rest_framework.exceptions import PermissionDenied
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView

from .models import (
    Favorite, FraudReport, Location, Notification, ModerationAction, OwnerVerification,
    Property, PropertyImage, SyncRecord, User, ViewingRequest,
)
from .integrations import ProviderNotConfigured, UnconfiguredPaymentProvider
from .audit import AuditLoggingMixin
from .filters import PropertyFilter
from .permissions import IsModerator
from .serializers import (
    FavoriteSerializer, FraudReportSerializer, NotificationSerializer,
    LocationSerializer, OwnerVerificationSerializer, PropertyImageSerializer, PropertySerializer, RegistrationSerializer,
    ViewingRequestSerializer,
)


class AuthThrottle(AnonRateThrottle):
    scope = "auth"


class RegistrationView(AuditLoggingMixin, APIView):
    permission_classes = [permissions.AllowAny]
    throttle_classes = [AuthThrottle]

    def post(self, request):
        serializer = RegistrationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return response.Response(RegistrationSerializer(user).data, status=status.HTTP_201_CREATED)


class PropertyViewSet(AuditLoggingMixin, viewsets.ModelViewSet):
    serializer_class = PropertySerializer
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    search_fields = ["title", "description", "location__city", "location__region", "location__neighborhood"]
    ordering_fields = ["price_etb", "created_at", "bedrooms"]
    ordering = ["-created_at"]
    filterset_class = PropertyFilter
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def get_queryset(self):
        queryset = Property.objects.select_related("owner", "location").prefetch_related("images")
        user = self.request.user
        if self.action in {"update", "partial_update", "destroy", "upload_image", "moderate", "submit"}:
            if user.is_authenticated and (user.is_staff or user.role in {"moderator", "admin"}):
                return queryset
            return queryset.filter(owner=user) if user.is_authenticated else queryset.none()
        if user.is_authenticated and (user.is_staff or user.role in {"moderator", "admin"}):
            return queryset
        if user.is_authenticated and self.action == "list" and self.request.query_params.get("mine") == "true":
            return queryset.filter(owner=user)
        if user.is_authenticated and self.action == "retrieve":
            return queryset.filter(status=Property.Status.PUBLISHED) | queryset.filter(owner=user)
        return queryset.filter(status=Property.Status.PUBLISHED)

    def perform_create(self, serializer):
        if self.request.user.role not in {"owner", "agent", "admin"} and not self.request.user.is_staff:
            raise PermissionDenied("A property owner or agent account is required to create a listing.")
        serializer.save()

    def perform_update(self, serializer):
        if self.get_object().owner_id == self.request.user.id:
            serializer.save(status=Property.Status.PENDING)
        else:
            serializer.save()

    @decorators.action(detail=True, methods=["post"], permission_classes=[permissions.IsAuthenticated], url_path="images")
    def upload_image(self, request, pk=None):
        property_obj = get_object_or_404(self.get_queryset(), pk=pk)
        if property_obj.owner_id != request.user.id and not (
            request.user.is_staff or request.user.role in {"moderator", "admin"}
        ):
            raise PermissionDenied("Only the listing owner can upload images.")
        serializer = PropertyImageSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        image = serializer.save(property=property_obj)
        return response.Response(PropertyImageSerializer(image, context={"request": request}).data, status=201)

    @decorators.action(detail=True, methods=["post"], permission_classes=[permissions.IsAuthenticated], url_path="submit")
    def submit(self, request, pk=None):
        property_obj = get_object_or_404(self.get_queryset(), pk=pk)
        if property_obj.owner_id != request.user.id:
            raise PermissionDenied("Only the listing owner can submit this property.")
        property_obj.status = Property.Status.PENDING
        property_obj.save(update_fields=["status", "updated_at"])
        return response.Response(self.get_serializer(property_obj).data)

    @decorators.action(detail=True, methods=["post"], permission_classes=[IsModerator], url_path="moderate")
    def moderate(self, request, pk=None):
        property_obj = get_object_or_404(Property.objects.all(), pk=pk)
        action = request.data.get("action")
        status_by_action = {
            "approve": Property.Status.PUBLISHED,
            "reject": Property.Status.REJECTED,
            "archive": Property.Status.ARCHIVED,
        }
        if action not in status_by_action:
            return response.Response({"detail": "Action must be approve, reject, or archive."}, status=400)
        with transaction.atomic():
            property_obj.status = status_by_action[action]
            property_obj.save(update_fields=["status", "updated_at"])
            ModerationAction.objects.create(
                property=property_obj, moderator=request.user, action=action, note=request.data.get("note", "")[:1000]
            )
            from .models import Notification

            Notification.objects.create(
                recipient=property_obj.owner,
                title="Listing moderation update",
                message=f"Your listing '{property_obj.title}' was {action}d.",
            )
        return response.Response(self.get_serializer(property_obj).data)


class FavoriteViewSet(AuditLoggingMixin, mixins.ListModelMixin, mixins.CreateModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet):
    serializer_class = FavoriteSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return Favorite.objects.filter(user=self.request.user).select_related("property")

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if serializer.validated_data["property"].status != Property.Status.PUBLISHED:
            return response.Response({"detail": "Only published properties can be favorited."}, status=400)
        favorite, _ = Favorite.objects.get_or_create(user=request.user, property=serializer.validated_data["property"])
        return response.Response(self.get_serializer(favorite).data, status=201)


class ViewingRequestViewSet(AuditLoggingMixin, viewsets.ModelViewSet):
    serializer_class = ViewingRequestSerializer
    permission_classes = [permissions.IsAuthenticated]
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_queryset(self):
        return ViewingRequest.objects.filter(requester=self.request.user) | ViewingRequest.objects.filter(
            property__owner=self.request.user
        )

    def perform_update(self, serializer):
        viewing = self.get_object()
        if viewing.property.owner_id != self.request.user.id and not (
            self.request.user.is_staff or self.request.user.role in {"moderator", "admin"}
        ):
            raise PermissionDenied("Only the property owner can update a viewing request.")
        serializer.save()

    def perform_destroy(self, instance):
        if instance.requester_id != self.request.user.id:
            raise PermissionDenied("Only the requester can cancel this viewing request.")
        instance.status = ViewingRequest.Status.CANCELLED
        instance.save(update_fields=["status"])


class FraudReportViewSet(AuditLoggingMixin, mixins.ListModelMixin, mixins.CreateModelMixin, viewsets.GenericViewSet):
    serializer_class = FraudReportSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        if self.request.user.is_staff or self.request.user.role in {"moderator", "admin"}:
            return FraudReport.objects.select_related("property", "reporter")
        return FraudReport.objects.filter(reporter=self.request.user)

    @decorators.action(detail=True, methods=["post"], permission_classes=[IsModerator], url_path="review")
    def review(self, request, pk=None):
        report = self.get_object()
        decision = request.data.get("status")
        if decision not in {
            FraudReport.Status.REVIEWING,
            FraudReport.Status.RESOLVED,
            FraudReport.Status.DISMISSED,
        }:
            return response.Response({"detail": "Status must be reviewing, resolved, or dismissed."}, status=400)
        report.status = decision
        report.save(update_fields=["status"])
        Notification.objects.create(
            recipient=report.reporter,
            title="Report review update",
            message=f"Your report for '{report.property.title}' is now {decision}.",
        )
        return response.Response(self.get_serializer(report).data)


class NotificationViewSet(AuditLoggingMixin, mixins.ListModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    serializer_class = NotificationSerializer
    permission_classes = [permissions.IsAuthenticated]
    http_method_names = ["get", "patch", "head", "options"]

    def get_queryset(self):
        return Notification.objects.filter(recipient=self.request.user)


class LocationViewSet(AuditLoggingMixin, mixins.ListModelMixin, mixins.CreateModelMixin, viewsets.GenericViewSet):
    serializer_class = LocationSerializer

    def get_queryset(self):
        return Location.objects.all()

    def get_permissions(self):
        return [permissions.IsAuthenticated()] if self.action == "create" else [permissions.AllowAny()]


class OwnerVerificationViewSet(AuditLoggingMixin, mixins.ListModelMixin, mixins.CreateModelMixin, viewsets.GenericViewSet):
    serializer_class = OwnerVerificationSerializer
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    def get_queryset(self):
        queryset = OwnerVerification.objects.select_related("user", "reviewed_by")
        if self.request.user.is_staff or self.request.user.role in {"moderator", "admin"}:
            return queryset
        return queryset.filter(user=self.request.user)

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

    @decorators.action(detail=True, methods=["get"], permission_classes=[IsModerator], url_path="document")
    def document(self, request, pk=None):
        verification = get_object_or_404(OwnerVerification.objects.all(), pk=pk)
        return FileResponse(
            verification.document.open("rb"),
            as_attachment=True,
            filename=verification.document.name.rsplit("/", 1)[-1],
            content_type="application/octet-stream",
        )

    @decorators.action(detail=True, methods=["post"], permission_classes=[IsModerator], url_path="review")
    def review(self, request, pk=None):
        verification = get_object_or_404(OwnerVerification.objects.all(), pk=pk)
        decision = request.data.get("status")
        if decision not in {OwnerVerification.Status.APPROVED, OwnerVerification.Status.REJECTED}:
            return response.Response({"detail": "Status must be approved or rejected."}, status=400)
        with transaction.atomic():
            verification.status = decision
            verification.note = str(request.data.get("note", ""))[:500]
            verification.reviewed_by = request.user
            verification.reviewed_at = timezone.now()
            verification.save(update_fields=["status", "note", "reviewed_by", "reviewed_at"])
            verification.user.is_owner_verified = decision == OwnerVerification.Status.APPROVED
            verification.user.save(update_fields=["is_owner_verified"])
            Notification.objects.create(
                recipient=verification.user,
                title="Owner verification update",
                message=f"Your verification request was {decision}.",
            )
        return response.Response(self.get_serializer(verification).data)


class PaymentCheckoutView(AuditLoggingMixin, APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        provider = UnconfiguredPaymentProvider()
        try:
            provider.create_checkout(
                reference="",
                amount_etb=str(request.data.get("amount_etb", "")),
                return_url=str(request.data.get("return_url", "")),
            )
        except ProviderNotConfigured as error:
            return response.Response({"detail": str(error)}, status=503)
        return response.Response({"detail": "Payment checkout initialized."})


class SyncView(AuditLoggingMixin, APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        client_id = request.data.get("client_id")
        entity_type = request.data.get("entity_type")
        payload = request.data.get("payload")
        if not client_id or entity_type != "property_draft" or not isinstance(payload, dict):
            return response.Response({"detail": "Provide client_id, entity_type=property_draft, and an object payload."}, status=400)
        if len(json.dumps(payload, ensure_ascii=False)) > 65536:
            return response.Response({"detail": "Draft payload must be 64 KB or smaller."}, status=400)
        try:
            import uuid

            parsed_client_id = uuid.UUID(str(client_id))
            with transaction.atomic():
                record, created = SyncRecord.objects.get_or_create(
                    user=request.user,
                    client_id=parsed_client_id,
                    defaults={
                        "entity_type": entity_type,
                        "payload": payload,
                        "status": SyncRecord.Status.APPLIED,
                    },
                )
                if not created and record.payload != payload:
                    record.status = SyncRecord.Status.CONFLICT
                    record.save(update_fields=["status"])
        except (IntegrityError, ValueError):
            return response.Response({"detail": "Invalid or duplicate synchronization identifier."}, status=400)
        return response.Response(
            {"id": record.id, "status": record.status, "duplicate": not created},
            status=201 if created else 200,
        )


class ProfileView(AuditLoggingMixin, APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return response.Response({
            "id": request.user.id, "username": request.user.username, "email": request.user.email,
            "first_name": request.user.first_name, "last_name": request.user.last_name,
            "phone_number": request.user.phone_number, "role": request.user.role,
            "preferred_language": request.user.preferred_language,
            "is_owner_verified": request.user.is_owner_verified,
        })

    def patch(self, request):
        allowed = {"first_name", "last_name", "phone_number", "preferred_language"}
        for field in allowed.intersection(request.data.keys()):
            value = request.data[field]
            if field == "preferred_language" and value not in {"en", "am"}:
                return response.Response({"preferred_language": ["Choose en or am."]}, status=400)
            setattr(request.user, field, value)
        request.user.save(update_fields=list(allowed.intersection(request.data.keys())))
        return self.get(request)
