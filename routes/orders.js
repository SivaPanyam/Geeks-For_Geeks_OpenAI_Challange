var express = require('express');
var postgres = require('../lib/postgres-store')(process.env.DATABASE_URL);
var dates = require('../lib/dates');
var inventory = require('../lib/inventory');
var pricing = require('../lib/pricing');
var coupons = require('../lib/coupons');
var orders = require('../lib/orders');
var tax = require('../lib/tax');
var auth = require('../lib/auth');

var router = express.Router();

function isAllowed(value, values) {
  return values.indexOf(value) !== -1;
}

async function readOrder(row, client) {
  var items = await postgres.listOrderItems(row.id, client);
  var date = row.order_date;
  if (date instanceof Date) {
    date = date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
  }
  var result = {
    id: Number(row.id), date: dates.normalizeDateKey(date), customer: row.customer_name,
    customerId: row.customer_id == null ? null : Number(row.customer_id),
    paymentMode: row.payment_mode, status: row.status, coupon: row.coupon,
    subtotal: Number(row.subtotal), discount: Number(row.discount), tax: Number(row.tax), total: Number(row.total),
    items: items.map(function (item) {
      return { id: Number(item.product_id), sku: item.sku, name: item.name, hsn: item.hsn,
        price: Number(item.unit_price), qty: item.quantity };
    })
  };
  if (row.cancelled_at) {
    var cancelled = row.cancelled_at;
    result.cancelledAt = String(cancelled.getDate()).padStart(2, '0') + '/' + String(cancelled.getMonth() + 1).padStart(2, '0') + '/' + cancelled.getFullYear();
  }
  if (row.cancel_reason) result.cancelReason = row.cancel_reason;
  return result;
}

router.get('/orders', async function (req, res, next) {
  try {
    var rows = await postgres.listOrders();
    var list = await Promise.all(rows.map(function (row) { return readOrder(row); }));
    var filters = {
      status: req.query.status || 'all',
      search: req.query.search || '',
      from: req.query.from || '',
      to: req.query.to || ''
    };
    res.json(orders.list({ orders: list }, filters));
  } catch (err) {
    next(err);
  }
});

router.get('/orders/:id', async function (req, res, next) {
  try {
    if (!/^[1-9]\d*$/.test(req.params.id)) return res.status(404).json({ error: 'Order not found' });
    var o = await postgres.getOrder(req.params.id);
    if (!o) return res.status(404).json({ error: 'Order not found' });
    res.json(await readOrder(o));
  } catch (err) {
    next(err);
  }
});

router.post('/orders', async function (req, res, next) {
  try {
    var body = req.body || {};
    function reject(status, message) {
      var error = new Error(message);
      error.status = status;
      throw error;
    }

    var order = await postgres.withTransaction(async function (client) {
      if (!Array.isArray(body.items) || !body.items.length) reject(400, 'Pick at least one item to place an order');
      var quantities = Object.create(null);
      body.items.forEach(function (item) {
        var id = Number(item && item.id);
        if (!Number.isSafeInteger(id) || id < 1) reject(400, 'Unknown product ID ' + (item && item.id));
        var qty = Number(item.qty);
        if (!Number.isSafeInteger(qty) || qty < 1) reject(400, 'Item quantity must be a positive whole number');
        quantities[id] = (quantities[id] || 0) + qty;
        if (!Number.isSafeInteger(quantities[id])) reject(400, 'Item quantity must be a positive whole number');
      });
      if (body.paymentMode && typeof body.paymentMode !== 'string') reject(400, 'Payment mode must be text');
      var paymentMode = (body.paymentMode || 'cash').toLowerCase();
      if (!isAllowed(paymentMode, ['cash', 'upi', 'khata'])) reject(400, 'Unsupported payment mode');
      if (body.status && typeof body.status !== 'string') reject(400, 'Order status must be text');
      var orderStatus = body.status || 'completed';
      if (!isAllowed(orderStatus, ['completed', 'pending'])) reject(400, 'Unsupported order status');
      if (body.customer && typeof body.customer !== 'string') reject(400, 'Customer name must be text');
      var customerId = null;
      if (body.customerId !== null && body.customerId !== undefined && body.customerId !== '') {
        customerId = Number(body.customerId);
        if (!Number.isSafeInteger(customerId) || customerId < 1) reject(400, 'Customer ID must be a positive whole number');
      }
      var customer = customerId ? await postgres.getCustomer(customerId, client) : null;
      if (customerId && !customer) reject(400, 'Customer account not found');
      if (paymentMode === 'khata' && !customerId) reject(400, 'Select a registered Khata customer account for credit billing');
      var customerName = customer ? customer.name : ((body.customer || '').trim() || 'Walk-in');
      var ids = Object.keys(quantities).map(Number).sort(function (a, b) { return a - b; });
      var products = [];
      var items = [];
      for (var i = 0; i < ids.length; i++) {
        var p = await postgres.getProduct(ids[i], client);
        if (!p) reject(400, 'Unknown product ID ' + ids[i]);
        products.push(p);
        items.push({ id: Number(p.id), sku: p.sku, name: p.name, hsn: p.hsn, price: Number(p.price), qty: quantities[ids[i]] });
      }
      var stock = inventory.check(products, items);
      if (!stock.ok) reject(409, stock.msg);
      var rawCoupon = coupons.normalizeCode(body.coupon);
      var checkCoupon = coupons.validate(rawCoupon, pricing.subtotal(items));
      if (!checkCoupon.valid) reject(400, checkCoupon.error);
      var totals = pricing.computeTotals(items, rawCoupon);
      if (paymentMode === 'khata') {
        var balance = pricing.round2(Number(customer.opening_balance) + Number(customer.total_billed) - Number(customer.total_settled));
        var projected = pricing.round2(balance + totals.total);
        if (Number(customer.credit_limit) && projected > Number(customer.credit_limit)) {
          reject(409, 'Khata credit limit exceeded for ' + customer.name + ' (Limit: ₹' + Number(customer.credit_limit) + ', Projected: ₹' + projected.toFixed(2) + ')');
        }
        await client.query('UPDATE customers SET total_billed = total_billed + $2::numeric WHERE id = $1', [customer.id, totals.total]);
      }
      for (var j = 0; j < products.length; j++) {
        await postgres.updateStock(client, products[j].id, products[j].stock - items[j].qty);
      }
      var date = dates.today();
      var parts = date.split('/');
      var row = await postgres.addOrder(client, { order_date: parts[2] + '-' + parts[1] + '-' + parts[0], customer_id: customerId,
        customer_name: customerName, payment_mode: paymentMode, status: orderStatus, coupon: rawCoupon,
        subtotal: totals.subtotal, discount: totals.discount, tax: totals.tax, total: totals.total });
      for (var k = 0; k < items.length; k++) {
        var line = totals.lines[k];
        var split = tax.splitCgstSgst(line.tax);
        await postgres.addOrderItem(client, { order_id: row.id, product_id: items[k].id, sku: items[k].sku,
          name: items[k].name, hsn: items[k].hsn, quantity: items[k].qty, unit_price: items[k].price,
          taxable_amount: line.taxable, gst_rate: line.gstPercent, cgst: split.cgst, sgst: split.sgst, total: line.net });
      }
      await postgres.addAuditEvent(client, req.user.id, 'ORDER_CREATED', { orderId: row.id, customer: customerName, total: totals.total });
      return { id: Number(row.id), date: date, customer: customerName, customerId: customerId, paymentMode: paymentMode,
        status: orderStatus, items: items, coupon: rawCoupon, subtotal: totals.subtotal, discount: totals.discount, tax: totals.tax, total: totals.total };
    });
    res.status(201).json(order);
  } catch (err) {
    if (err.status === 400 || err.status === 409) return res.status(err.status).json({ error: err.message });
    next(err);
  }
});

router.post('/orders/:id/cancel', auth.requireRole('manager', 'admin'), async function (req, res, next) {
  try {
    if (!/^[1-9]\d*$/.test(req.params.id) || !Number.isSafeInteger(Number(req.params.id))) {
      return res.status(400).json({ error: 'Order not found' });
    }
    var reason = (req.body && req.body.reason) ? req.body.reason : 'Cancelled from order desk';
    if (typeof reason !== 'string') return res.status(400).json({ error: 'Cancellation reason must be text' });
    var result = await postgres.withTransaction(async function (client) {
      var order = await postgres.getOrder(req.params.id, client);
      if (!order) return { error: 'Order not found' };
      if (order.status === 'cancelled') return { error: 'Order #' + order.id + ' is already cancelled' };

      if (order.payment_mode === 'khata' && order.customer_id) {
        var customer = await postgres.getCustomer(order.customer_id, client);
        if (!customer) throw new Error('Customer account not found for order ' + order.id);
        await client.query('UPDATE customers SET total_billed = GREATEST(0, total_billed - $2::numeric) WHERE id = $1', [customer.id, order.total]);
      }

      var lines = await postgres.listOrderItems(order.id, client);
      var quantities = Object.create(null);
      lines.forEach(function (line) {
        quantities[line.product_id] = (quantities[line.product_id] || 0) + line.quantity;
      });
      var productIds = Object.keys(quantities).sort(function (a, b) {
        return BigInt(a) < BigInt(b) ? -1 : BigInt(a) > BigInt(b) ? 1 : 0;
      });
      for (var i = 0; i < productIds.length; i++) {
        var product = await postgres.getProduct(productIds[i], client);
        if (!product) throw new Error('Product not found for order ' + order.id);
        await postgres.updateStock(client, product.id, product.stock + quantities[productIds[i]]);
      }

      var updated = await postgres.updateOrderStatus(client, order.id, 'cancelled', new Date(), reason);
      await postgres.addAuditEvent(client, req.user.id, 'ORDER_CANCELLED', { orderId: order.id, reason: reason });
      return { order: await readOrder(updated, client) };
    });
    if (result.error) return res.status(400).json({ error: result.error });
    res.json(result.order);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
