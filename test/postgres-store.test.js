var test = require('node:test');
var assert = require('node:assert/strict');
var createStore = require('../lib/postgres-store');

test('PostgreSQL serializes concurrent changes and rolls back failures', { skip: !process.env.TEST_DATABASE_URL }, async function () {
  var store = createStore(process.env.TEST_DATABASE_URL);
  try {
    await store.initialize({ count: 0 });
    await store.transact(function (db) { db.count = 0; });
    await Promise.all(Array.from({ length: 20 }, function () {
      return store.transact(async function (db) {
        var previous = db.count;
        await new Promise(function (resolve) { setImmediate(resolve); });
        db.count = previous + 1;
      });
    }));
    await assert.rejects(store.transact(function (db) {
      db.count = 100;
      throw new Error('abort');
    }), /abort/);
    assert.equal((await store.read()).count, 20);
  } finally {
    await store.close();
  }
});
