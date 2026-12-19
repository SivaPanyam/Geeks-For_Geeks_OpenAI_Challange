var test = require('node:test');
var assert = require('node:assert');
var inventory = require('../lib/inventory');
var orders = require('../lib/orders');

test('inventory.check permits an order for exactly the sellable stock', function () {
  var result = inventory.check([{ id: 1, name: 'Item', stock: 2, reserved: 0 }], [{ id: 1, qty: 2 }]);
  assert.deepStrictEqual(result, { ok: true });
});

test('inventory.check rejects duplicate lines whose combined quantity exceeds stock', function () {
  var products = [{ id: 1, name: 'Item', stock: 3, reserved: 0 }];
  assert.strictEqual(inventory.check(products, [{ id: 1, qty: 2 }, { id: '1', qty: 2 }]).ok, false);
  assert.deepStrictEqual(inventory.check(products, [{ id: 1, qty: 1 }, { id: 1, qty: 2 }]), { ok: true });
  assert.strictEqual(products[0].stock, 3);
});

test('orders.cancel restores physical stock for stored order line IDs', function () {
  var db = {
    products: [{ id: 1, stock: 3, reserved: 1 }],
    customers: [],
    orders: [{
      id: 10,
      paymentMode: 'cash',
      status: 'completed',
      items: [{ id: 1, qty: 2 }]
    }]
  };

  var result = orders.cancel(db, 10, 'test cancellation');

  assert.strictEqual(result.ok, true);
  assert.strictEqual(db.products[0].stock, 5);
  assert.strictEqual(db.products[0].reserved, 1);
});
