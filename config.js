const PRICE_KOBO = 50000;               // ₦500
const CURRENCY = 'NGN';
const DURATION_MS = 30 * 24 * 60 * 60 * 1000;

function loadConfig(env = process.env) {
  for (const key of ['PAYSTACK_SECRET_KEY', 'DATABASE_URL', 'APP_URL']) {
    if (!env[key]) throw new Error(`Missing environment variable ${key}`);
  }
  if (!/^sk_(test|live)_/.test(env.PAYSTACK_SECRET_KEY)) {
    throw new Error('PAYSTACK_SECRET_KEY must start with sk_test_ or sk_live_');
  }
  const appUrl = new URL(env.APP_URL).origin;
  if (env.PAYSTACK_SECRET_KEY.startsWith('sk_live_') && !appUrl.startsWith('https://')) {
    throw new Error('Live mode requires an https APP_URL');
  }
  return {
    secretKey: env.PAYSTACK_SECRET_KEY,
    webhookSecret: env.PAYSTACK_WEBHOOK_SECRET || '',
    databaseUrl: env.DATABASE_URL,
    appUrl,
    port: Number(env.PORT) || 3000,
    trustProxy: Number(env.TRUST_PROXY) || 0,
    emailApiKey: env.EMAIL_API_KEY || '',
    emailFrom: env.EMAIL_FROM || '',
  };
}
module.exports = { loadConfig, PRICE_KOBO, CURRENCY, DURATION_MS };
