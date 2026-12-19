# Repository Guidelines

## Project Structure & Module Organization

ShopLedger is a small Node/Express application. `server.js` configures Express and mounts the API. Keep HTTP handlers in `routes/` (`orders.js`, `customers.js`, `products.js`, `reports.js`) and business logic in `lib/` (pricing, inventory, dates, ledger, invoices, reports, and JSON storage). Browser assets live in `public/`: `index.html`, `js/app.js`, and `css/style.css`. Runtime data is stored in `data/db.json`; treat it as business data, not a fixture. Architecture documentation belongs in `docs/`.

## Build, Test, and Development Commands

- `npm install` installs the Express and body-parser dependencies.
- `npm start` runs `node server.js` and serves the app on port 3000 unless `PORT` is set.
- `npm test` currently exits with a “no test specified” message; do not describe it as a passing test suite.

There is no build step, bundler, linter, or formatter configured. Verify focused changes manually through the relevant API/UI path and, when practical, add automated tests before relying on `npm test`.

## Coding Style & Naming Conventions

Use the repository’s existing ES5 style: `var`, `function` expressions, CommonJS `require`, and two-space indentation. Keep route files thin: validate/request-shape in `routes/`, reusable calculations and mutations in `lib/`. Use lower-case filenames, camelCase variables/functions, and descriptive exported names such as `recordSettlement` or `computeTotals`. Preserve the existing JSON field names (`customerId`, `paymentMode`, `totalSettled`).

Dates in existing order and settlement data use `DD/MM/YYYY`; use `lib/dates.js` rather than hand-formatting dates. Avoid lexical date comparisons for new date-sensitive work.

## Testing Guidelines

No test framework or test directory currently exists. For new coverage, add a focused Node-compatible test setup and name files after the behavior they cover, for example `test/orders.test.js`. Cover order creation, stock changes, Khata credit limits, settlements, cancellation, and date-range behavior. Use isolated copies of `data/db.json`; never run tests against production-like ledger data.

## Commit, Pull Request, and Security Guidance

Git history is not included in this checkout, so use short imperative commits such as `Fix settlement amount coercion`. PRs should state the affected route/library, data migration implications, manual verification, and screenshots for UI changes. Do not commit real customer data, credentials, or alternate database exports. Keep configuration secrets out of query strings and source control.
