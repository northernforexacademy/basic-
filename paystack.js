const crypto = require('node:crypto');

function createPaystack({ secretKey, fetchFn = fetch }) {
  async function call(path, body) {
    const res = await fetchFn(`https://api.paystack.co${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${secretKey}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(10000),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json || json.status !== true) {
      throw new Error(`Paystack request failed (${res.status}): ${json?.message || 'no message'}`);
    }
    return json.data;
  }
  return {
    // No "channels" field: checkout offers every channel enabled on your dashboard.
    initialize: (payload) => call('/transaction/initialize', payload),
    verify: (reference) => call(`/transaction/verify/${encodeURIComponent(reference)}`),
  };
}

const hmac = (key, data) => crypto.createHmac('sha512', key).update(data).digest('hex');
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

// Accepts the newer Paystack-Signature (signing secret) and the older
// x-paystack-signature (secret key).
function validSignature(rawBody, headers, { secretKey, webhookSecret }, now = Date.now()) {
  const newer = headers['paystack-signature'];
  if (newer && webhookSecret) {
    const parts = newer.split(',').map((p) => p.trim());
    const t = parts.find((p) => p.startsWith('t='))?.slice(2);
    if (t && Math.abs(now / 1000 - Number(t)) <= 300) {
      const expected = hmac(webhookSecret, Buffer.concat([Buffer.from(`${t}.`), rawBody]));
      const ok = parts
        .filter((p) => p.startsWith('v1='))
        .some((p) => same(expected, p.slice(p.lastIndexOf(':') + 1)));
      if (ok) return true;
    }
  }
  const older = headers['x-paystack-signature'];
  return Boolean(older) && same(hmac(secretKey, rawBody), older);
}
module.exports = { createPaystack, validSignature };
