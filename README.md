# ETHIO HOME

ETHIO HOME is an Ethiopian housing marketplace with a Django REST API, a responsive React PWA, and a Flutter Android client.

## What is implemented

- Django user roles, Argon2-first password hashing, JWT login, profile and language preference.
- Property listings, moderation status, image uploads with content checks, Ethiopian location records and OpenStreetMap maps.
- Search and filters, favorites, viewing requests, fraud reports, in-app notifications and moderator actions.
- Private owner-verification document storage, reviewer API, audit records, idempotent offline-draft synchronization.
- Payment/email/SMS/push provider boundaries. They do not connect to a real provider until an adapter and credentials are configured.
- English/Amharic responsive website with PWA shell caching, plus Flutter client source with secure token storage.
- PostgreSQL Docker Compose deployment configuration; SQLite is used by local automated tests.

## Run locally

Backend, from the project root (PowerShell):

```powershell
python -m pip install -r backend\requirements.txt
Set-Location backend
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver
```

In another terminal:

```powershell
Set-Location website
npm ci
$env:VITE_API_URL = "http://localhost:8000/api"
npm run dev
```

Open `http://localhost:5173`. API schema and Swagger UI are at `/api/schema/` and `/api/docs/`.

For PostgreSQL/Nginx deployment, copy `.env.example` to `.env`, replace every placeholder, then run `docker compose up --build`. Use long random secrets and put the Nginx endpoint behind TLS.

## Android

Install Flutter 3.24+ and Android SDK, then from `android/` run `flutter pub get` and `flutter run --dart-define=API_URL=https://your-host/api`. The Android SDK was unavailable when this project was assembled; no APK/AAB is included.

## Verification

See [TESTING.md](./TESTING.md), [KNOWN_LIMITATIONS.md](./KNOWN_LIMITATIONS.md), and [PROJECT_PROGRESS.md](./PROJECT_PROGRESS.md) for results and constraints.
