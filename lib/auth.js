var crypto = require('node:crypto');
var promisify = require('node:util').promisify;
var scrypt = promisify(crypto.scrypt);
var store = require('./postgres-store')(process.env.DATABASE_URL);
var cookieName = 'shopledger_session';
var maxAge = 8 * 60 * 60;

function cookieOptions() {
  return { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/' };
}

function tokenFromRequest(req) {
  var cookies = (req.headers.cookie || '').split(';');
  for (var i = 0; i < cookies.length; i++) {
    var part = cookies[i].trim();
    if (part.indexOf(cookieName + '=') === 0) return part.slice(cookieName.length + 1);
  }
  return '';
}

function digest(token) { return crypto.createHash('sha256').update(token).digest('hex'); }

async function verifyPassword(password, stored) {
  var parts = String(stored || '').split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt' || !/^[0-9a-f]{32}$/.test(parts[1]) || !/^[0-9a-f]{128}$/.test(parts[2])) return false;
  var expected = Buffer.from(parts[2], 'hex');
  var actual = await scrypt(password, parts[1], expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

async function login(email, password, res) {
  var result = await store.query('SELECT id, email, role, password_hash, active FROM users WHERE email = $1', [email.trim().toLowerCase()]);
  var user = result.rows[0];
  var valid = await verifyPassword(password, user ? user.password_hash : 'scrypt:00000000000000000000000000000000:' + '0'.repeat(128));
  if (!user || !user.active || !valid) return null;
  var token = crypto.randomBytes(32).toString('hex');
  await store.query("INSERT INTO sessions (id, user_id, expires_at) VALUES ($1, $2, now() + ($3 * interval '1 second'))", [digest(token), user.id, maxAge]);
  res.cookie(cookieName, token, Object.assign(cookieOptions(), { maxAge: maxAge * 1000 }));
  return { id: Number(user.id), email: user.email, role: user.role };
}

async function currentUser(req) {
  var token = tokenFromRequest(req);
  if (!/^[0-9a-f]{64}$/.test(token)) return null;
  var result = await store.query('SELECT u.id, u.email, u.role FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = $1 AND s.expires_at > now() AND u.active = true', [digest(token)]);
  var user = result.rows[0];
  return user ? { id: Number(user.id), email: user.email, role: user.role } : null;
}

async function logout(req, res) {
  var token = tokenFromRequest(req);
  if (/^[0-9a-f]{64}$/.test(token)) await store.query('DELETE FROM sessions WHERE id = $1', [digest(token)]);
  res.clearCookie(cookieName, cookieOptions());
}

async function requireAuth(req, res, next) {
  try {
    req.user = await currentUser(req);
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });
    next();
  } catch (err) { next(err); }
}

function requireRole() {
  var roles = Array.prototype.slice.call(arguments);
  return function (req, res, next) {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });
    if (roles.indexOf(req.user.role) === -1) return res.status(403).json({ error: 'Forbidden' });
    next();
  };
}

module.exports = { login: login, logout: logout, currentUser: currentUser, requireAuth: requireAuth, requireRole: requireRole };
