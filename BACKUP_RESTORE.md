# Backup and restore

The named volumes `postgres_data`, `media_data`, `private_data` and `static_data` must be protected. Property photos and identity documents are not replaceable from database backups alone.

## PostgreSQL

Linux/macOS:

```sh
docker compose exec -T db pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB" > ethio-home.sql
cat ethio-home.sql | docker compose exec -T db psql -U "$POSTGRES_USER" "$POSTGRES_DB"
```

Windows PowerShell:

```powershell
docker compose exec -T db pg_dump -U $env:POSTGRES_USER $env:POSTGRES_DB | Set-Content -Encoding utf8 ethio-home.sql
Get-Content ethio-home.sql | docker compose exec -T db psql -U $env:POSTGRES_USER $env:POSTGRES_DB
```

Use tested encrypted volume/object-storage snapshots for `media_data` and `private_data`; keep private verification documents access-restricted. Restore into an isolated environment first and verify users, listing images, and private documents before production cutover.
