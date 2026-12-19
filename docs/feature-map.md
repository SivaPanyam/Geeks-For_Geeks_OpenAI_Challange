# Feature Map

| Feature | UI | API | Core modules |
| --- | --- | --- | --- |
| POS billing | New Order tab | `POST /api/orders` | `pricing`, `coupons`, `tax`, `inventory`, `orders` |
| Product catalogue | New Order and Audit tabs | `GET /api/products` | `inventory`, `tax` |
| Order register | Order History tab | `GET /api/orders`, `POST /api/orders/:id/cancel` | `orders`, `inventory`, `ledger` |
| Khata | Customer Khata tab | `GET /api/customers`, `POST /api/customers/:id/settle` | `ledger` |
| Invoice | Invoice link | `GET /orders/:id/invoice` | `invoice` |
| Reports | Dashboard and Audit tabs | `/api/reports/*` | `reports`, `invoice` |
| Protected export | No UI control | `GET /api/admin/export` | `store` |

The browser shell is `public/index.html`; client behavior is `public/js/app.js`. Express routing begins in `server.js`.
