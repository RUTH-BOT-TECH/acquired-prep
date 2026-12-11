'use strict';

/**
 * Store factory.
 *   STORAGE_DRIVER=sqlite   → better-sqlite3 file (default; required by spec)
 *   STORAGE_DRIVER=postgres → pg (for Vercel + Neon/Supabase)
 *   STORAGE_DRIVER=json     → JSON file (last-resort fallback, e.g. read-only FS)
 *
 * If the requested driver cannot initialise, we degrade gracefully instead of
 * taking the whole API down — students should never see a blank bot.
 */
const config = require('../config');

let instance = null;

function driverLabel(store) {
  return store.constructor.name.replace('Store', '').toLowerCase();
}

async function build() {
  const wanted = config.storageDriver;

  if (wanted === 'postgres' && config.databaseUrl) {
    const PgStore = require('./pgStore');
    return new PgStore(config.databaseUrl).init();
  }

  if (wanted === 'json') {
    const JsonStore = require('./jsonStore');
    return new JsonStore(config.dbDir).init();
  }

  // default → sqlite
  const SqliteStore = require('./sqliteStore');
  if (!SqliteStore.isAvailable()) {
    console.warn('[store] better-sqlite3 unavailable → falling back to JSON store');
    const JsonStore = require('./jsonStore');
    return new JsonStore(config.dbDir).init();
  }
  return new SqliteStore(config.dbDir).init();
}

async function getStore() {
  if (instance) return instance;
  try {
    instance = await build();
  } catch (err) {
    // Silently degrading to the JSON file store in production would mean
    // students create accounts against a throwaway file — every signup would
    // vanish. If someone explicitly asked for a real database, fail loudly.
    if (config.storageDriver === 'postgres') {
      console.error(`[store] FATAL: postgres unreachable → ${err.message}`);
      throw new Error(
        `Database unavailable: ${err.message}. ` +
          'Check DATABASE_URL (use the Supabase pooler on port 6543 for serverless).'
      );
    }
    console.error(`[store] ${config.storageDriver} failed (${err.message}) → JSON fallback`);
    const JsonStore = require('./jsonStore');
    instance = await new JsonStore(config.dbDir).init();
  }
  console.log(`[store] using ${driverLabel(instance)} driver`);
  return instance;
}

module.exports = { getStore };
