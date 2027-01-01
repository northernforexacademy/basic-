// Re-checks unfinished payments from the last 3 days (in case a webhook was missed).
const { loadConfig } = require('../src/config');
const { createDb } = require('../src/db');
const { createPaystack } = require('../src/paystack');
const { createMailer } = require('../src/mailer');
const { createPayments } = require('../src/payments');

(async () => {
  const config = loadConfig();
  const db = createDb(config.databaseUrl);
  const payments = createPayments({ db, paystack: createPaystack(config), mailer: createMailer(config), appUrl: config.appUrl });
  const rows = await db.query(
    "SELECT reference FROM payments WHERE status IN ('initialized','pending','abandoned','failed') AND created_at > ?",
    [Date.now() - 3 * 24 * 60 * 60 * 1000]);
  for (const { reference } of rows) {
    try { console.log(reference, (await payments.fulfil(reference)).result); }
    catch (e) { console.error(reference, e.message); }
  }
  await new Promise((r) => setTimeout(r, 2000)); // let emails finish
  await db.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
