var express = require('express');
var store = require('../lib/postgres-store')(process.env.DATABASE_URL);
var inventory = require('../lib/inventory');
var tax = require('../lib/tax');
var coupons = require('../lib/coupons');

var router = express.Router();

router.get('/products', async function (req, res, next) {
  try {
    var products = await store.listProducts();
    var category = req.query.category;
    var search = (req.query.search || '').toLowerCase().trim();

    var list = products.map(function (p) {
      return {
        id: Number(p.id),
        sku: p.sku || ('SKU-' + p.id),
        name: p.name,
        category: p.category || 'General',
        unit: p.unit || 'unit',
        hsn: p.hsn || '',
        gstPercent: tax.getSlabPercent(p),
        price: Number(p.price),
        stock: p.stock,
        reserved: p.reserved || 0,
        sellable: inventory.getSellableStock(p),
        reorderLevel: p.reorder_level
      };
    });

    if (category && category !== 'all') {
      list = list.filter(function (p) {
        return p.category.toLowerCase() === category.toLowerCase();
      });
    }

    if (search) {
      list = list.filter(function (p) {
        return p.name.toLowerCase().indexOf(search) !== -1 ||
          p.sku.toLowerCase().indexOf(search) !== -1 ||
          p.hsn.indexOf(search) !== -1;
      });
    }

    res.json(list);
  } catch (err) {
    next(err);
  }
});

router.get('/coupons', function (req, res) {
  res.json(coupons.listActive());
});

module.exports = router;
