
const { Pool } = require('pg');
const fs = require('node:fs');
const path = require('node:path');

function createPostgresDatabase(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) {
    throw new Error('DATABASE_URL is required for PostgreSQL');
  }

  // Explicitly preserve secure certificate verification.
  const secureConnectionString = connectionString.replace(
    /([?&])sslmode=require\b/i,
    '$1sslmode=verify-full'
  );

  const pool = new Pool({
    connectionString: secureConnectionString,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
  });

  pool.databaseType = 'postgres';

  return pool;
}

async function initializePostgresDatabase(pool) {
  const schemaPath = path.join(__dirname, 'postgresSchema.sql');

  const schema = fs
    .readFileSync(schemaPath, 'utf8')
    .replace(/^\uFEFF/, '');

  await pool.query(schema);
}

module.exports = {
  createPostgresDatabase,
  initializePostgresDatabase,
};
