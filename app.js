const path = require('node:path');
const express = require('express');
const views = require('./views');
const lessons = require('./lessons');
const { createAuth, hashPassword, checkPassword } = require('./auth');
const { createPayments } = require('./payments');
const { validSignature } = require('./paystack');

function limiter(max, windowMs) {
  const hits = new Map();
  setInterval(() => hits.clear(), windowMs).unref();
  return (req, res, next) => {
    const key = `${req.ip}:${req.path}`;
    hits.set(key, (hits.get(key) || 0) + 1);
    if (hits.get(key) > max) return res.status(429).send('Too many attempts. Please wait and try again.');
    next();
  };
}

function createApp({ config, db, paystack, mailer, now = Date.now }) {
  const app = express();
  const auth = createAuth({ db, secure: config.appUrl.startsWith('https://'), now });
  const payments = createPayments({ db, paystack, mailer, appUrl: config.appUrl, now });
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);

  app.use((req, res, next) => {
    res.set({
      'Content-Security-Policy': "default-src 'self'; form-action 'self' https://checkout.paystack.com; frame-ancestors 'none'; base-uri 'none'",
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
    });
    if (config.appUrl.startsWith('https://')) res.set('Strict-Transport-Security', 'max-age=31536000');
    next();
  });

  // Webhook comes first: it needs the raw bytes and has no session or Origin.
  app.post('/webhooks/paystack', express.raw({ type: '*/*', limit: '200kb' }), async (req, res) => {
    if (!Buffer.isBuffer(req.body) || !validSignature(req.body, req.headers, config, now())) {
      return res.sendStatus(401);
    }
    let event;
    try { event = JSON.parse(req.body.toString('utf8')); } catch { return res.sendStatus(400); }
    try {
      if (event.event === 'charge.success' && typeof event.data?.reference === 'string') {
        await payments.fulfil(event.data.reference);
      }
      res.sendStatus(200);
    } catch (e) {
      console.error('Webhook processing failed:', e.message);
      res.sendStatus(500); // Paystack will retry
    }
  });

  app.use(express.static(path.join(__dirname, '..', 'public')));
  app.use(express.urlencoded({ extended: false, limit: '10kb' }));

  // Blocks cross-site form submissions (CSRF).
  app.use((req, res, next) => {
    if (req.method === 'POST' && req.headers.origin !== config.appUrl) {
      return res.status(403).send('Request blocked. Open the site at its official address and try again.');
    }
    next();
  });

  app.use(async (req, res, next) => {
    req.user = await auth.currentUser(req);
    res.set('Cache-Control', 'no-store');
    next();
  });

  const needUser = (req, res, next) => (req.user ? next() : res.redirect(303, '/login'));
  const needSubscription = async (req, res, next) =>
    (await payments.isActive(req.user.id)) ? next() : res.redirect(303, '/dashboard');
  const authLimit = limiter(10, 15 * 60 * 1000);

  app.get('/', (req, res) => res.send(views.home(req.user, lessons)));
  app.get('/guide', (req, res) => res.send(views.guide(req.user)));
  app.get('/register', (req, res) => res.send(views.authForm('register')));
  app.get('/login', (req, res) => res.send(views.authForm('login')));

  app.post('/register', authLimit, async (req, res) => {
    const name = String(req.body?.name || '').trim().slice(0, 100);
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const fail = (msg) => res.status(400).send(views.authForm('register', msg, { name, email }));
    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 190) return fail('Enter your name and a valid email.');
    if (password.length < 8 || password.length > 200) return fail('Password must be at least 8 characters.');
    const [existing] = await db.query('SELECT id FROM users WHERE email = ?', [email]);
    if (existing) return fail('That email is already registered. Please log in.');
    const result = await db.query('INSERT INTO users (name, email, password_hash, created_at) VALUES (?,?,?,?)',
      [name, email, await hashPassword(password), now()]);
    await auth.signIn(res, result.insertId);
    res.redirect(303, '/dashboard');
  });

  app.post('/login', authLimit, async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '').slice(0, 200);
    const [user] = await db.query('SELECT * FROM users WHERE email = ?', [email]);
    if (!user || !(await checkPassword(password, user.password_hash))) {
      return res.status(401).send(views.authForm('login', 'Wrong email or password.', { email }));
    }
    await auth.signIn(res, user.id);
    res.redirect(303, '/dashboard');
  });

  app.post('/logout', async (req, res) => { await auth.signOut(req, res); res.redirect(303, '/'); });

  app.get('/dashboard', needUser, async (req, res) => {
    const id = req.user.id;
    const expiresAt = await payments.expiryFor(id);
    const notices = await db.query('SELECT message FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 5', [id]);
    const history = await db.query('SELECT reference, status, created_at FROM payments WHERE user_id = ? ORDER BY created_at DESC LIMIT 10', [id]);
    res.send(views.dashboard(req.user, lessons, expiresAt, expiresAt > now(), notices, history));
  });

  // Secure payment initialization. Price and student come from the server only.
  app.post('/subscribe', needUser, limiter(8, 10 * 60 * 1000), async (req, res) => {
    try {
      const { url } = await payments.start(req.user);
      res.redirect(303, url);
    } catch (e) {
      console.error('Initialization failed:', e.message);
      res.status(502).send(views.message(req.user, 'Checkout unavailable', 'We could not reach Paystack. You have not been charged. Please try again.'));
    }
  });

  app.get('/payment/callback', limiter(30, 10 * 60 * 1000), async (req, res) => {
    const reference = String(req.query.reference || '');
    const show = (code, title, text, again) => res.status(code).send(views.message(req.user, title, text, again && reference));
    if (!/^NFA-[a-f0-9]{32}$/.test(reference)) return show(404, 'Payment not found', 'This payment reference is not recognised.');
    let outcome;
    try {
      outcome = await payments.fulfil(reference);
    } catch (e) {
      console.error('Verification failed:', e.message);
      return show(502, 'Still checking', 'We could not confirm your payment yet. Do not pay again; check again shortly.', true);
    }
    // A logged-in student never sees another student's payment result.
    if (outcome.result === 'unknown' || (req.user && outcome.payment.user_id !== req.user.id)) {
      return show(404, 'Payment not found', 'This payment reference is not recognised.');
    }
    switch (outcome.result) {
      case 'success': return res.send(views.success(req.user));
      case 'pending': return show(200, 'Payment pending', 'Paystack has not confirmed this payment yet. Do not pay again; check again shortly.', true);
      case 'flagged': return show(200, 'Payment needs review', `We received a payment that does not match this subscription. Contact the academy with reference ${reference}.`);
      default: return show(200, 'Payment not completed', 'No subscription was activated. You can try again from your dashboard.', true);
    }
  });

  app.get('/receipt', needUser, async (req, res) => {
    const [payment] = await db.query(
      "SELECT reference, paid_amount, updated_at FROM payments WHERE reference = ? AND user_id = ? AND status = 'success'",
      [String(req.query.reference || ''), req.user.id]);
    if (!payment) return res.status(404).send(views.message(req.user, 'Receipt not found', 'There is no successful payment with that reference.'));
    res.send(views.receipt(req.user, payment));
  });

  app.get('/lessons/:id', needUser, needSubscription, (req, res) => {
    const lesson = lessons.find((l) => String(l.id) === req.params.id);
    if (!lesson) return res.status(404).send(views.message(req.user, 'Lesson not found', 'That module does not exist.'));
    res.send(views.lesson(req.user, lesson));
  });

  app.use((req, res) => res.status(404).send(views.message(req.user, 'Page not found', 'Check the address and try again.')));
  app.use((err, req, res, next) => {
    console.error(err);
    res.status(err.status || 500).send('Something went wrong. Please try again.');
  });
  return app;
}
module.exports = { createApp };
