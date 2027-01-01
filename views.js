const { formatDate } = require('./payments');

const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const studentId = (id) => `NFA-${String(id).padStart(5, '0')}`;
const refParam = (r) => encodeURIComponent(r);

const logoutForm = `<form method="post" action="/logout"><button class="link">Log out</button></form>`;

function layout(title, user, body) {
  const menu = user
    ? `<a href="/dashboard">Dashboard</a><a href="/dashboard#modules">My Lessons</a><a href="/dashboard#payments">Check Payment</a><a href="/guide">How to Register</a>${logoutForm}`
    : `<a href="/">Home</a><a href="/register">New Student</a><a href="/login">Student Login</a><a href="/login">Check Payment</a><a href="/guide">How to Register</a>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#041565">
<title>${esc(title)} | Northern Forex Academy Portal</title><link rel="icon" href="/favicon.png"><link rel="stylesheet" href="/style.css"></head><body>
<header class="masthead"><div class="wrap identity"><a class="mark" href="/" aria-label="Home"><img src="/mark-white.png" alt="" width="110"></a><div><p class="academy">Northern Forex Academy</p><p class="tagline">Student Portal &middot; Forex Basic Learning Platform</p></div></div></header>
<nav class="menubar" aria-label="Main"><div class="wrap">${menu}</div></nav>
<main>${body}</main>
<footer><div class="wrap"><p><strong>Risk warning:</strong> Forex trading carries a high risk of loss, and you can lose all the money you trade. Lessons are for education only and are not financial advice.</p>
<p>&copy; ${new Date().getFullYear()} Northern Forex Academy. All rights reserved.</p></div></footer>
</body></html>`;
}

const titleBar = (title, sub = '') => `<div class="titlebar"><div class="wrap"><h1>${esc(title)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}</div></div>`;
const panel = (heading, body, id = '') => `<section class="panel"${id ? ` id="${id}"` : ''}><h2>${heading}</h2><div class="panel-body">${body}</div></section>`;

const sidebar = () => `<aside class="sidebar"><h2>Student Menu</h2>
<a href="/dashboard">Dashboard</a><a href="/dashboard#modules">My Lessons</a><a href="/dashboard#payments">Payment History</a><a href="/dashboard#notices">Notifications</a><a href="/guide">Registration Guide</a>${logoutForm}</aside>`;
const portal = (content) => `<div class="wrap portal">${sidebar()}<div class="content">${content}</div></div>`;

const subscribeCard = (user, label = 'SUBSCRIBE NOW') => `
<section class="panel checkout"><div class="panel-body">
  <p class="eyebrow">NORTHERN FOREX ACADEMY</p>
  <h3>Forex Basic Learning Subscription</h3>
  <p class="price">₦500 <span>/ 30 Days</span></p>
  ${user
    ? `<form method="post" action="/subscribe"><button class="button">${label}</button></form>`
    : `<a class="button" href="/register">${label}</a>`}
  <p class="small">Secure payment by Paystack. One-time payment, no automatic renewal.</p>
</div></section>`;

const moduleTable = (lessons, unlocked) => `<div class="scroll"><table><tr><th>Code</th><th>Module</th><th>Status</th></tr>${lessons.map((l) => `
<tr><td>FXB ${String(l.id).padStart(2, '0')}</td>
<td><strong>${unlocked ? `<a href="/lessons/${l.id}">${esc(l.title)}</a>` : esc(l.title)}</strong><br><span class="small">${esc(l.summary)}</span></td>
<td><span class="tag${unlocked ? ' on' : ''}">${unlocked ? 'Open' : 'Locked'}</span></td></tr>`).join('')}</table></div>`;

const loginFields = (email = '') => `<label>Email<input type="email" name="email" required maxlength="190" autocomplete="email" value="${esc(email)}"></label>
<label>Password<input type="password" name="password" required maxlength="200" autocomplete="current-password"></label>
<button class="button">Log in</button>`;

const steps = `<ol class="guide">
<li><strong>Create your account.</strong> Choose “New Student” and enter your full name, email and a password.</li>
<li><strong>Log in.</strong> Your dashboard shows your student ID and subscription status.</li>
<li><strong>Subscribe.</strong> Click “SUBSCRIBE NOW” and pay ₦500 on Paystack’s checkout page.</li>
<li><strong>Wait for confirmation.</strong> Access opens once Paystack verifies the payment.</li>
<li><strong>Start learning.</strong> Open any module from “My Lessons” for 30 days.</li></ol>
<p class="notice">If a payment shows as pending, do not pay again. Open “Payment History” and choose “Check again”.</p>`;

module.exports = {
  home: (user, lessons) => layout('Home', user, `
${titleBar('Welcome to the Student Portal', 'Learn the basics of forex before you risk your money.')}
<div class="wrap columns">
<div>
<div class="tiles">
<a href="/register"><strong>New Student</strong><span>Create your account</span></a>
<a href="${user ? '/dashboard' : '/login'}"><strong>Returning Student</strong><span>Continue learning</span></a>
<a href="${user ? '/dashboard#payments' : '/login'}"><strong>Check Payment</strong><span>View status and receipts</span></a>
<a href="/guide"><strong>How to Register</strong><span>Step-by-step guide</span></a></div>
${panel('Forex Basic Modules', moduleTable(lessons, false))}
</div>
<div>
${user ? '' : panel('Student Login', `<form method="post" action="/login">${loginFields()}</form><p class="small">New here? <a href="/register">Create an account</a></p>`)}
${subscribeCard(user)}
</div></div>`),

  guide: (user) => layout('How to Register', user, `${titleBar('Registration Procedure', 'Follow these steps to start learning.')}
<div class="wrap page">${panel('Student registration steps', steps)}</div>`),

  authForm: (mode, error, values = {}) => {
    const register = mode === 'register';
    return layout(register ? 'Register' : 'Log in', null, `${titleBar(register ? 'New Student Registration' : 'Student Login')}
<div class="wrap page narrow">${panel(register ? 'Create your account' : 'Log in to your account', `
${error ? `<p class="error" role="alert">${esc(error)}</p>` : ''}
<form method="post" action="/${mode}">
${register ? `<label>Full name<input name="name" required maxlength="100" autocomplete="name" value="${esc(values.name || '')}"></label>
<label>Email<input type="email" name="email" required maxlength="190" autocomplete="email" value="${esc(values.email || '')}"></label>
<label>Password (at least 8 characters)<input type="password" name="password" required minlength="8" maxlength="200" autocomplete="new-password"></label>
<button class="button">Create account</button>` : loginFields(values.email)}</form>`)}</div>`);
  },

  dashboard: (user, lessons, expiresAt, active, notices, payments) => layout('Dashboard', user, `
${titleBar('Student Dashboard', `Welcome, ${user.name}`)}
${portal(`
<div class="stats">
<div><span>Subscription</span><strong>${active ? 'Active' : expiresAt ? 'Expired' : 'Not subscribed'}</strong></div>
<div><span>Modules open</span><strong>${active ? lessons.length : 0} of ${lessons.length}</strong></div>
<div><span>${active || !expiresAt ? 'Expires' : 'Expired on'}</span><strong>${expiresAt ? formatDate(expiresAt) : 'Not yet'}</strong></div></div>
${panel('Student Profile', `<dl><dt>Full name</dt><dd>${esc(user.name)}</dd><dt>Student ID</dt><dd>${studentId(user.id)}</dd><dt>Email</dt><dd>${esc(user.email)}</dd></dl>`)}
${active ? '' : subscribeCard(user)}
${panel('My Lessons', moduleTable(lessons, active), 'modules')}
${active ? `<details><summary>Renew early (adds 30 days to your current time)</summary>${subscribeCard(user, 'RENEW NOW')}</details>` : ''}
${panel('Payment History', payments.length ? `<div class="scroll"><table class="history"><tr><th>Date</th><th>Reference</th><th>Status</th><th>Action</th></tr>${payments.map((p) => `
<tr><td>${formatDate(Number(p.created_at))}</td><td class="ref">${esc(p.reference)}</td><td>${esc(p.status)}</td>
<td>${p.status === 'success' ? `<a href="/receipt?reference=${refParam(p.reference)}">Receipt</a>` : `<a href="/payment/callback?reference=${refParam(p.reference)}">Check again</a>`}</td></tr>`).join('')}</table></div>` : '<p>No payments yet.</p>', 'payments')}
${panel('Notifications', notices.length ? `<ul class="notices">${notices.map((n) => `<li>${esc(n.message)}</li>`).join('')}</ul>` : '<p>No notifications yet.</p>', 'notices')}`)}`),

  receipt: (user, p) => layout('Payment Receipt', user, `${titleBar('Payment Receipt')}
<div class="wrap page narrow">${panel('Northern Forex Academy', `<img class="receipt-logo" src="/mark-navy.png" alt="" width="120"><dl>
<dt>Student</dt><dd>${esc(user.name)}</dd><dt>Student ID</dt><dd>${studentId(user.id)}</dd>
<dt>Description</dt><dd>Forex Basic Learning Subscription (30 days)</dd>
<dt>Amount paid</dt><dd>₦${(Number(p.paid_amount) / 100).toLocaleString('en-NG')}</dd>
<dt>Date confirmed</dt><dd>${formatDate(Number(p.updated_at))}</dd>
<dt>Reference</dt><dd class="ref">${esc(p.reference)}</dd><dt>Status</dt><dd>Successful</dd></dl>
<p class="small">To save or print, use your browser’s Print option.</p>`)}</div>`),

  lesson: (user, l) => layout(l.title, user, `${titleBar(l.title, `Module FXB ${String(l.id).padStart(2, '0')}`)}
${portal(`<article class="panel"><div class="panel-body lesson">${l.body.map((p) => `<p>${esc(p)}</p>`).join('')}
<p><a href="/dashboard#modules">← All modules</a></p></div></article>`)}`),

  success: (user) => layout('Payment successful', user, `<div class="wrap page narrow"><section class="panel center"><div class="panel-body">
<h1>PAYMENT SUCCESSFUL!</h1><p>Welcome to Northern Forex Academy.</p>
<p>Your subscription has been activated successfully. You now have access to all Forex Basic learning modules.</p>
<a class="button" href="${user ? '/dashboard' : '/login'}">START LEARNING</a></div></section></div>`),

  message: (user, title, text, reference) => layout(title, user, `<div class="wrap page narrow"><section class="panel center"><div class="panel-body">
<h1>${esc(title)}</h1><p>${esc(text)}</p>
${reference ? `<a class="button" href="/payment/callback?reference=${refParam(reference)}">Check payment again</a>` : ''}
<p><a href="/dashboard">Go to your dashboard</a></p></div></section></div>`),
};
