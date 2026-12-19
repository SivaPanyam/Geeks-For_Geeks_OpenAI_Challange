# ShopLedger

ShopLedger is a Node.js and Express point-of-sale application for product billing, stock tracking, customer credit (Khata), settlements, GST totals, invoices, and reporting.

## Quick start

```bash
cp .env.example .env
# Set a strong ADMIN_KEY in .env or your shell environment.
npm ci
npm start
```

Open `http://localhost:3000`. This project does not load `.env` automatically; set environment variables through your shell, service manager, or deployment platform.

```powershell
$env:ADMIN_KEY = 'replace-with-a-long-random-secret'
npm start
```

## Commands

| Command | Purpose |
| --- | --- |
| `npm ci` | Install exact locked dependencies. |
| `npm start` | Run the HTTP server. |
| `npm test` | Run unit and HTTP integration tests. |

## Documentation

- [Feature map](docs/feature-map.md)
- [Development guide](docs/development.md)
- [Operations guide](docs/operations.md)
- [Architecture diagram](docs/architecture.svg)
- [Contributing](CONTRIBUTING.md)
- [Security policy](SECURITY.md)

## Important limits

`data/db.json` is anonymized sample data. The current JSON-file store is suitable for local demos and single-process development only; use a transactional database, backups, authentication, TLS, and access controls before handling real business records in production. The server deliberately refuses to start with `NODE_ENV=production` until transactional storage and authentication are integrated.
