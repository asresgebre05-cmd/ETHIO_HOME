# Architecture

```text
Browser PWA / Flutter Android
       | HTTPS JSON + multipart / JWT
Nginx static site + /api and /admin reverse proxy
       |
Django + DRF + OpenAPI ------ private verification storage
       |
PostgreSQL (production) / SQLite (automated tests)
```

The browser uses React Router, a centralized EN/AM message dictionary, and a small fetch client. The Android app uses the same REST endpoints, `flutter_secure_storage` for bearer tokens, local preferences for language and offline drafts, and OpenStreetMap-compatible map tiles.

Moderation is server-authorized. New listings remain pending until an authorized reviewer acts. Provider interfaces in `marketplace/integrations.py` define email, SMS, push and payment boundaries; external delivery/checkout has not been configured.

Compose mounts PostgreSQL, public media, private verification uploads and collected Django static assets as separate volumes. Production needs TLS, database/network hardening, monitoring and secrets management.
