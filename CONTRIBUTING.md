# Contributing

## Setup

Use Node.js 22 or newer. Run `npm ci`, then `npm test` before changing code. Do not run tests against real customer data; the committed `data/db.json` is anonymized demo data.

## Change process

1. Keep HTTP handling in `routes/` and business rules in `lib/`.
2. Add or update a `node:test` regression test for each behavior change.
3. Run `npm test` and `git diff --check`.
4. Use a short imperative commit, for example `Validate settlement amounts`.

Keep commits focused. Include the changed behavior, test evidence, data impact, and screenshots for UI changes in pull requests.

## Data and secrets

Never commit production exports, credentials, `.env`, or customer-identifying information. Configure `ADMIN_KEY` outside source control. Treat JSON storage changes as migrations: document the impact and keep a backup before running them.
