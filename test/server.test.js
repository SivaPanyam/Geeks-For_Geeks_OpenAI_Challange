var test = require('node:test');
var assert = require('node:assert');
var spawnSync = require('node:child_process').spawnSync;
var app = require('../server');

test('production startup fails when required configuration is missing', function () {
  var result = spawnSync(process.execPath, ['server.js'], {
    cwd: require('node:path').join(__dirname, '..'),
    env: Object.assign({}, process.env, { NODE_ENV: 'production', DATABASE_URL: '', ADMIN_KEY: '' }),
    encoding: 'utf8',
    timeout: 5000
  });
  assert.strictEqual(result.status, 1);
  assert.match(result.stderr, /Missing required production environment variables: DATABASE_URL, ADMIN_KEY/);
});

function withServer(run) {
  return new Promise(function (resolve, reject) {
    var server = app.listen(0, '127.0.0.1', function () {
      run(server.address().port).then(function () {
        server.close(resolve);
      }, function (err) {
        server.close(function () { reject(err); });
      });
    });
  });
}

test('health and readiness endpoints are public', { skip: !process.env.TEST_DATABASE_URL }, async function () {
  await withServer(async function (port) {
    var health = await fetch('http://127.0.0.1:' + port + '/health');
    assert.strictEqual(health.status, 200);
    assert.deepStrictEqual(await health.json(), { status: 'ok' });
    var ready = await fetch('http://127.0.0.1:' + port + '/ready');
    assert.strictEqual(ready.status, 200);
    assert.deepStrictEqual(await ready.json(), { status: 'ready' });
  });
});

test('server disables framework fingerprinting and rejects malformed JSON', async function () {
  await withServer(async function (port) {
    var response = await fetch('http://127.0.0.1:' + port + '/api/pricing/preview', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{'
    });

    assert.strictEqual(response.status, 400);
    assert.strictEqual(response.headers.get('x-powered-by'), null);
    assert.deepStrictEqual(await response.json(), { error: 'Invalid JSON request body' });
  });
});

test('admin export is denied when ADMIN_KEY is not configured', async function () {
  await withServer(async function (port) {
    var response = await fetch('http://127.0.0.1:' + port + '/api/admin/export');
    assert.strictEqual(response.status, 401);
  });
});

test('order creation requires authentication', async function () {
  await withServer(async function (port) {
    var response = await fetch('http://127.0.0.1:' + port + '/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: [{ id: 1, qty: 'not-a-number' }],
        paymentMode: 'wire-transfer',
        status: 'unknown'
      })
    });

    assert.strictEqual(response.status, 401);
    assert.deepStrictEqual(await response.json(), {
      error: 'Authentication required'
    });
  });
});
