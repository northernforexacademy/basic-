const { test } = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { createApp } = require('../src/app');
const { createPaystack } = require('../src/paystack');
const { createTestDb } = require('./sqlite-db');

const DAY = 86400000;
const config = { secretKey: 'sk_test_unit', webhookSecret: 'whsec_unit', appUrl: 'http://app.test', trustProxy: 0 };
const sign = (key, data) => crypto.createHmac('sha512', key).update(data).digest('hex');

// The Paystack API is faked here ONLY to test our rules. The app has no simulation mode.
async function setup(t) {
  const clock = { now: Date.now() };
  const remote = new Map();
  const mail = [];
  const calls = [];
  const fetchFn = async (url, opts) => {
    calls.push({ url, opts });
    const reply = (data) => ({ ok: true, status: 200, json: async () => ({ status: true, data }) });
    if (url.endsWith('/transaction/initialize')) {
      const p = JSON.parse(opts.body);
      remote.set(p.reference, { id: 1, status: 'abandoned', reference: p.reference, amount: p.amount,
        currency: p.currency, channel: 'card', customer: { email: p.email }, metadata: p.metadata });
      return reply({ authorization_url: 'https://checkout.paystack.com/abc', reference: p.reference });
    }
    return reply(remote.get(url.split('/').pop()));
  };
  const db = createTestDb();
  const app = createApp({ config, db, paystack: createPaystack({ secretKey: config.secretKey, fetchFn }),
    mailer: { send: async (...a) => mail.push(a) }, now: () => clock.now });
  const server = app.listen(0);
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;

  const request = (path, { cookie, form, method, headers = {}, body } = {}) => fetch(base + path, {
    redirect: 'manual',
    method: method || (form || body ? 'POST' : 'GET'),
    headers: { ...(cookie && { cookie }), ...(form && { origin: config.appUrl }), ...headers },
    body: form ? new URLSearchParams(form) : body,
  });
  async function student(email = 'ada@example.com') {
    const res = await request('/register', { form: { name: 'Ada', email, password: 'password123' } });
    assert.equal(res.status, 303);
    return res.headers.get('set-cookie').split(';')[0];
  }
  async function subscribe(cookie, changes) {
    const res = await request('/subscribe', { cookie, form: {} });
    assert.equal(res.status, 303);
    assert.equal(res.headers.get('location'), 'https://checkout.paystack.com/abc');
    const reference = [...remote.keys()].pop();
    Object.assign(remote.get(reference), changes);
    return reference;
  }
  const callback = async (cookie, ref) => (await request(`/payment/callback?reference=${ref}`, { cookie })).text();
  const webhook = (ref, headers) => {
    const body = JSON.stringify({ event: 'charge.success', data: { reference: ref } });
    return request('/webhooks/paystack', { body, headers: { 'content-type': 'application/json',
      ...(headers ? headers(body) : { 'x-paystack-signature': sign(config.secretKey, body) }) } });
  };
  const canRead = async (cookie) => (await request('/lessons/1', { cookie })).status === 200;
  const subs = () => db.query('SELECT * FROM subscriptions ORDER BY id');
  return { clock, remote, mail, calls, db, request, student, subscribe, callback, webhook, canRead, subs };
}

test('successful payment activates 30 days and notifies', async (t) => {
  const s = await setup(t);
  const c = await s.student();
  assert.equal(await s.canRead(c), false);
  const ref = await s.subscribe(c, { status: 'success' });
  assert.match(ref, /^NFA-[a-f0-9]{32}$/);
  assert.equal(JSON.parse(s.calls[0].opts.body).amount, 50000);
  assert.match(await s.callback(c, ref), /PAYMENT SUCCESSFUL!/);
  assert.equal(await s.canRead(c), true);
  const [sub] = await s.subs();
  assert.equal(sub.expires_at - sub.starts_at, 30 * DAY);
  assert.equal(s.mail.length, 1);
});

for (const [name, changes, shown, stored] of [
  ['failed', { status: 'failed' }, /Payment not completed/, 'failed'],
  ['abandoned', { status: 'abandoned' }, /Payment not completed/, 'abandoned'],
  ['pending', { status: 'pending' }, /Payment pending/, 'pending'],
  ['amount too low', { status: 'success', amount: 100 }, /needs review/, 'flagged'],
  ['amount too high', { status: 'success', amount: 60000 }, /needs review/, 'flagged'],
  ['wrong currency', { status: 'success', currency: 'USD' }, /needs review/, 'flagged'],
  ['wrong customer', { status: 'success', customer: { email: 'x@y.com' } }, /needs review/, 'flagged'],
]) {
  test(`${name} payment gives no access`, async (t) => {
    const s = await setup(t);
    const c = await s.student();
    const ref = await s.subscribe(c, changes);
    assert.match(await s.callback(c, ref), shown);
    assert.equal((await s.subs()).length, 0);
    assert.equal(await s.canRead(c), false);
    assert.equal((await s.db.query('SELECT status FROM payments'))[0].status, stored);
  });
}

test('pending payment activates when it later succeeds', async (t) => {
  const s = await setup(t);
  const c = await s.student();
  const ref = await s.subscribe(c, { status: 'pending' });
  await s.callback(c, ref);
  s.remote.get(ref).status = 'success';
  assert.equal((await s.webhook(ref)).status, 200);
  assert.equal(await s.canRead(c), true);
});

test('duplicate and simultaneous notifications create one subscription', async (t) => {
  const s = await setup(t);
  const c = await s.student();
  const ref = await s.subscribe(c, { status: 'success' });
  await Promise.all([s.webhook(ref), s.webhook(ref), s.callback(c, ref), s.webhook(ref)]);
  await s.webhook(ref);
  assert.equal((await s.subs()).length, 1);
  assert.equal(s.mail.length, 1);
});

test('webhook signatures: both schemes accepted, forged and stale rejected', async (t) => {
  const s = await setup(t);
  const c = await s.student();
  const ref = await s.subscribe(c, { status: 'success' });
  const newer = (ageSeconds) => (body) => {
    const ts = Math.floor(s.clock.now / 1000) - ageSeconds;
    return { 'paystack-signature': `t=${ts},v1=whk_1:${sign(config.webhookSecret, `${ts}.${body}`)}` };
  };
  assert.equal((await s.webhook(ref, () => ({}))).status, 401);
  assert.equal((await s.webhook(ref, () => ({ 'x-paystack-signature': sign('wrong', 'x') }))).status, 401);
  assert.equal((await s.webhook(ref, newer(900))).status, 401);
  assert.equal((await s.subs()).length, 0);
  assert.equal((await s.webhook(ref, newer(0))).status, 200);
  assert.equal((await s.subs()).length, 1);
});

test('expiry removes access and renewal restores or extends it', async (t) => {
  const s = await setup(t);
  let c = await s.student();
  const pay = async () => s.callback(c, await s.subscribe(c, { status: 'success' }));
  const login = async () => {
    const r = await s.request('/login', { form: { email: 'ada@example.com', password: 'password123' } });
    c = r.headers.get('set-cookie').split(';')[0];
  };
  await pay();
  await pay(); // early renewal
  const [first, second] = await s.subs();
  assert.equal(second.starts_at, first.expires_at);
  s.clock.now = second.expires_at - 1000;
  await login();
  assert.equal(await s.canRead(c), true);
  s.clock.now = second.expires_at + 1;
  assert.equal(await s.canRead(c), false);
  await pay(); // renewal after expiry
  assert.equal(await s.canRead(c), true);
  assert.equal((await s.subs())[2].starts_at, s.clock.now);
});

test('unauthorised access is blocked', async (t) => {
  const s = await setup(t);
  const ada = await s.student();
  const bola = await s.student('bola@example.com');
  assert.equal((await s.request('/lessons/1')).headers.get('location'), '/login');
  const ref = await s.subscribe(ada, { status: 'success' });
  assert.match(await s.callback(bola, ref), /Payment not found/);
  assert.equal(await s.canRead(bola), false);
  assert.match(await s.callback(ada, `NFA-${'0'.repeat(32)}`), /Payment not found/);
  const receipt = (cookie) => s.request(`/receipt?reference=${ref}`, { cookie });
  assert.equal((await receipt(bola)).status, 404);
  await s.callback(ada, ref);
  assert.equal((await receipt(ada)).status, 200);
  assert.equal((await receipt(bola)).status, 404);
  const crossSite = await s.request('/subscribe', { cookie: ada, method: 'POST', headers: { origin: 'https://evil.test' } });
  assert.equal(crossSite.status, 403);
});
