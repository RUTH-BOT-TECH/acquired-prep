'use strict';

/**
 * Dump every application table of a Postgres database into one JSON object.
 * Covers the `public` schema (Acquired Prep) and the `app` schema (Acquired
 * School); Supabase-internal schemas (auth/storage/…) are left alone because
 * the apps do not own them.
 */
const { Client } = require('pg');

const IDENT = /^[A-Za-z0-9_]+$/;

async function dumpDatabase(connectionString) {
  const client = new Client({ connectionString, ssl: { rejectUnauthorized: false } });
  await client.connect();
  try {
    const t = await client.query(
      `SELECT table_schema, table_name FROM information_schema.tables
        WHERE table_schema IN ('public','app') AND table_type = 'BASE TABLE'
        ORDER BY table_schema, table_name`
    );
    const data = {};
    let rows = 0;
    let tables = 0;
    for (const { table_schema: schema, table_name: name } of t.rows) {
      if (!IDENT.test(schema) || !IDENT.test(name)) continue;
      const r = await client.query(`SELECT * FROM "${schema}"."${name}"`);
      data[`${schema}.${name}`] = r.rows;
      rows += r.rowCount;
      tables += 1;
    }
    return { tables, rows, data };
  } finally {
    await client.end();
  }
}

module.exports = { dumpDatabase };
