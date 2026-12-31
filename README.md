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
- [Architecture diagram](docs/architecture.svg)
- [Contributing](CONTRIBUTING.md)
- [Security policy](SECURITY.md)

## Important limits

The app uses PostgreSQL and server-side sessions with cashier, manager, and admin roles. `GET /health` is liveness; `GET /ready` checks the database. Before handling real records, provide HTTPS, managed secrets, offsite backups, access controls, and a reviewed deployment. The current UI lacks a login screen, login rate limiting is not implemented, and the CSP permits inline scripts for existing handlers.
