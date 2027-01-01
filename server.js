const { loadConfig } = require('./config');
const { createDb } = require('./db');
const { createPaystack } = require('./paystack');
const { createMailer } = require('./mailer');
const { createApp } = require('./app');

const config = loadConfig();
const db = createDb(config.databaseUrl);
const app = createApp({ config, db, paystack: createPaystack(config), mailer: createMailer(config) });
app.listen(config.port, () => {
  const mode = config.secretKey.startsWith('sk_live_') ? 'LIVE' : 'TEST';
  console.log(`Northern Forex Academy running on port ${config.port} (Paystack ${mode} mode)`);
});
