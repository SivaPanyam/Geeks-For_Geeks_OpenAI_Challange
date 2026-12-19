var test = require('node:test');
var assert = require('node:assert/strict');
var Client = require('pg').Client;
var migrate = require('../scripts/migrate');
var seed = require('../scripts/seed');

test('seed runs twice without duplicating records', { skip: !process.env.TEST_DATABASE_URL }, async function () {
  var url = process.env.TEST_DATABASE_URL;
  await migrate(url);
  await seed(url, {});
  var client = new Client({ connectionString: url });
  await client.connect();
  try {
    var sql = 'SELECT (SELECT count(*) FROM users) AS users, (SELECT count(*) FROM products) AS products, (SELECT count(*) FROM customers) AS customers, (SELECT count(*) FROM orders) AS orders, (SELECT count(*) FROM order_items) AS order_items, (SELECT count(*) FROM settlements) AS settlements';
    var first = (await client.query(sql)).rows[0];
    await seed(url, {});
    var second = (await client.query(sql)).rows[0];
    assert.deepStrictEqual(second, first);
    Object.keys(first).forEach(function (key) { assert.ok(Number(first[key]) >= 1, key); });
  } finally { await client.end(); }
});
