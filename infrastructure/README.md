# Infrastructure

Copy `.env.example` to `.env`, replace both secrets with generated values, then use
`docker compose up --build`. Compose runs PostgreSQL, applies migrations, collects
static files, starts Gunicorn, and serves the React PWA through Nginx.

The supplied Nginx server is a deployment starting point. Put it behind a TLS
terminator before exposing it publicly. The compose stack has not been run here
because Docker is not installed in the inspected environment.
