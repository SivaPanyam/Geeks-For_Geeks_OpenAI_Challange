var express = require('express');
var config = require('../config');
var store = require('../lib/postgres-store')(process.env.DATABASE_URL);
var reports = require('../lib/reports');
var pricing = require('../lib/pricing');
var coupons = require('../lib/coupons');

var router = express.Router();

async function readReportData() {
  return store.withTransaction(async function (client) {
    await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    var products = (await client.query('SELECT * FROM products ORDER BY id')).rows.map(function (p) {
      return { id: Number(p.id), sku: p.sku, name: p.name, category: p.category, unit: p.unit,
        hsn: p.hsn, price: Number(p.price), stock: p.stock, reserved: p.reserved, reorderLevel: p.reorder_level };
    });
    var customers = (await client.query('SELECT * FROM customers ORDER BY id')).rows.map(function (c) {
      return { id: Number(c.id), name: c.name, phone: c.phone, type: c.type, gstin: c.gstin,
        creditLimit: Number(c.credit_limit), openingBalance: Number(c.opening_balance),
        totalBilled: Number(c.total_billed), totalSettled: Number(c.total_settled) };
    });
    var rows = (await client.query("SELECT *, to_char(order_date, 'DD/MM/YYYY') AS display_date FROM orders ORDER BY order_date DESC, id DESC")).rows;
    var items = (await client.query('SELECT * FROM order_items ORDER BY id')).rows;
    var orderList = rows.map(function (o) {
      return { id: Number(o.id), date: o.display_date, customer: o.customer_name,
        customerId: o.customer_id == null ? null : Number(o.customer_id), paymentMode: o.payment_mode,
        status: o.status, coupon: o.coupon, subtotal: Number(o.subtotal), discount: Number(o.discount),
        tax: Number(o.tax), total: Number(o.total), items: items.filter(function (i) { return i.order_id === o.id; }).map(function (i) {
          return { id: Number(i.product_id), sku: i.sku, name: i.name, hsn: i.hsn, price: Number(i.unit_price), qty: i.quantity };
        }) };
    });
    var settlements = (await client.query("SELECT s.*, c.name AS customer_name, to_char(s.settlement_date, 'DD/MM/YYYY') AS display_date FROM settlements s JOIN customers c ON c.id=s.customer_id ORDER BY s.created_at DESC, s.id DESC")).rows.map(function (s) {
      return { id: Number(s.id), customerId: Number(s.customer_id), customerName: s.customer_name,
        date: s.display_date, amount: Number(s.amount), mode: s.mode, note: s.note };
    });
    var audit = (await client.query('SELECT created_at, action, details FROM audit_events ORDER BY created_at DESC, id DESC')).rows.map(function (a) {
      return { ts: a.created_at.toISOString(), action: a.action, details: JSON.stringify(a.details) };
    });
    return { products: products, customers: customers, orders: orderList, settlements: settlements, auditLog: audit };
  });
}

router.get('/reports/dashboard', async function (req, res, next) {
  try {
    var db = await readReportData();
    res.json({ shop: config.shop, summary: reports.getDashboardSummary(db), recentAudit: db.auditLog.slice(0, 12) });
  } catch (err) { next(err); }
});

router.get('/reports/gst-reconciliation', async function (req, res, next) {
  try {
    res.json(reports.getGstReconciliation(await readReportData()));
  } catch (err) { next(err); }
});

// Cart live preview calculation for the POS drawer
router.post('/pricing/preview', async function (req, res, next) {
  try {
  var products = await store.listProducts();
  var body = req.body || {};
  var rawItems = body.items || [];
  var resolved = [];

  for (var i = 0; i < rawItems.length; i++) {
    var p = null;
    for (var j = 0; j < products.length; j++) {
      if (products[j].id == rawItems[i].id) {
        p = products[j];
        break;
      }
    }
    if (p && rawItems[i].qty > 0) {
      resolved.push({
        id: Number(p.id),
        name: p.name,
        hsn: p.hsn,
        price: Number(p.price),
        qty: Number(rawItems[i].qty)
      });
    }
  }

  var sub = pricing.subtotal(resolved);
  var code = coupons.normalizeCode(body.coupon);
  var couponStatus = coupons.validate(code, sub);
  var totals = pricing.computeTotals(resolved, couponStatus.valid ? code : '');

  res.json({
    totals: totals,
    couponStatus: couponStatus
  });
  } catch (err) { next(err); }
});

router.get('/admin/export', async function (req, res, next) {
  try {
  if (!config.adminKey || req.get('x-admin-key') !== config.adminKey) {
    return res.sendStatus(403);
  }
  res.json(await readReportData());
  } catch (err) { next(err); }
});

module.exports = router;
