# Northern Forex Academy: Forex Basic Learning Platform

₦500 for 30 days, paid through Paystack. Node.js 22.13+ and MySQL 8.

## Setup
1. `npm install`
2. Create an empty MySQL database.
3. Copy `.env.example` to `.env` and fill it in. Use **test** keys first.
4. `npm run db:setup`
5. `npm start`, then open the APP_URL address.

Use exactly the APP_URL address in the browser. Forms sent from any other address are blocked.

## Paystack dashboard
- **Webhook URL** (set it for test mode, and again for live mode):
  `https://YOUR-DOMAIN/webhooks/paystack`
  Paystack cannot reach `localhost`, so test webhooks on a hosted copy.
- **Webhook signing secret**: if offered, generate it and put it in
  `PAYSTACK_WEBHOOK_SECRET`. Otherwise leave that empty; the secret key is used.
- **Transaction charges**: you (the merchant) must bear them. If charges are passed
  to the customer, the amount will not be exactly ₦500 and payments will be
  held as `flagged`.
- **Payment channels**: enable the ones you want students to see.

## Test-mode checklist (do this with your own test keys before launch)
- [ ] Successful payment: success screen, lessons open, notice on dashboard
- [ ] Failed / declined payment: no access
- [ ] Pending payment: "Payment pending", no access, activates after success
- [ ] Webhook delivered (check the delivery log on Paystack): still one subscription
- [ ] Close the browser right after paying: the webhook still activates
- [ ] Renewal: 30 days are added
- [ ] Expiry: in MySQL, `UPDATE subscriptions SET expires_at = 0 WHERE user_id = ?;`
      (test database only) and confirm lessons lock

`npm test` checks the same rules, plus wrong amounts and duplicates, against a
stand-in Paystack and database. It does not replace the checklist.

## Going live
Serve over HTTPS, replace the test keys with live keys, set the live webhook URL
and signing secret, set TRUST_PROXY to match your host, restart, and make one
real ₦500 payment yourself.

## Running it
- `npm run reconcile` re-checks unfinished payments from the last 3 days. Run it
  hourly if your host supports scheduled jobs.
- Expiry needs no job: access is checked against the expiry time on every request.
- `flagged` payments need a manual check in the Paystack dashboard.
- Refunds do not remove access automatically. Delete that payment's row in
  `subscriptions` if you refund someone.
- Lessons are in `src/lessons.js`. Review them and add your own.

## Not included yet
Password reset, email address verification, and an admin panel.
