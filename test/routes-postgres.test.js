var test = require('node:test');
var assert = require('node:assert/strict');
var Client = require('pg').Client;
var migrate = require('../scripts/migrate');
var seed = require('../scripts/seed');

test('PostgreSQL routes enforce stock, cancellation, and settlement invariants', { skip: !process.env.TEST_DATABASE_URL }, async function () {
  var url = process.env.TEST_DATABASE_URL;
  await migrate(url);
  await seed(url, {});
  var db = new Client({ connectionString: url });
  await db.connect();
  var product = await db.query("INSERT INTO products(sku,name,price,stock,reserved) VALUES ($1,'Route test product',100,3,0) RETURNING id", ['route-test-' + Date.now()]);
  var customer = await db.query("INSERT INTO customers(name,credit_limit,total_billed,total_settled) VALUES ('Route test customer',10000,0,0) RETURNING id");
  var productId = Number(product.rows[0].id);
  var customerId = Number(customer.rows[0].id);
  process.env.DATABASE_URL = url;
  var app = require('../server');
  var server = await new Promise(function (resolve) { var s = app.listen(0, '127.0.0.1', function () { resolve(s); }); });
  var base = 'http://127.0.0.1:' + server.address().port + '/api';
  var loginResponse = await fetch(base + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'admin@example.invalid', password: 'development-only-change-me' }) });
  assert.equal(loginResponse.status, 200);
  var cookie = loginResponse.headers.get('set-cookie').split(';')[0];
  async function post(path, body) {
    var response = await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify(body) });
    return { status: response.status, body: await response.json() };
  }
  try {
    assert.equal((await fetch(base + '/products')).status, 401);
    assert.equal((await fetch(base + '/auth/me', { headers: { Cookie: cookie } })).status, 200);
    var cashierEmail = 'cashier-' + Date.now() + '@example.invalid';
    await db.query("INSERT INTO users(email,password_hash,role) SELECT $1,password_hash,'cashier' FROM users WHERE email=$2", [cashierEmail, 'admin@example.invalid']);
    var cashierLogin = await fetch(base + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: cashierEmail, password: 'development-only-change-me' }) });
    assert.equal(cashierLogin.status, 200);
    var cashierCookie = cashierLogin.headers.get('set-cookie').split(';')[0];
    assert.equal((await fetch(base + '/admin/export', { headers: { Cookie: cashierCookie } })).status, 403);
    assert.equal((await fetch(base + '/orders/1/cancel', { method: 'POST', headers: { Cookie: cashierCookie } })).status, 403);
    assert.equal((await fetch(base + '/customers/1/settle', { method: 'POST', headers: { Cookie: cashierCookie } })).status, 403);
    assert.equal((await fetch(base + '/auth/logout', { method: 'POST', headers: { Cookie: cashierCookie } })).status, 204);
    assert.equal((await fetch(base + '/auth/me', { headers: { Cookie: cashierCookie } })).status, 401);
    var products = await (await fetch(base + '/products', { headers: { Cookie: cookie } })).json();
    var customers = await (await fetch(base + '/customers', { headers: { Cookie: cookie } })).json();
    assert.ok(products.some(function (p) { return p.id === productId; }));
    assert.ok(customers.customers.some(function (c) { return c.id === customerId; }));
    var preview = await post('/pricing/preview', { items: [{ id: productId, qty: 1 }] });
    assert.equal(preview.status, 200);
    assert.equal(preview.body.totals.subtotal, 100);
    var dashboard = await (await fetch(base + '/reports/dashboard', { headers: { Cookie: cookie } })).json();
    assert.ok(dashboard.summary.inventory.totalSkus >= 1);
    var duplicate = await post('/orders', { items: [{ id: productId, qty: 2 }, { id: productId, qty: 2 }] });
    assert.equal(duplicate.status, 409);
    var placed = await post('/orders', { items: [{ id: productId, qty: 2 }], customerId: customerId, paymentMode: 'khata' });
    assert.equal(placed.status, 201, JSON.stringify(placed.body));
    var invoiceResponse = await fetch('http://127.0.0.1:' + server.address().port + '/orders/' + placed.body.id + '/invoice', { headers: { Cookie: cookie } });
    assert.equal(invoiceResponse.status, 200);
    var invoiceHtml = await invoiceResponse.text();
    assert.match(invoiceHtml, /Route test product/);
    assert.match(invoiceHtml, /Route test customer/);
    assert.equal((await fetch('http://127.0.0.1:' + server.address().port + '/orders/invalid/invoice', { headers: { Cookie: cookie } })).status, 400);
    assert.equal((await fetch('http://127.0.0.1:' + server.address().port + '/orders/999999999/invoice', { headers: { Cookie: cookie } })).status, 404);
    assert.equal(Number((await db.query('SELECT stock FROM products WHERE id=$1', [productId])).rows[0].stock), 1);
    assert.equal((await post('/orders', { items: [{ id: productId, qty: 2 }] })).status, 409);
    var cancels = await Promise.all([post('/orders/' + placed.body.id + '/cancel', {}), post('/orders/' + placed.body.id + '/cancel', {})]);
    assert.deepEqual(cancels.map(function (r) { return r.status; }).sort(), [200, 400]);
    assert.equal(Number((await db.query('SELECT stock FROM products WHERE id=$1', [productId])).rows[0].stock), 3);
    var settlement = await post('/customers/' + customerId + '/settle', { amount: '50.25', mode: 'cash' });
    assert.equal(settlement.status, 201, JSON.stringify(settlement.body));
    assert.equal(Number((await db.query('SELECT total_settled FROM customers WHERE id=$1', [customerId])).rows[0].total_settled), 50.25);
    assert.equal(Number((await db.query('SELECT count(*) FROM settlements WHERE customer_id=$1', [customerId])).rows[0].count), 1);
    assert.equal(Number((await db.query("SELECT count(*) FROM audit_events WHERE action='KHATA_SETTLEMENT' AND details->>'customerId'=$1", [String(customerId)])).rows[0].count), 1);
  } finally {
    await new Promise(function (resolve) { server.close(resolve); });
    await db.end();
  }
});
