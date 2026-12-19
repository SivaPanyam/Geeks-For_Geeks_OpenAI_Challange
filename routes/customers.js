var express = require('express');
var postgres = require('../lib/postgres-store')(process.env.DATABASE_URL);
var ledger = require('../lib/ledger');
var dates = require('../lib/dates');
var auth = require('../lib/auth');

var router = express.Router();

router.get('/customers', async function (req, res, next) {
  try {
    var rows = await postgres.listCustomers();
    var settlementRows = await postgres.query(
      "SELECT s.id, s.customer_id, c.name AS customer_name, to_char(s.settlement_date, 'DD/MM/YYYY') AS date, s.amount, s.mode, s.note FROM settlements s JOIN customers c ON c.id = s.customer_id ORDER BY s.created_at DESC, s.id DESC LIMIT 25"
    );
    var customers = rows.map(function (c) {
      return {
        id: Number(c.id), name: c.name, phone: c.phone, type: c.type,
        gstin: c.gstin, creditLimit: Number(c.credit_limit),
        openingBalance: Number(c.opening_balance), totalBilled: Number(c.total_billed),
        totalSettled: Number(c.total_settled)
      };
    });
    res.json({
      customers: ledger.listCustomers({ customers: customers }),
      settlements: settlementRows.rows.map(function (s) {
        return { id: Number(s.id), customerId: Number(s.customer_id), customerName: s.customer_name,
          date: s.date, amount: Number(s.amount), mode: s.mode, note: s.note };
      })
    });
  } catch (err) {
    next(err);
  }
});

router.post('/customers/:id/settle', auth.requireRole('manager', 'admin'), async function (req, res, next) {
  try {
    var body = req.body || {};
    var amount = String(body.amount == null ? '' : body.amount).trim();
    var mode = body.mode || 'upi';
    var note = body.note || 'Khata settlement';
    if (!/^[1-9]\d*$/.test(req.params.id) || !Number.isSafeInteger(Number(req.params.id))) {
      return res.status(400).json({ error: 'Invalid customer ID' });
    }
    if (!/^\d{1,12}(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) {
      return res.status(400).json({ error: 'Settlement amount must be greater than zero and have at most two decimal places' });
    }
    if (typeof mode !== 'string' || typeof note !== 'string') {
      return res.status(400).json({ error: 'Settlement mode and note must be text' });
    }

    var result = await postgres.withTransaction(async function (client) {
      var customer = await postgres.getCustomer(req.params.id, client);
      if (!customer) return null;

      var updated = await client.query(
        'UPDATE customers SET total_settled = total_settled + $2::numeric WHERE id = $1 RETURNING *, (opening_balance + total_billed - total_settled) AS balance',
        [customer.id, amount]
      );
      var date = dates.today();
      var parts = date.split('/');
      var inserted = await postgres.addSettlement(client, customer.id, parts[2] + '-' + parts[1] + '-' + parts[0], amount, mode, note);
      await postgres.addAuditEvent(client, req.user.id, 'KHATA_SETTLEMENT', {
        customerId: customer.id, amount: amount, mode: mode, settlementId: inserted.rows[0].id
      });
      var c = updated.rows[0];
      return {
        ok: true,
        settlement: { id: Number(inserted.rows[0].id), customerId: Number(c.id), customerName: c.name,
          date: date, amount: Number(amount), mode: mode, note: note },
        customer: { id: Number(c.id), name: c.name, phone: c.phone, type: c.type, gstin: c.gstin,
          creditLimit: Number(c.credit_limit), openingBalance: Number(c.opening_balance),
          totalBilled: Number(c.total_billed), totalSettled: Number(c.total_settled), balance: Number(c.balance) }
      };
    });

    if (!result) return res.status(400).json({ error: 'Customer not found' });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
