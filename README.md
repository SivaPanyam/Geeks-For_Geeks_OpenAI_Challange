# ShopLedger

ShopLedger is a Node.js and Express point-of-sale application for product billing, stock tracking, customer credit (Khata), settlements, GST totals, invoices, and reporting.

## Quick start

Copy `.env.example` to `.env` and replace every placeholder with unique credentials. Set `DATABASE_URL` to match the PostgreSQL user, password, and database; use URL-safe passwords or URL-encode them. Compose reads `.env` automatically.

```bash
cp .env.example .env
docker compose up --build -d
docker compose exec app npm run seed
```

Open `http://localhost:3000`. The container runs migrations before starting. Seeding is an explicit, idempotent demo-data operation; it creates the initial administrator using `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`. The current browser interface has no login screen: authenticate through `POST /api/auth/login` before using protected APIs.

## Commands

| Command | Purpose |
| --- | --- |
| `npm ci` | Install exact locked dependencies. |
| `npm start` | Run the HTTP server. |
| `npm run migrate` | Apply PostgreSQL migrations using `DATABASE_URL`. |
| `npm run seed` | Insert anonymized demo data and an initial admin. |
| `npm test` | Run unit and HTTP integration tests. |

## Documentation

- [Feature map](docs/feature-map.md)
- [Development guide](docs/development.md)
- [Operations guide](docs/operations.md)
- [CI and deployment](docs/ci-cd.md)
- [Architecture diagram](docs/architecture.svg)
- [Contributing](CONTRIBUTING.md)
- [Security policy](SECURITY.md)

## Important limits

The app uses PostgreSQL and server-side sessions with cashier, manager, and admin roles. `GET /health` is liveness; `GET /ready` checks the database. Before handling real records, provide HTTPS, managed secrets, offsite backups, access controls, and a reviewed deployment. The current UI lacks a login screen, login rate limiting is not implemented, and the CSP permits inline scripts for existing handlers.

## Deploy on Supabase + Vercel

In Supabase's Connect dialog, copy the transaction pooler connection string (port `6543`) for `DATABASE_URL` and the session pooler string (port `5432`) for `DIRECT_URL`. URL-encode special characters in the password. Run the following locally with the actual session-pooler URL in your environment; never commit credentials:

```bash
export DIRECT_URL='postgresql://USER:PASSWORD@POOLER_HOST:5432/postgres'
export SEED_ADMIN_EMAIL='admin@example.com'
export SEED_ADMIN_PASSWORD='replace-with-a-strong-unique-password'
export NODE_ENV=production
npm ci
npm run migrate
npm run seed
```

The seed command inserts anonymized demo records and creates an admin only on its first run. Configure the following in Vercel Project Settings → Environment Variables, then import the repository and deploy:

- `DATABASE_URL`: Supabase transaction-pooler URL, port `6543`.
- `DIRECT_URL`: Supabase session-pooler URL, port `5432` (used by migration and seed scripts).
- `ADMIN_KEY`: a strong random secret for the admin export header.
- `NODE_ENV`: `production`.
- `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`: initial administrator credentials, used only when running the seed script.

Supabase TLS connections verify certificates. If the local system or deployment environment does not trust the database CA, configure Node's trusted CA certificates rather than disabling verification. Check `/health` and `/ready` after deployment. A warm Vercel instance shares one database pool, limited to one connection; each instance still consumes its own connection.
