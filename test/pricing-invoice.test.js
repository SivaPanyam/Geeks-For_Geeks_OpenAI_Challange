var test = require('node:test');
var assert = require('node:assert/strict');
var pricing = require('../lib/pricing');
var invoice = require('../lib/invoice');

var scenarios = [
  { name: 'single item', items: [{ name: 'Rice', hsn: '1006', price: 100, qty: 1 }], coupon: '', expected: [100, 0, 5, 105] },
  { name: 'multiple items', items: [{ name: 'Rice', hsn: '1006', price: 100, qty: 2 }, { name: 'Dal', hsn: '0713', price: 50, qty: 2 }], coupon: '', expected: [300, 0, 15, 315] },
  { name: 'discount before GST', items: [{ name: 'Rice', hsn: '1006', price: 640, qty: 1 }, { name: 'Oil', hsn: '1512', price: 190, qty: 2 }], coupon: 'SAVE10', expected: [1020, 102, 45.9, 963.9] },
  { name: 'mixed GST slabs', items: [{ name: 'Rice', hsn: '1006', price: 100, qty: 1 }, { name: 'Ghee', hsn: '0405', price: 200, qty: 1 }, { name: 'Tea', hsn: '0902', price: 300, qty: 1 }], coupon: '', expected: [600, 0, 83, 683] }
];

scenarios.forEach(function (scenario) {
  test('invoice matches order pricing: ' + scenario.name, function () {
    var orderTotals = pricing.computeTotals(scenario.items, scenario.coupon);
    var invoiceTotals = invoice.computeInvoiceFigures({ items: scenario.items, coupon: scenario.coupon });
    assert.deepEqual([orderTotals.subtotal, orderTotals.discount, orderTotals.tax, orderTotals.total], scenario.expected);
    assert.deepEqual([invoiceTotals.subtotal, invoiceTotals.discount, invoiceTotals.tax, invoiceTotals.total], scenario.expected);
    assert.equal(invoiceTotals.cgst + invoiceTotals.sgst, invoiceTotals.tax);
    assert.equal(invoiceTotals.rows.length, scenario.items.length);
  });
});
