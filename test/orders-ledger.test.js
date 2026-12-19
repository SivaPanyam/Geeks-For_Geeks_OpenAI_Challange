var test = require('node:test');
var assert = require('node:assert');
var orders = require('../lib/orders');
var dates = require('../lib/dates');
var ledger = require('../lib/ledger');

function orderDb() {
  return {
    orders: [
      { id: 1, date: '15/03/2022', customer: 'March' },
      { id: 2, date: '30/01/2022', customer: 'January' },
      { id: 3, date: '28/12/2021', customer: 'December' }
    ]
  };
}

function settlementDb() {
  return {
    nextSettlementId: 1,
    settlements: [],
    customers: [{
      id: 1,
      name: 'Customer One',
      openingBalance: 450,
      totalBilled: 1982.01,
      totalSettled: 1200,
      balance: 1232.01
    }]
  };
}

test('FIXED BEHAVIOUR: orders.list sorts DD/MM/YYYY dates chronologically', function () {
  var result = orders.list(orderDb());
  assert.deepStrictEqual(result.map(function (o) { return o.id; }), [1, 2, 3]);
});

test('FIXED BEHAVIOUR: orders.list from date-picker value keeps dates on or after the boundary', function () {
  var result = orders.list(orderDb(), { from: '2022-02-01' });
  assert.deepStrictEqual(result.map(function (o) { return o.id; }), [1]);
});

test('FIXED BEHAVIOUR: orders.list to date-picker value keeps dates on or before the boundary', function () {
  var result = orders.list(orderDb(), { to: '2022-02-28' });
  assert.deepStrictEqual(result.map(function (o) { return o.id; }), [2, 3]);
});

test('CURRENT BEHAVIOUR: normalizeDateKey rewrites ISO input to DD/MM/YYYY strings', function () {
  assert.strictEqual(dates.normalizeDateKey('2022-03-15'), '15/03/2022');
  assert.strictEqual(dates.normalizeDateKey('15/03/2022'), '15/03/2022');
  assert.strictEqual(dates.normalizeDateKey(''), '');
});

test('CURRENT BEHAVIOUR: recordSettlement adds a numeric amount correctly', function () {
  var db = settlementDb();
  var result = ledger.recordSettlement(db, 1, 500, 'upi', 'numeric');
  assert.strictEqual(result.ok, true);
  assert.strictEqual(db.customers[0].totalSettled, 1700);
  assert.strictEqual(db.customers[0].balance, 732.01);
  assert.strictEqual(db.settlements[0].amount, 500);
});

test('FIXED BEHAVIOUR: recordSettlement parses a JSON string amount as a number', function () {
  var db = settlementDb();
  var result = ledger.recordSettlement(db, 1, '500', 'upi', 'string');
  assert.strictEqual(result.ok, true);
  assert.strictEqual(db.customers[0].totalSettled, 1700);
  assert.strictEqual(db.customers[0].balance, 732.01);
  assert.strictEqual(db.settlements[0].amount, 500);
});

test('CURRENT BEHAVIOUR: recordSettlement rejects zero and negative amounts', function () {
  var zero = ledger.recordSettlement(settlementDb(), 1, 0);
  var negative = ledger.recordSettlement(settlementDb(), 1, -1);
  assert.deepStrictEqual(zero, { ok: false, error: 'Settlement amount must be greater than zero' });
  assert.deepStrictEqual(negative, { ok: false, error: 'Settlement amount must be greater than zero' });
});

test('FIXED BEHAVIOUR: recordSettlement rejects non-numeric strings without mutation', function () {
  var db = settlementDb();
  var result = ledger.recordSettlement(db, 1, 'not-a-number');
  assert.deepStrictEqual(result, { ok: false, error: 'Settlement amount must be greater than zero' });
  assert.strictEqual(db.customers[0].totalSettled, 1200);
  assert.strictEqual(db.customers[0].balance, 1232.01);
  assert.strictEqual(db.settlements.length, 0);
});
