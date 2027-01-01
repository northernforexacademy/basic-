const crypto = require('node:crypto');
const { promisify } = require('node:util');
const scrypt = promisify(crypto.scrypt);

const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const sha = (v) => crypto.createHash('sha256').update(v).digest('hex');

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
}
async function checkPassword(password, stored) {
  const [salt, key] = stored.split(':');
  const test = await scrypt(password, Buffer.from(salt, 'hex'), 64);
  return crypto.timingSafeEqual(test, Buffer.from(key, 'hex'));
}

function createAuth({ db, secure, now = Date.now }) {
  const cookie = (value, maxAge) =>
    `sid=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
  const token = (req) => /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.cookie || '')?.[1];
  return {
    async signIn(res, userId) {
      const value = crypto.randomBytes(32).toString('hex');
      await db.query('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?,?,?)',
        [sha(value), userId, now() + SESSION_MS]);
      res.setHeader('Set-Cookie', cookie(value, SESSION_MS / 1000));
    },
    async signOut(req, res) {
      if (token(req)) await db.query('DELETE FROM sessions WHERE token_hash = ?', [sha(token(req))]);
      res.setHeader('Set-Cookie', cookie('', 0));
    },
    async currentUser(req) {
      if (!token(req)) return null;
      const [user] = await db.query(
        'SELECT u.id, u.name, u.email FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?',
        [sha(token(req)), now()]);
      return user || null;
    },
  };
}
module.exports = { createAuth, hashPassword, checkPassword };
