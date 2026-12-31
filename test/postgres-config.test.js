var test = require('node:test');
var assert = require('node:assert/strict');
var postgresConfig = require('../lib/postgres-config');
var createStore = require('../lib/postgres-store');

test('PostgreSQL configuration enables verified TLS for Supabase and sslmode=require', function () {
  var supabase = postgresConfig('postgresql://user:password@region.pooler.supabase.com:6543/postgres?sslmode=require');
  assert.deepEqual(supabase.ssl, { rejectUnauthorized: true });
  assert.equal(new URL(supabase.connectionString).searchParams.has('sslmode'), false);
  assert.deepEqual(postgresConfig('postgresql://user:password@example.invalid/db?sslmode=require').ssl, { rejectUnauthorized: true });
  assert.equal(postgresConfig('postgresql://user:password@127.0.0.1:5432/test').ssl, undefined);
});

test('stores share one Vercel pool and closing one handle leaves the other usable', { skip: !process.env.TEST_DATABASE_URL }, async function () {
  var previous = process.env.VERCEL;
  process.env.VERCEL = '1';
  var first = createStore(process.env.TEST_DATABASE_URL);
  var second = createStore(process.env.TEST_DATABASE_URL);
  try {
    var results = await Promise.all([first.query('SELECT pg_backend_pid() AS pid'), second.query('SELECT pg_backend_pid() AS pid')]);
    assert.equal(results[0].rows[0].pid, results[1].rows[0].pid);
    await first.close();
    assert.equal((await second.query('SELECT 1 AS value')).rows[0].value, 1);
  } finally {
    await first.close();
    await second.close();
    if (previous === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = previous;
  }
});
