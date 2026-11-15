// Run: node --test scripts/test-assistant-signup.cjs (uses the app's existing jsdom).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'marketing-site/start/index.html'), 'utf8');
const phone = fs.readFileSync(path.join(root, 'marketing-site/early-access/phone.js'), 'utf8').replace(/export /g, '');
const script = fs.readFileSync(path.join(root, 'marketing-site/start/page.js'), 'utf8').replace(/^import .*;\n/, '');

function page(fetch) {
  const dom = new JSDOM(html, { url: 'https://stashai.co.uk/start', runScripts: 'outside-only' });
  dom.window.fetch = fetch;
  dom.window.AbortSignal = AbortSignal;
  // jsdom does not implement RadioNodeList.value's setter on every supported version.
  dom.window.eval(`(() => { ${phone}\n${script} })()`);
  const d = dom.window.document;
  const set = (id, value) => { d.getElementById(id).value = value; };
  set('name', 'Sam'); set('phone', '07700 900123'); set('email', 'sam@example.test');
  d.getElementById('consent').checked = true;
  return { dom, d, set, submit: async () => {
    d.getElementById('signup').dispatchEvent(new dom.window.Event('submit', { cancelable: true }));
    await new Promise((r) => setImmediate(r));
  } };
}
const result = (over = {}) => ({ ok: true, textFirst: 'Text Stash first.', chat: { href: 'https://wa.me/447700900000?text=Hi', to: '+447700900000' }, ...over });
const response = (body, status = 200) => ({ ok: status === 200, status, json: async () => body });

test('GB signup sends only approved fields; one next action and no payment', async () => {
  let sent;
  const p = page(async (url, options) => { sent = { url: String(url), options }; return response(result()); });
  await p.submit();
  assert.equal(sent.url, 'https://stash-assistant-production.up.railway.app/api/signup');
  assert.deepEqual(JSON.parse(sent.options.body), { name: 'Sam', email: 'sam@example.test', phone: '+447700900123', country: 'GB', app: 'whatsapp', consent: true });
  assert.equal(sent.options.credentials, 'omit');
  assert.equal(p.d.getElementById('signup').hidden, true);
  assert.equal(p.d.getElementById('done-chat').hidden, false);
  assert.match(p.d.getElementById('price').textContent, /£4.99/);
  p.dom.window.close();
});

test('NG phone, price and country are preserved; unsupported bank countries absent', async () => {
  let body;
  const p = page(async (_, o) => { body = JSON.parse(o.body); return response(result()); });
  p.set('country', 'NG');
  p.d.getElementById('country').dispatchEvent(new p.dom.window.Event('change'));
  p.set('phone', '0803 123 4567');
  await p.submit();
  assert.equal(body.phone, '+2348031234567');
  assert.equal(body.country, 'NG');
  assert.match(p.d.getElementById('price').textContent, /₦6,000/);
  assert.deepEqual([...p.d.getElementById('country').options].map((o) => o.value), ['GB', 'NG']);
  p.dom.window.close();
});

test('missing consent and mismatched phone prevent any request', async () => {
  let calls = 0;
  const p = page(async () => { calls++; });
  p.d.getElementById('consent').checked = false;
  await p.submit();
  assert.match(p.d.getElementById('consent-error').textContent, /Tick/);
  p.d.getElementById('consent').checked = true;
  p.set('phone', '+2348031234567');
  await p.submit();
  assert.match(p.d.getElementById('phone-error').textContent, /country/);
  assert.equal(calls, 0);
  p.dom.window.close();
});

test('offline and rate limits keep draft and allow retry', async () => {
  let mode = 'offline';
  const p = page(async () => { if (mode === 'offline') throw new p.dom.window.TypeError('offline'); return response({}, 429); });
  await p.submit();
  assert.match(p.d.getElementById('form-error').textContent, /connection/);
  assert.equal(p.d.getElementById('name').value, 'Sam');
  assert.equal(p.d.getElementById('submit').disabled, false);
  mode = 'rate';
  await p.submit();
  assert.match(p.d.getElementById('form-error').textContent, /hour/);
  p.dom.window.close();
});

test('one request while pending; beta note is plain text and dangerous chat links are hidden', async () => {
  let resolve, calls = 0;
  const p = page(() => { calls++; return new Promise((r) => { resolve = r; }); });
  await p.submit(); await p.submit();
  assert.equal(calls, 1);
  assert.equal(p.d.getElementById('submit').disabled, true);
  resolve(response(result({ beta: '<img src=x onerror=alert(1)>', chat: { href: 'javascript:alert(1)' } })));
  await new Promise((r) => setImmediate(r));
  assert.equal(p.d.getElementById('done-chat').hidden, true);
  assert.equal(p.d.getElementById('done-line').querySelector('img'), null);
  assert.match(p.d.getElementById('done-line').textContent, /<img/);
  p.dom.window.close();
});

test('holding mode leads to the paid waitlist instead of inviting a chat', async () => {
  const p = page(async () => response(result({ holding: true, waitlist: 'https://stashai.co.uk/early-access', beta: 'Stash is not open yet.' })));
  await p.submit();
  assert.equal(p.d.getElementById('done-title').textContent, 'Stash is opening soon.');
  assert.equal(p.d.getElementById('done-chat-label').textContent, 'Join the waitlist');
  assert.equal(p.d.getElementById('done-chat').href, 'https://stashai.co.uk/early-access');
  assert.equal(p.d.getElementById('done-to').hidden, true);
  p.dom.window.close();
});
