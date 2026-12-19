# Security Policy

## Reporting

Do not open public issues for suspected vulnerabilities or exposed records. Contact the repository owner privately with a short description, reproduction steps, impact, and any suggested mitigation.

## Supported configuration

Use a current supported Node.js LTS release, HTTPS at the deployment boundary, a strong `ADMIN_KEY`, and a restricted deployment environment. The admin export endpoint requires the `x-admin-key` request header and remains disabled when `ADMIN_KEY` is unset.

## Data handling

The committed database is anonymized sample data. Do not add real customer names, phones, GSTINs, financial records, or database backups to Git. Keep `.env` files local and rotate a secret immediately if it is exposed.
