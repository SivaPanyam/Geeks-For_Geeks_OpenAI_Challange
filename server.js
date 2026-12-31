var express = require('express');
var path = require('path');

var config = require('./config');
var store = require('./lib/postgres-store')(process.env.DATABASE_URL);
var invoice = require('./lib/invoice');
var auth = require('./lib/auth');

var productRoutes = require('./routes/products');
var orderRoutes = require('./routes/orders');
var customerRoutes = require('./routes/customers');
var reportRoutes = require('./routes/reports');

var app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api', require('./routes/auth'));
app.use('/api', auth.requireAuth);
app.use('/api/admin', auth.requireRole('admin'));
app.use('/api', productRoutes);
app.use('/api', orderRoutes);
app.use('/api', customerRoutes);
app.use('/api', reportRoutes);

// Added Nov 2021 (Neha): Printable HTML invoice view for the accountant
app.get('/orders/:id/invoice', auth.requireAuth, async function (req, res, next) {
  try {
    if (!/^[1-9]\d*$/.test(req.params.id) || !Number.isSafeInteger(Number(req.params.id))) {
      return res.status(400).send('Invalid order ID');
    }
    var row = await store.getOrder(req.params.id);
    if (!row) return res.status(404).send('Order not found');
    var items = await store.listOrderItems(row.id);
    var date = row.order_date;
    var displayDate = date instanceof Date
      ? String(date.getDate()).padStart(2, '0') + '/' + String(date.getMonth() + 1).padStart(2, '0') + '/' + date.getFullYear()
      : String(date).split('-').reverse().join('/');
    res.send(invoice.render({
      id: Number(row.id), date: displayDate, customer: row.customer_name, paymentMode: row.payment_mode,
      status: row.status, coupon: row.coupon, total: Number(row.total),
      items: items.map(function (item) {
        return { id: Number(item.product_id), sku: item.sku, name: item.name, hsn: item.hsn,
          price: Number(item.unit_price), qty: item.quantity, gstRate: Number(item.gst_rate) / 100 };
      })
    }));
  } catch (err) {
    next(err);
  }
});

app.use(function (err, req, res, next) {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON request body' });
  }
  next(err);
});

// app.get('/api/orders/:id/pdf', function (req, res) { ... });  // never finished

if (require.main === module) {
  if (process.env.NODE_ENV === 'production') {
    console.error('Production mode is unavailable: transactional storage and authentication are not yet integrated.');
    process.exit(1);
  }
  app.listen(config.port, function () {
    console.log('ShopLedger listening on http://localhost:' + config.port);
  });
}

module.exports = app;
