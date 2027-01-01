const crypto = require('node:crypto');
const { PRICE_KOBO, CURRENCY, DURATION_MS } = require('./config');

const OPEN = ['pending', 'ongoing', 'processing', 'queued'];

function createPayments({ db, paystack, mailer, appUrl, now = Date.now }) {
  async function start(user) {
    const reference = `NFA-${crypto.randomBytes(16).toString('hex')}`;
    const t = now();
    await db.query(
      'INSERT INTO payments (user_id, reference, amount, currency, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?)',
      [user.id, reference, PRICE_KOBO, CURRENCY, 'initialized', t, t]
    );
    const data = await paystack.initialize({
      email: user.email,
      amount: PRICE_KOBO,
      currency: CURRENCY,
      reference,
      callback_url: `${appUrl}/payment/callback`,
      metadata: { student_id: user.id },
    });
    const url = new URL(data.authorization_url);
    if (url.protocol !== 'https:' || url.hostname !== 'checkout.paystack.com') {
      throw new Error('Unexpected checkout address');
    }
    return { reference, url: url.href };
  }

  // The ONLY place a subscription is created. Used by the callback page,
  // the webhook and the reconcile script. Safe to call any number of times.
  async function fulfil(reference) {
    const [payment] = await db.query('SELECT * FROM payments WHERE reference = ?', [reference]);
    if (!payment) return { result: 'unknown' };
    if (payment.status === 'success') return { result: 'success', payment, repeat: true };

    const data = await paystack.verify(reference);   // never trust the browser or webhook body

    const outcome = await db.tx(async (q) => {
      // Lock the student, then the payment, so concurrent calls queue up.
      const [user] = await q('SELECT * FROM users WHERE id = ? FOR UPDATE', [payment.user_id]);
      const [row] = await q('SELECT * FROM payments WHERE id = ? FOR UPDATE', [payment.id]);
      if (row.status === 'success') return { result: 'success', payment: row, repeat: true };

      const t = now();
      const record = async (status, note) => {
        await q(
          'UPDATE payments SET status=?, note=?, paid_amount=?, paid_currency=?, channel=?, paystack_id=?, updated_at=? WHERE id=?',
          [status, note, data.amount ?? null, data.currency ?? null, data.channel ?? null,
            data.id != null ? String(data.id) : null, t, row.id]
        );
        return { result: status, payment: { ...row, status } };
      };

      if (data.status !== 'success') {
        if (OPEN.includes(data.status)) return record('pending', null);
        const status = ['failed', 'abandoned', 'reversed'].includes(data.status) ? data.status : 'pending';
        return record(status, null);
      }

      const problems = [];
      if (data.reference !== row.reference) problems.push('reference');
      if (data.amount !== PRICE_KOBO) problems.push('amount');
      if (data.currency !== CURRENCY) problems.push('currency');
      if (String(data.customer?.email).toLowerCase() !== user.email) problems.push('email');
      const studentId = data.metadata?.student_id;
      if (studentId != null && Number(studentId) !== row.user_id) problems.push('student');
      if (problems.length) return record('flagged', `Mismatch: ${problems.join(', ')}`);

      // Renewal: new days are added after any time the student still has.
      const [latest] = await q('SELECT MAX(expires_at) AS e FROM subscriptions WHERE user_id = ?', [row.user_id]);
      const startsAt = Math.max(t, Number(latest?.e || 0));
      const expiresAt = startsAt + DURATION_MS;
      await q('INSERT INTO subscriptions (user_id, payment_id, starts_at, expires_at) VALUES (?,?,?,?)',
        [row.user_id, row.id, startsAt, expiresAt]);
      const message = `Payment of ₦500 confirmed. Your Forex Basic subscription is active until ${formatDate(expiresAt)}. Reference: ${row.reference}`;
      await q('INSERT INTO notifications (user_id, message, created_at) VALUES (?,?,?)', [row.user_id, message, t]);
      const saved = await record('success', null);
      return { ...saved, email: { to: user.email, message } };
    });

    // Sent after the database commit; an email failure never blocks access.
    if (outcome.email) {
      Promise.resolve(mailer.send(outcome.email.to, 'Payment confirmed: Northern Forex Academy', outcome.email.message))
        .catch((e) => console.error('Email failed:', e.message));
    }
    return outcome;
  }

  async function expiryFor(userId) {
    const [row] = await db.query('SELECT MAX(expires_at) AS e FROM subscriptions WHERE user_id = ?', [userId]);
    return Number(row?.e || 0);
  }

  return { start, fulfil, expiryFor, isActive: async (id) => (await expiryFor(id)) > now() };
}

const formatDate = (ms) =>
  new Intl.DateTimeFormat('en-NG', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Africa/Lagos' }).format(ms);

module.exports = { createPayments, formatDate };
