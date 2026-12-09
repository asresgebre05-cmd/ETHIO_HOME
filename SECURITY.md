# Security notes

- Passwords use Django's Argon2 hasher first; password validation requires 10 characters.
- JWT bearer access expires after 15 minutes; refresh expires after 7 days and rotates. Registration and login are throttled.
- Role checks and owner-scoped querysets are enforced on the API. Registration/profile updates cannot grant moderator/admin roles.
- Images are limited to 8 MB and verified as JPEG/PNG/WebP using Pillow. Verification documents are restricted to PDF/JPEG/PNG/WebP and stored outside public media.
- CORS is allow-listed from `DJANGO_CORS_ALLOWED_ORIGINS`; Django CSRF middleware is enabled. Compose requires secret environment variables.
- A DRF audit mixin stores successful authenticated state-changing API request metadata, not request bodies; Django Admin maintains its own change history.
- Do not enable public uploads or deploy with `.env.example` values. Place TLS in front of Nginx and use unique secrets.

Before production, add automated dependency scanning, object-storage malware scanning, database backups, rate-limit tuning, monitoring/alerting and a security review. No penetration test or provider security assessment has been performed.
