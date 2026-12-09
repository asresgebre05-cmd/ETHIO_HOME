# Database schema

The Django models are authoritative; migrations are in `backend/marketplace/migrations/`.

- **User** extends Django AbstractUser: role, phone, preferred language and owner-verification flag.
- **Location** stores region, city and neighborhood, uniquely constrained by all three values.
- **Property** belongs to an owner and location; includes type, rent/sale, ETB price, dimensions, coordinates and moderation status.
- **PropertyImage** belongs to a property; ordered, validated image file.
- **Favorite** joins user/property with a unique pair constraint.
- **ViewingRequest** joins requester/property with requested date, message and workflow status.
- **OwnerVerification** stores private identity-document uploads, review status/reviewer and timestamps.
- **FraudReport** joins reporter/property with reason, details and moderation status.
- **Notification** is recipient-scoped and has read status.
- **PaymentTransaction** records a provider reference, ETB amount and transaction state; no live provider is connected.
- **ModerationAction** records moderator, property decision and note.
- **AuditLog** records actor, HTTP action, target path and client IP.
- **SyncRecord** stores a per-user UUID-keyed draft payload and synchronization/conflict status.

Foreign-key deletion behavior is defined in `backend/marketplace/models.py`. Verification documents use private storage, separate from public property images.
