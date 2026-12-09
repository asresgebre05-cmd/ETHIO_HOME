from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import (
    AuditLog, Favorite, FraudReport, Location, ModerationAction, Notification,
    OwnerVerification, PaymentTransaction, Property, PropertyImage, SyncRecord,
    User, ViewingRequest,
)


@admin.register(User)
class MarketplaceUserAdmin(UserAdmin):
    fieldsets = UserAdmin.fieldsets + (("Marketplace", {"fields": ("role", "phone_number", "preferred_language", "is_owner_verified")}),)
    list_display = ["username", "email", "role", "is_owner_verified", "is_staff"]
    list_filter = ["role", "is_owner_verified", "is_staff"]


class PropertyImageInline(admin.TabularInline):
    model = PropertyImage
    extra = 0


@admin.register(Property)
class PropertyAdmin(admin.ModelAdmin):
    list_display = ["title", "owner", "kind", "listing_type", "price_etb", "status", "created_at"]
    list_filter = ["status", "kind", "listing_type", "location__region"]
    search_fields = ["title", "owner__username", "location__city"]
    inlines = [PropertyImageInline]


for model in [
    Location, Favorite, ViewingRequest, OwnerVerification, FraudReport, Notification,
    PaymentTransaction, ModerationAction, AuditLog, SyncRecord,
]:
    admin.site.register(model)
