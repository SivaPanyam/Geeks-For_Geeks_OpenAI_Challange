# Development Guide

## Local configuration

Copy `.env.example` for reference, then provide variables through your shell. At minimum set `ADMIN_KEY` when testing protected export behavior. `PORT` defaults to `3000`.

## Verification

Run `npm ci` after changing dependencies and `npm test` for every change. The test suite uses Node's built-in test runner and covers order dates, settlements, inventory cancellation, malformed JSON, export protection, and invalid order input.

## Data rules

`lib/store.js` reads and writes `data/db.json`. Avoid manually editing it while the server is running. Tests must use in-memory objects unless a test specifically exercises storage in an isolated temporary location.

## Architecture rules

Routes validate HTTP requests and call library modules. Library modules own calculations and mutations. Do not put business rules in `public/js/app.js`; the browser is untrusted and the server must calculate totals from product data.
