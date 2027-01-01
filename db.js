const mysql = require('mysql2/promise');

function createDb(url) {
  const pool = mysql.createPool({ uri: url, connectionLimit: 10 });
  const run = (c) => async (sql, params = []) => (await c.execute(sql, params))[0];
  return {
    query: run(pool),
    async tx(fn) {
      const conn = await pool.getConnection();
      try {
        await conn.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
        await conn.beginTransaction();
        const result = await fn(run(conn));
        await conn.commit();
        return result;
      } catch (e) {
        await conn.rollback();
        throw e;
      } finally {
        conn.release();
      }
    },
    close: () => pool.end(),
  };
}
module.exports = { createDb };
