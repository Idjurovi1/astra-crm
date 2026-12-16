const { Pool } = require('pg');

// Hosted databases (e.g. Render) give one DATABASE_URL; locally the standard PG* variables are used (see .env.example)
const pool = process.env.DATABASE_URL ? new Pool({ connectionString: process.env.DATABASE_URL }) : new Pool();

module.exports = {
  pool,
  query: (text, params) => pool.query(text, params),
  // Run several queries in one transaction: BEGIN ... COMMIT, or ROLLBACK on any error
  async transaction(callback) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await callback(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  },
};
