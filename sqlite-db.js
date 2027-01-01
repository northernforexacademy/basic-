// Test-only stand-in for MySQL, built from the same schema.sql.
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

function createTestDb() {
  const raw = new DatabaseSync(':memory:');
  const schema = fs.readFileSync(path.join(__dirname, '..', 'schema.sql'), 'utf8')
    .replace(/INT AUTO_INCREMENT PRIMARY KEY/g, 'INTEGER PRIMARY KEY AUTOINCREMENT')
    .replace(/^\s*INDEX \(.*\),\n/gm, '')
    .replace(/ENGINE=InnoDB/g, '');
  raw.exec('PRAGMA foreign_keys = ON;' + schema);
  const query = async (sql, params = []) => {
    const stmt = raw.prepare(sql.replace(/ FOR UPDATE/g, ''));
    if (/^\s*select/i.test(sql)) return stmt.all(...params);
    const r = stmt.run(...params);
    return { insertId: Number(r.lastInsertRowid), affectedRows: Number(r.changes) };
  };
  let queue = Promise.resolve(); // one transaction at a time, like the row locks
  const tx = (fn) => {
    const next = queue.then(async () => {
      raw.exec('BEGIN');
      try { const r = await fn(query); raw.exec('COMMIT'); return r; }
      catch (e) { raw.exec('ROLLBACK'); throw e; }
    });
    queue = next.catch(() => {});
    return next;
  };
  return { query, tx };
}
module.exports = { createTestDb };
