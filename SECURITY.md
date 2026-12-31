# Security Policy

## Reporting

Do not open public issues for suspected vulnerabilities or exposed records. Contact the repository owner privately with a short description, reproduction steps, impact, and any suggested mitigation.

## Supported configuration

Use a current supported Node.js LTS release, HTTPS at the deployment boundary, a strong `ADMIN_KEY`, and a restricted deployment environment. APIs require a PostgreSQL-backed session; cancellation and settlements require manager or admin, and export requires admin plus the `x-admin-key` request header. Session cookies are `HttpOnly`, `SameSite=Lax`, and `Secure` in production. `SESSION_SECRET` is not used.

Before public deployment, add login rate limiting, review CSRF controls, implement a login UI, and remove the inline-script CSP allowance after replacing existing inline handlers. Protect PostgreSQL and backups from public access.

## Data handling

Seed data is anonymized. Do not add real customer names, phones, GSTINs, financial records, or database backups to Git. Keep `.env` files local and rotate a secret immediately if it is exposed.
