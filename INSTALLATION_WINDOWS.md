# Windows installation

## Prerequisites

- Python 3.12 or 3.13, Node.js 22+, and npm.
- PostgreSQL 16+ for a persistent database; local tests default to SQLite.
- Optional: Docker Desktop for the Compose deployment.
- Optional: Flutter SDK, Android Studio/SDK and Java 17 for Android builds.

## Development

From the project directory in PowerShell:

```powershell
python -m pip install -r backend\requirements.txt
Set-Location backend
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver
```

Use another PowerShell terminal:

```powershell
Set-Location website
npm ci
$env:VITE_API_URL = "http://localhost:8000/api"
npm run dev
```

Set `DATABASE_URL` to a PostgreSQL URL and `DJANGO_SECRET_KEY` in the environment for persistent local PostgreSQL use. Do not deploy the example secret.

## Compose

Copy `.env.example` to `.env`, provide URL-safe random passwords and a generated Django secret, install Docker Desktop, and run `docker compose up --build`.
