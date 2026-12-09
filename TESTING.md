# Tests and verification

## Backend

```powershell
Set-Location backend
python manage.py check
python manage.py test marketplace
python manage.py makemigrations --check --dry-run
```

Tests cover password hashing/role assignment, property visibility and moderation, favorites, viewing request ownership/notifications, and image validation.

## Website

```powershell
Set-Location website
npm ci
npm test
npm run build
npm audit
```

The translation test verifies that English and Amharic catalogues have the same non-empty keys. Build and runtime integration checks require API connectivity.

## Android and containers

Use the commands in [ANDROID_BUILD.md](./ANDROID_BUILD.md) after installing Flutter and Android SDK. Use `docker compose config` and `docker compose up --build` after installing Docker and creating `.env`. Neither SDK nor container runtime was available in the original environment, so those checks must be run on a provisioned host.
