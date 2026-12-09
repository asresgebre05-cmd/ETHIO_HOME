# Deployment

1. Provision PostgreSQL and a host with Docker Compose; use managed backups and private networking for the database.
2. Set `DJANGO_SECRET_KEY`, URL-safe strong PostgreSQL credentials, allowed hosts and exact public CORS origins in a protected `.env`.
3. Configure DNS and a TLS terminator; set forwarded-protocol handling correctly and allow only HTTPS publicly.
4. Build and start with `docker compose up --build -d`. The backend entrypoint applies migrations and collects static assets before Gunicorn starts.
5. Create the first Django administrator with `docker compose exec backend python manage.py createsuperuser`.
6. Configure a real email/SMS/push/payment provider adapter before advertising those integrations. Set backups, alerting and log retention.

The supplied Compose file and Nginx configuration are a baseline, not a certified production deployment. Review resource limits, secrets, TLS, headers, migration rollout and storage policy for the selected hosting provider.
