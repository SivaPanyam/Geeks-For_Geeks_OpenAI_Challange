var test = require('node:test');
var assert = require('node:assert/strict');
var Client = require('pg').Client;
var migrate = require('../scripts/migrate');

test('migrations are idempotent and create the initial schema', { skip: !process.env.TEST_DATABASE_URL }, async function () {
  var url = process.env.TEST_DATABASE_URL;
  await migrate(url);
  await migrate(url);
  var client = new Client({ connectionString: url });
  await client.connect();
  try {
    var result = await client.query("SELECT tablename FROM pg_tables WHERE schemaname = 'public'");
    var names = new Set(result.rows.map(function (row) { return row.tablename; }));
    ['users', 'sessions', 'products', 'customers', 'orders', 'order_items', 'settlements', 'audit_events', 'schema_migrations'].forEach(function (name) {
      assert.ok(names.has(name), 'missing table ' + name);
    });
    var applied = await client.query("SELECT count(*)::int AS count FROM schema_migrations WHERE filename = '001_initial_schema.sql'");
    assert.equal(applied.rows[0].count, 1);
  } finally {
    await client.end();
  }
});
