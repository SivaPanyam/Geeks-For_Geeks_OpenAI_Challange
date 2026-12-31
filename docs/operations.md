# Operations Guide

## Start

Copy `.env.example` to `.env`, replace the placeholder credentials, and run `docker compose up --build -d`. Then run `docker compose exec app npm run seed` once for the initial admin and anonymized demo data. The app applies migrations on startup; a named volume persists PostgreSQL data. Compose binds the app to localhost: put an HTTPS reverse proxy in front of it for remote access. Production startup requires `DATABASE_URL` and `ADMIN_KEY`; sessions use random tokens and do not use `SESSION_SECRET`.

## Backup and recovery

Use `scripts/backup-db.sh /secure/path/backup.dump` where `pg_dump` and `DATABASE_URL` are available. With Compose, `docker compose exec -T db pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc > backup.dump` creates a custom-format backup when the variables are set in your shell. Store encrypted copies offsite and test restores with `pg_restore` into an isolated database. Stop application writes before restoring.

## Monitoring

Monitor `/health`, `/ready`, HTTP 4xx/5xx rates, PostgreSQL availability, storage, backup success, and restore tests. `/ready` returns 503 if the database query fails.

## Production readiness gap

Before real financial use, review login rate limiting, CSRF protections, secure session handling, financial calculations, monitoring, and disaster recovery. The browser UI does not yet provide login, and the CSP allows inline scripts for existing handlers. Store secrets in a deployment secret manager.
