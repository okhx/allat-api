import { DatabaseSync } from 'node:sqlite'
import { resolve } from 'node:path'
import pg from 'pg'
import { attachDatabasePool } from '@vercel/functions'

function openSQLite(dataDir) {
  const db = new DatabaseSync(resolve(dataDir, 'allat.sqlite'))
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password TEXT NOT NULL, role TEXT NOT NULL, created INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS invites (
      id TEXT PRIMARY KEY, hash TEXT NOT NULL UNIQUE, hint TEXT NOT NULL, label TEXT NOT NULL,
      created INTEGER NOT NULL, expires INTEGER NOT NULL, redeemed_by TEXT REFERENCES users(id), revoked INTEGER
    );
    CREATE TABLE IF NOT EXISTS api_keys (
      id TEXT PRIMARY KEY, hash TEXT NOT NULL UNIQUE, hint TEXT NOT NULL, label TEXT NOT NULL,
      user_id TEXT NOT NULL REFERENCES users(id), created INTEGER NOT NULL, last_used INTEGER
    );
    CREATE TABLE IF NOT EXISTS providers (
      id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, url TEXT NOT NULL,
      secret TEXT NOT NULL, synced INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS models (
      id TEXT PRIMARY KEY, provider_id TEXT NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
      upstream_id TEXT NOT NULL, metadata TEXT NOT NULL, overrides TEXT NOT NULL DEFAULT '{}',
      active INTEGER NOT NULL DEFAULT 1,
      UNIQUE (provider_id, upstream_id)
    );
    CREATE TABLE IF NOT EXISTS model_aliases (
      model_id TEXT PRIMARY KEY REFERENCES models(id) ON DELETE CASCADE,
      public_id TEXT NOT NULL UNIQUE
    );
    CREATE TABLE IF NOT EXISTS model_speed (
      model_id TEXT PRIMARY KEY REFERENCES models(id) ON DELETE CASCADE,
      tokens_per_second REAL NOT NULL,
      samples INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS wallet_entries (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      amount INTEGER NOT NULL,
      label TEXT NOT NULL,
      created INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS wallet_entries_by_user ON wallet_entries (user_id, created);

    CREATE TABLE IF NOT EXISTS wallet_holds (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      amount INTEGER NOT NULL CHECK (amount > 0),
      expires INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS wallet_holds_by_user ON wallet_holds (user_id, expires);

    CREATE TABLE IF NOT EXISTS topups (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      amount INTEGER NOT NULL CHECK (amount > 0),
      provider_id TEXT UNIQUE,
      status TEXT NOT NULL DEFAULT 'creating',
      payment TEXT NOT NULL DEFAULT '{}',
      created INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS topups_by_user ON topups (user_id, created);

    CREATE TABLE IF NOT EXISTS payment_events (
      id TEXT PRIMARY KEY
    );

    CREATE TABLE IF NOT EXISTS model_probes (
      model_id TEXT PRIMARY KEY REFERENCES models(id) ON DELETE CASCADE,
      attempted INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS workspace_settings (
      name TEXT PRIMARY KEY,
      value INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS promo_codes (
      id TEXT PRIMARY KEY,
      hash TEXT NOT NULL UNIQUE,
      hint TEXT NOT NULL,
      label TEXT NOT NULL,
      amount INTEGER NOT NULL CHECK (amount > 0),
      max_uses INTEGER NOT NULL CHECK (max_uses > 0),
      uses INTEGER NOT NULL DEFAULT 0 CHECK (uses >= 0 AND uses <= max_uses),
      revoked INTEGER NOT NULL DEFAULT 0,
      created INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS promo_redemptions (
      promo_id TEXT NOT NULL REFERENCES promo_codes(id),
      user_id TEXT NOT NULL REFERENCES users(id),
      PRIMARY KEY (promo_id, user_id)
    );
  `)

  const queries = {
    get: (sql, ...values) => db.prepare(sql).get(...values),
    all: (sql, ...values) => db.prepare(sql).all(...values),
    run: (sql, ...values) => db.prepare(sql).run(...values).changes
  }

  // Transactions may yield between statements. Queue other SQLite work until they finish.
  let tail = Promise.resolve()
  function enqueue(work) {
    const result = tail.then(work)
    tail = result.catch(() => {})
    return result
  }

  return {
    get: (...args) => enqueue(() => queries.get(...args)),
    all: (...args) => enqueue(() => queries.all(...args)),
    run: (...args) => enqueue(() => queries.run(...args)),
    transaction: (_scope, work) => enqueue(async () => {
      db.exec('BEGIN IMMEDIATE')
      try {
        const result = await work(queries)
        db.exec('COMMIT')
        return result
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    })
  }
}

function postgresQueries(connection) {
  function query(sql, values) {
    // Shared application statements use ? for placeholders and bind all user data.
    let index = 0
    return connection.query(sql.replace(/\?/g, () => '$' + ++index), values)
  }
  return {
    get: async (sql, ...values) => (await query(sql, values)).rows[0],
    all: async (sql, ...values) => (await query(sql, values)).rows,
    run: async (sql, ...values) => (await query(sql, values)).rowCount
  }
}

function openPostgres(connectionString, vercel) {
  const pool = new pg.Pool({
    connectionString,
    max: 3,
    idleTimeoutMillis: 5000,
    connectionTimeoutMillis: 15000,
    types: {
      // BIGINT columns in this schema store epoch milliseconds or counts.
      getTypeParser: (oid, format) => oid === pg.types.builtins.INT8 && format !== 'binary'
        ? Number
        : pg.types.getTypeParser(oid, format)
    }
  })
  if (vercel) attachDatabasePool(pool)
  pool.on('error', error => console.error('Idle Postgres connection closed', error.code || error.name))

  return {
    ...postgresQueries(pool),
    async transaction(scope, work) {
      const client = await pool.connect()
      let releaseError
      try {
        await client.query('BEGIN')
        await client.query("SELECT pg_advisory_xact_lock(hashtext('allat'), hashtext($1))", [scope])
        const result = await work(postgresQueries(client))
        await client.query('COMMIT')
        return result
      } catch (error) {
        try { await client.query('ROLLBACK') } catch (rollbackError) { releaseError = rollbackError }
        throw error
      } finally {
        client.release(releaseError)
      }
    }
  }
}

export function openDatabase({ dataDir, connectionString, vercel }) {
  return connectionString ? openPostgres(connectionString, vercel) : openSQLite(dataDir)
}
