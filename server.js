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
app.use(function (req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'");
  next();
});
app.use(express.json({ limit: '100kb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/health', function (req, res) {
  res.json({ status: 'ok' });
});

app.get('/ready', async function (req, res) {
  try {
    await store.query('SELECT 1');
    res.json({ status: 'ready' });
  } catch (err) {
    res.status(503).json({ status: 'unavailable' });
  }
});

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
  if (res.headersSent) return next(err);
  var status = err.status >= 400 && err.status < 500 ? err.status : 500;
  res.status(status).json({ error: status === 500 ? 'Internal server error' : 'Invalid request' });
});

// app.get('/api/orders/:id/pdf', function (req, res) { ... });  // never finished

if (require.main === module) {
  if (process.env.NODE_ENV === 'production') {
    var missing = ['DATABASE_URL', 'ADMIN_KEY'].filter(function (name) { return !process.env[name] || !process.env[name].trim(); });
    if (missing.length) {
      console.error('Missing required production environment variables: ' + missing.join(', '));
      process.exit(1);
    }
  }
  app.listen(config.port, function () {
    console.log('ShopLedger listening on http://localhost:' + config.port);
  });
}

module.exports = app;
