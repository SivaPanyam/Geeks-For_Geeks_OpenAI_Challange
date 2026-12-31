var crypto = require('node:crypto');
var promisify = require('node:util').promisify;
var Client = require('pg').Client;
var postgresConfig = require('../lib/postgres-config');
var scrypt = promisify(crypto.scrypt);

async function seed(connectionString, options) {
  if (!connectionString) throw new Error('DATABASE_URL is required');
  options = options || {};
  var email = options.email || (options.production ? '' : 'admin@example.invalid');
  var password = options.password || (options.production ? '' : 'development-only-change-me');
  if (!email || !password) throw new Error('SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD are required in production');
  email = email.trim().toLowerCase();
  if (!email || !password.trim()) throw new Error('Admin credentials cannot be blank');
  var salt = crypto.randomBytes(16).toString('hex');
  var derived = await scrypt(password, salt, 64);
  var passwordHash = 'scrypt:' + salt + ':' + derived.toString('hex');
  var client = new Client(postgresConfig(connectionString));
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(728345902)');
    await client.query('CREATE TABLE IF NOT EXISTS seed_runs (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    var existing = await client.query("SELECT 1 FROM seed_runs WHERE name = 'demo-v1'");
    if (!existing.rowCount) {
      await client.query("INSERT INTO users(email, password_hash, role) VALUES ($1, $2, 'admin') ON CONFLICT(email) DO NOTHING", [email, passwordHash]);
      var product = await client.query("INSERT INTO products(sku, name, category, unit, hsn, price, stock, reorder_level) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id", ['DEMO-001', 'Sample Rice', 'Staples', 'bag', '1006', 100, 20, 5]);
      var customer = await client.query("INSERT INTO customers(name, phone, credit_limit, total_billed, total_settled) VALUES ($1,$2,$3,$4,$5) RETURNING id", ['Demo Customer', '', 5000, 105, 50]);
      var order = await client.query("INSERT INTO orders(order_date, customer_id, customer_name, payment_mode, status, subtotal, discount, tax, total) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id", ['2022-01-01', customer.rows[0].id, 'Demo Customer', 'khata', 'completed', 100, 0, 5, 105]);
      await client.query('INSERT INTO order_items(order_id, product_id, sku, name, hsn, quantity, unit_price, taxable_amount, gst_rate, cgst, sgst, total) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)', [order.rows[0].id, product.rows[0].id, 'DEMO-001', 'Sample Rice', '1006', 1, 100, 100, 5, 2.5, 2.5, 105]);
      await client.query('INSERT INTO settlements(customer_id, settlement_date, amount, mode, note) VALUES ($1,$2,$3,$4,$5)', [customer.rows[0].id, '2022-01-02', 50, 'cash', 'Example payment']);
      await client.query("INSERT INTO seed_runs(name) VALUES ('demo-v1')");
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    await client.end();
  }
}

module.exports = seed;
if (require.main === module) {
  seed(process.env.DIRECT_URL || process.env.DATABASE_URL, { email: process.env.SEED_ADMIN_EMAIL, password: process.env.SEED_ADMIN_PASSWORD, production: process.env.NODE_ENV === 'production' }).then(function () {
    console.log('Seed complete');
  }).catch(function (err) {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  });
}
