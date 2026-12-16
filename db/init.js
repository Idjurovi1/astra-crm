// Creates the tables on the first start (e.g. a fresh Render database), so no manual psql step is needed
const fs = require('fs');
const path = require('path');
const db = require('./index');

async function initDatabase() {
  if (db.schema) await db.query(`CREATE SCHEMA IF NOT EXISTS ${db.schema}`);
  const { rows } = await db.query("SELECT to_regclass('users') AS t");
  if (rows[0].t) return false;
  console.log('Empty database: creating tables');
  await db.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
  const seed = path.join(__dirname, 'seed.sql');
  if (fs.existsSync(seed)) await db.query(fs.readFileSync(seed, 'utf8'));
  return true;
}

module.exports = initDatabase;
