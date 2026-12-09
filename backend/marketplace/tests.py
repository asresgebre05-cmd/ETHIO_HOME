from datetime import timedelta
import uuid

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone
from PIL import Image
from rest_framework.test import APIClient

from .models import Favorite, Location, Property, ViewingRequest
from .models import AuditLog

User = get_user_model()


class MarketplaceAPITests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.owner = User.objects.create_user(username="owner", password="secure-pass-12345", role="owner")
        self.renter = User.objects.create_user(username="renter", password="secure-pass-12345")
        self.location = Location.objects.create(region="Addis Ababa", city="Addis Ababa", neighborhood="Bole")
        self.property = Property.objects.create(
            owner=self.owner, location=self.location, title="Sunny home",
            description="A comfortable home", kind="apartment", listing_type="rent",
            status="published", price_etb="12000",
        )

    def test_registration_hashes_password_and_cannot_assign_moderator(self):
        response = self.client.post(reverse("register"), {
            "username": "new-user", "password": "valid-secure-pass-123",
            "role": "moderator", "email": "new@example.com",
        })
        self.assertEqual(response.status_code, 400)
        response = self.client.post(reverse("register"), {
            "username": "new-user", "password": "valid-secure-pass-123",
            "role": "renter", "email": "new@example.com",
        })
        self.assertEqual(response.status_code, 201)
        user = User.objects.get(username="new-user")
        self.assertNotEqual(user.password, "valid-secure-pass-123")
        self.assertTrue(user.check_password("valid-secure-pass-123"))

    def test_anonymous_cannot_see_unpublished_listing(self):
        self.property.status = "pending"
        self.property.save()
        response = self.client.get("/api/properties/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 0)

    def test_owner_listing_starts_pending_and_is_not_public(self):
        self.client.force_authenticate(self.owner)
        response = self.client.post("/api/properties/", {
            "location_id": self.location.id, "title": "New home", "description": "Good place",
            "kind": "house", "listing_type": "sale", "price_etb": "2500000",
        }, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data["status"], "pending")
        self.client.force_authenticate(None)
        results = self.client.get("/api/properties/").data["results"]
        self.assertFalse(any(item["title"] == "New home" for item in results))

    def test_favorite_is_idempotent_and_private(self):
        self.client.force_authenticate(self.renter)
        first = self.client.post("/api/favorites/", {"property": self.property.id}, format="json")
        second = self.client.post("/api/favorites/", {"property": self.property.id}, format="json")
        self.assertEqual(first.status_code, 201)
        self.assertEqual(second.status_code, 201)
        self.assertEqual(Favorite.objects.filter(user=self.renter).count(), 1)

    def test_viewing_request_notifies_owner_and_cannot_target_own_listing(self):
        self.client.force_authenticate(self.renter)
        response = self.client.post("/api/viewings/", {
            "property": self.property.id, "requested_at": (timezone.now() + timedelta(days=1)).isoformat(),
        }, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(self.owner.notifications.count(), 1)
        self.client.force_authenticate(self.owner)
        denied = self.client.post("/api/viewings/", {
            "property": self.property.id, "requested_at": (timezone.now() + timedelta(days=1)).isoformat(),
        }, format="json")
        self.assertEqual(denied.status_code, 400)

    def test_invalid_upload_is_rejected(self):
        self.client.force_authenticate(self.owner)
        image = SimpleUploadedFile("bad.png", b"not an image", content_type="image/png")
        response = self.client.post(f"/api/properties/{self.property.id}/images/", {"image": image})
        self.assertEqual(response.status_code, 400)

    def test_non_moderator_cannot_publish_or_moderate(self):
        pending = Property.objects.create(
            owner=self.owner, location=self.location, title="Awaiting review",
            description="Review", kind="house", listing_type="rent", price_etb="5000",
        )
        self.client.force_authenticate(self.renter)
        response = self.client.post(f"/api/properties/{pending.id}/moderate/", {"action": "approve"}, format="json")
        self.assertEqual(response.status_code, 403)

    def test_owner_can_update_viewing_status_but_requester_cannot(self):
        viewing = ViewingRequest.objects.create(
            property=self.property,
            requester=self.renter,
            requested_at=timezone.now() + timedelta(days=1),
        )
        self.client.force_authenticate(self.renter)
        denied = self.client.patch(f"/api/viewings/{viewing.id}/", {"status": "confirmed"}, format="json")
        self.assertEqual(denied.status_code, 403)
        self.client.force_authenticate(self.owner)
        accepted = self.client.patch(f"/api/viewings/{viewing.id}/", {"status": "confirmed"}, format="json")
        self.assertEqual(accepted.status_code, 200)
        viewing.refresh_from_db()
        self.assertEqual(viewing.status, ViewingRequest.Status.CONFIRMED)

    def test_offline_sync_is_idempotent_and_flags_conflicts(self):
        self.client.force_authenticate(self.renter)
        client_id = str(uuid.uuid4())
        payload = {"title": "Offline draft"}
        first = self.client.post("/api/sync/", {
            "client_id": client_id, "entity_type": "property_draft", "payload": payload,
        }, format="json")
        duplicate = self.client.post("/api/sync/", {
            "client_id": client_id, "entity_type": "property_draft", "payload": payload,
        }, format="json")
        conflict = self.client.post("/api/sync/", {
            "client_id": client_id, "entity_type": "property_draft", "payload": {"title": "Changed"},
        }, format="json")
        self.assertEqual(first.status_code, 201)
        self.assertEqual(duplicate.status_code, 200)
        self.assertEqual(conflict.data["status"], "conflict")

    def test_price_filter_and_payment_provider_boundary(self):
        response = self.client.get("/api/properties/?min_price=10000&max_price=13000")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 1)
        self.client.force_authenticate(self.renter)
        checkout = self.client.post("/api/payments/checkout/", {"amount_etb": "1000"}, format="json")
        self.assertEqual(checkout.status_code, 503)

    def test_profile_cannot_escalate_role(self):
        self.client.force_authenticate(self.renter)
        response = self.client.patch("/api/profile/", {"role": "admin"}, format="json")
        self.assertEqual(response.status_code, 200)
        self.renter.refresh_from_db()
        self.assertEqual(self.renter.role, User.Role.RENTER)

    def test_authenticated_state_changes_are_audited(self):
        self.client.force_authenticate(self.owner)
        response = self.client.patch("/api/profile/", {"first_name": "A"}, format="json")
        self.assertLess(response.status_code, 400)
        self.assertTrue(AuditLog.objects.filter(actor=self.owner, target="/api/profile/").exists())

    def test_owner_listing_edit_returns_to_moderation(self):
        self.client.force_authenticate(self.owner)
        response = self.client.patch(
            f"/api/properties/{self.property.id}/",
            {"title": "Updated home"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["status"], Property.Status.PENDING)
