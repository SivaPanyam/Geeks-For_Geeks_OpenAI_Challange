var test = require('node:test');
var assert = require('node:assert/strict');
var escapeHtml = require('../public/js/escape-html');
var app = require('../server');

test('escapeHtml neutralizes script tags, attributes, and quotes', function () {
  assert.equal(escapeHtml('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');
  assert.equal(escapeHtml('" onmouseover="alert(1)\' &'), '&quot; onmouseover=&quot;alert(1)&#39; &amp;');
});

test('HTTP responses include security headers', async function () {
  var server = await new Promise(function (resolve) {
    var listener = app.listen(0, '127.0.0.1', function () { resolve(listener); });
  });
  try {
    var response = await fetch('http://127.0.0.1:' + server.address().port + '/');
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(response.headers.get('x-frame-options'), 'DENY');
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
    assert.match(response.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  } finally {
    await new Promise(function (resolve) { server.close(resolve); });
  }
});
