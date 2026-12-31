var Pool = require('pg').Pool;
var postgresConfig = require('./postgres-config');
var pools = new Map();

function createStore(connectionString) {
  var key = connectionString || '';
  var entry = pools.get(key);
  if (!entry) {
    var config = postgresConfig(connectionString);
    if (process.env.VERCEL) config.max = 1;
    entry = { pool: new Pool(config), references: 0 };
    pools.set(key, entry);
  }
  entry.references++;
  var pool = entry.pool;
  var closed = false;

  return {
    query: function (text, values) { return pool.query(text, values); },
    withTransaction: async function (operation) {
      var client = await pool.connect();
      try {
        await client.query('BEGIN');
        var result = await operation(client);
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },
    getProduct: async function (id, client) {
      var result = await (client || pool).query('SELECT * FROM products WHERE id = $1' + (client ? ' FOR UPDATE' : ''), [id]);
      return result.rows[0] || null;
    },
    getCustomer: async function (id, client) {
      var result = await (client || pool).query('SELECT * FROM customers WHERE id = $1' + (client ? ' FOR UPDATE' : ''), [id]);
      return result.rows[0] || null;
    },
    getOrder: async function (id, client) {
      var result = await (client || pool).query('SELECT * FROM orders WHERE id = $1' + (client ? ' FOR UPDATE' : ''), [id]);
      return result.rows[0] || null;
    },
    listProducts: async function () { return (await pool.query('SELECT * FROM products ORDER BY id')).rows; },
    listCustomers: async function () { return (await pool.query('SELECT * FROM customers ORDER BY id')).rows; },
    listOrders: async function () { return (await pool.query('SELECT * FROM orders ORDER BY order_date DESC, id DESC')).rows; },
    listOrderItems: async function (orderId, client) { return (await (client || pool).query('SELECT * FROM order_items WHERE order_id = $1 ORDER BY id', [orderId])).rows; },
    listSettlements: async function (customerId) { return (await pool.query('SELECT * FROM settlements WHERE customer_id = $1 ORDER BY settlement_date DESC, id DESC', [customerId])).rows; },
    addProduct: async function (client, p) { return (await client.query('INSERT INTO products(sku,name,category,unit,hsn,price,stock,reserved,reorder_level) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *', [p.sku,p.name,p.category,p.unit,p.hsn,p.price,p.stock,p.reserved,p.reorder_level])).rows[0]; },
    addCustomer: async function (client, c) { return (await client.query('INSERT INTO customers(name,phone,type,gstin,credit_limit,opening_balance) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *', [c.name,c.phone,c.type,c.gstin,c.credit_limit,c.opening_balance])).rows[0]; },
    addOrder: async function (client, o) { return (await client.query('INSERT INTO orders(order_date,customer_id,customer_name,payment_mode,status,coupon,subtotal,discount,tax,total) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *', [o.order_date,o.customer_id,o.customer_name,o.payment_mode,o.status,o.coupon,o.subtotal,o.discount,o.tax,o.total])).rows[0]; },
    addOrderItem: async function (client, i) { return (await client.query('INSERT INTO order_items(order_id,product_id,sku,name,hsn,quantity,unit_price,taxable_amount,gst_rate,cgst,sgst,total) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *', [i.order_id,i.product_id,i.sku,i.name,i.hsn,i.quantity,i.unit_price,i.taxable_amount,i.gst_rate,i.cgst,i.sgst,i.total])).rows[0]; },
    updateOrderStatus: async function (client, id, status, cancelledAt, reason) { return (await client.query('UPDATE orders SET status=$2, cancelled_at=$3, cancel_reason=$4 WHERE id=$1 RETURNING *', [id,status,cancelledAt,reason])).rows[0] || null; },
    updateStock: async function (client, id, stock) { return client.query('UPDATE products SET stock = $2 WHERE id = $1 RETURNING *', [id, stock]); },
    updateCustomerTotals: async function (client, id, billed, settled) { return client.query('UPDATE customers SET total_billed = $2, total_settled = $3 WHERE id = $1 RETURNING *', [id, billed, settled]); },
    addSettlement: async function (client, customerId, date, amount, mode, note) { return client.query('INSERT INTO settlements(customer_id, settlement_date, amount, mode, note) VALUES ($1,$2,$3,$4,$5) RETURNING *', [customerId, date, amount, mode, note]); },
    addAuditEvent: async function (client, actorId, action, details) { return client.query('INSERT INTO audit_events(actor_user_id, action, details) VALUES ($1,$2,$3::jsonb) RETURNING *', [actorId, action, JSON.stringify(details || {})]); },
    initialize: async function (seed) {
      await pool.query('CREATE TABLE IF NOT EXISTS shopledger_state (id integer PRIMARY KEY CHECK (id = 1), document jsonb NOT NULL)');
      if (seed) {
        await pool.query('INSERT INTO shopledger_state (id, document) VALUES (1, $1::jsonb) ON CONFLICT (id) DO NOTHING', [JSON.stringify(seed)]);
      }
    },
    read: async function () {
      var result = await pool.query('SELECT document FROM shopledger_state WHERE id = 1');
      if (!result.rows.length) throw new Error('ShopLedger database has not been initialized');
      return result.rows[0].document;
    },
    transact: async function (operation) {
      var client = await pool.connect();
      try {
        await client.query('BEGIN');
        var result = await client.query('SELECT document FROM shopledger_state WHERE id = 1 FOR UPDATE');
        if (!result.rows.length) throw new Error('ShopLedger database has not been initialized');
        var document = result.rows[0].document;
        var value = await operation(document);
        await client.query('UPDATE shopledger_state SET document = $1::jsonb WHERE id = 1', [JSON.stringify(document)]);
        await client.query('COMMIT');
        return value;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },
    close: function () {
      if (closed) return Promise.resolve();
      closed = true;
      entry.references--;
      if (entry.references > 0) return Promise.resolve();
      pools.delete(key);
      return pool.end();
    }
  };
}

module.exports = createStore;
