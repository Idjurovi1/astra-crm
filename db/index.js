const { Pool } = require('pg');

// Hosted databases (e.g. Render) give one DATABASE_URL; locally the standard PG* variables are used (see .env.example).
// DB_SCHEMA lets the app live in its own schema, so it can share one database with another app.
const schema = process.env.DB_SCHEMA;
if (schema && !/^[a-z_][a-z0-9_]*$/.test(schema)) throw new Error('DB_SCHEMA must be a simple lowercase name');
const config = {
  ...(process.env.DATABASE_URL ? { connectionString: process.env.DATABASE_URL } : {}),
  ...(schema ? { options: `-c search_path=${schema}` } : {}),
};
const pool = new Pool(config);

module.exports = {
  pool,
  schema,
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
