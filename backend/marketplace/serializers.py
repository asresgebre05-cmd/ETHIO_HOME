from PIL import Image, UnidentifiedImageError
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied

from .models import (
    Favorite,
    FraudReport,
    Location,
    Notification,
    OwnerVerification,
    Property,
    PropertyImage,
    User,
    ViewingRequest,
)


class RegistrationSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=10, trim_whitespace=False)

    class Meta:
        model = User
        fields = ["id", "username", "email", "password", "first_name", "last_name", "phone_number", "role", "preferred_language"]

    def validate_role(self, value):
        if value not in {User.Role.RENTER, User.Role.BUYER, User.Role.OWNER, User.Role.AGENT}:
            raise serializers.ValidationError("This role cannot be assigned during registration.")
        return value

    def create(self, validated_data):
        password = validated_data.pop("password")
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        return user


class LocationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Location
        fields = ["id", "region", "city", "neighborhood"]



class PropertyImageSerializer(serializers.ModelSerializer):
    class Meta:
        model = PropertyImage
        fields = ["id", "image", "alt_text", "position", "created_at"]
        read_only_fields = ["id", "created_at"]

    def validate_image(self, image):
        if image.size > 8 * 1024 * 1024:
            raise serializers.ValidationError("Image must be 8 MB or smaller.")
        try:
            image_file = Image.open(image)
            if image_file.format not in {"JPEG", "PNG", "WEBP"}:
                raise serializers.ValidationError("Use a JPEG, PNG, or WebP image.")
            image_file.verify()
            image.seek(0)
        except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
            raise serializers.ValidationError("The uploaded file is not a valid image.")
        return image


class PropertySerializer(serializers.ModelSerializer):
    owner_name = serializers.CharField(source="owner.get_full_name", read_only=True)
    owner_verified = serializers.BooleanField(source="owner.is_owner_verified", read_only=True)
    location = LocationSerializer(read_only=True)
    location_id = serializers.PrimaryKeyRelatedField(
        queryset=Location.objects.all(), source="location", write_only=True
    )
    images = PropertyImageSerializer(many=True, read_only=True)
    is_favorite = serializers.SerializerMethodField()

    class Meta:
        model = Property
        fields = [
            "id", "owner", "owner_name", "owner_verified", "location", "location_id",
            "title", "description", "kind", "listing_type", "status", "price_etb",
            "bedrooms", "bathrooms", "area_sqm", "address", "latitude", "longitude",
            "images", "is_favorite", "created_at", "updated_at",
        ]
        read_only_fields = ["id", "owner", "status", "created_at", "updated_at"]

    def get_is_favorite(self, obj):
        user = self.context["request"].user
        return bool(user.is_authenticated and Favorite.objects.filter(user=user, property=obj).exists())

    def create(self, validated_data):
        return Property.objects.create(owner=self.context["request"].user, **validated_data)


class FavoriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Favorite
        fields = ["id", "property", "created_at"]
        read_only_fields = ["id", "created_at"]


class ViewingRequestSerializer(serializers.ModelSerializer):
    class Meta:
        model = ViewingRequest
        fields = ["id", "property", "requester", "requested_at", "message", "status", "created_at"]
        read_only_fields = ["id", "requester", "created_at"]

    def validate_property(self, value):
        if value.status != Property.Status.PUBLISHED:
            raise serializers.ValidationError("Viewing requests are only available for published properties.")
        if value.owner_id == self.context["request"].user.id:
            raise serializers.ValidationError("You cannot request a viewing for your own property.")
        return value

    def validate_requested_at(self, value):
        from django.utils import timezone

        if value <= timezone.now():
            raise serializers.ValidationError("Choose a viewing time in the future.")
        return value

    def create(self, validated_data):
        return ViewingRequest.objects.create(requester=self.context["request"].user, **validated_data)

    def validate_status(self, value):
        viewing = self.instance
        user = self.context["request"].user
        if not viewing or (
            viewing.property.owner_id != user.id
            and not (user.is_staff or user.role in {"moderator", "admin"})
        ):
            raise PermissionDenied("Only the property owner can update the viewing status.")
        return value

    def validate(self, attrs):
        if self.instance and "property" in attrs:
            raise serializers.ValidationError({"property": "The property cannot be changed after a viewing request is created."})
        if self.instance and "requested_at" in attrs and self.instance.property.owner_id != self.context["request"].user.id:
            raise serializers.ValidationError({"requested_at": "Only the property owner can reschedule a viewing."})
        return attrs


class FraudReportSerializer(serializers.ModelSerializer):
    class Meta:
        model = FraudReport
        fields = ["id", "property", "reason", "details", "status", "created_at"]
        read_only_fields = ["id", "status", "created_at"]

    def validate_property(self, value):
        if value.status != Property.Status.PUBLISHED:
            raise serializers.ValidationError("Reports can only be filed for published properties.")
        return value

    def create(self, validated_data):
        return FraudReport.objects.create(reporter=self.context["request"].user, **validated_data)


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ["id", "title", "message", "is_read", "created_at"]
        read_only_fields = ["id", "title", "message", "created_at"]


class OwnerVerificationSerializer(serializers.ModelSerializer):
    document = serializers.FileField(write_only=True)
    username = serializers.CharField(source="user.username", read_only=True)

    class Meta:
        model = OwnerVerification
        fields = ["id", "username", "status", "document", "note", "created_at", "reviewed_at"]
        read_only_fields = ["id", "status", "note", "created_at", "reviewed_at"]

    def validate_document(self, document):
        if document.size > 8 * 1024 * 1024:
            raise serializers.ValidationError("Document must be 8 MB or smaller.")
        name = document.name.lower()
        header = document.read(8)
        document.seek(0)
        valid_pdf = name.endswith(".pdf") and header.startswith(b"%PDF-")
        try:
            img = Image.open(document)
            valid_image = name.endswith((".jpg", ".jpeg", ".png", ".webp")) and img.format in {"JPEG", "PNG", "WEBP"}
            img.verify()
        except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
            valid_image = False
        document.seek(0)
        if not (valid_pdf or valid_image):
            raise serializers.ValidationError("Upload a valid PDF, JPEG, PNG, or WebP document.")
        return document

    def validate(self, attrs):
        if self.instance is None and OwnerVerification.objects.filter(
            user=self.context["request"].user, status=OwnerVerification.Status.PENDING
        ).exists():
            raise serializers.ValidationError("You already have a verification request under review.")
        return attrs
