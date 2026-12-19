var express = require('express');
var auth = require('../lib/auth');
var router = express.Router();

router.post('/auth/login', async function (req, res, next) {
  try {
    var body = req.body || {};
    if (typeof body.email !== 'string' || typeof body.password !== 'string' || body.email.length > 254 || body.password.length > 1024) {
      return res.status(400).json({ error: 'Email and password are required' });
    }
    var user = await auth.login(body.email, body.password, res);
    if (!user) return res.status(401).json({ error: 'Invalid email or password' });
    res.json({ user: user });
  } catch (err) { next(err); }
});

router.post('/auth/logout', async function (req, res, next) {
  try { await auth.logout(req, res); res.sendStatus(204); } catch (err) { next(err); }
});

router.get('/auth/me', auth.requireAuth, function (req, res) { res.json({ user: req.user }); });

module.exports = router;
