-- Run in the Neon SQL Editor on the database Allat will use.
BEGIN;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  password TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'member')),
  created BIGINT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS users_username_unique ON users (lower(username));
CREATE UNIQUE INDEX IF NOT EXISTS users_first_admin ON users (role) WHERE role = 'admin';

CREATE TABLE IF NOT EXISTS sessions (
  hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  expires BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS sessions_expiration ON sessions (expires);

CREATE TABLE IF NOT EXISTS invites (
  id TEXT PRIMARY KEY,
  hash TEXT NOT NULL UNIQUE,
  hint TEXT NOT NULL,
  label TEXT NOT NULL,
  created BIGINT NOT NULL,
  expires BIGINT NOT NULL,
  redeemed_by TEXT REFERENCES users(id),
  revoked BIGINT
);

CREATE TABLE IF NOT EXISTS api_keys (
  id TEXT PRIMARY KEY,
  hash TEXT NOT NULL UNIQUE,
  hint TEXT NOT NULL,
  label TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id),
  created BIGINT NOT NULL,
  last_used BIGINT
);

CREATE INDEX IF NOT EXISTS api_keys_by_user ON api_keys (user_id, created DESC);

CREATE TABLE IF NOT EXISTS providers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  secret TEXT NOT NULL,
  synced BIGINT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS providers_name_unique ON providers (lower(name));

CREATE TABLE IF NOT EXISTS models (
  id TEXT PRIMARY KEY,
  provider_id TEXT NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
  upstream_id TEXT NOT NULL,
  metadata TEXT NOT NULL,
  overrides TEXT NOT NULL DEFAULT '{}',
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  UNIQUE (provider_id, upstream_id)
);

CREATE TABLE IF NOT EXISTS model_aliases (
  model_id TEXT PRIMARY KEY REFERENCES models(id) ON DELETE CASCADE,
  public_id TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS model_speed (
  model_id TEXT PRIMARY KEY REFERENCES models(id) ON DELETE CASCADE,
  tokens_per_second DOUBLE PRECISION NOT NULL,
  samples INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS rate_limits (
  bucket_key TEXT PRIMARY KEY,
  hits INTEGER NOT NULL,
  expires BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS rate_limits_expiration ON rate_limits (expires);


CREATE TABLE IF NOT EXISTS wallet_entries (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  amount BIGINT NOT NULL,
  label TEXT NOT NULL,
  created BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS wallet_entries_by_user ON wallet_entries (user_id, created);

CREATE TABLE IF NOT EXISTS wallet_holds (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  amount BIGINT NOT NULL CHECK (amount > 0),
  expires BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS wallet_holds_by_user ON wallet_holds (user_id, expires);

CREATE TABLE IF NOT EXISTS topups (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  amount BIGINT NOT NULL CHECK (amount > 0),
  provider_id TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'creating',
  payment TEXT NOT NULL DEFAULT '{}',
  created BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS topups_by_user ON topups (user_id, created);

CREATE TABLE IF NOT EXISTS payment_events (
  id TEXT PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS model_probes (
  model_id TEXT PRIMARY KEY REFERENCES models(id) ON DELETE CASCADE,
  attempted BIGINT NOT NULL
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
  amount BIGINT NOT NULL CHECK (amount > 0),
  max_uses INTEGER NOT NULL CHECK (max_uses > 0),
  uses INTEGER NOT NULL DEFAULT 0 CHECK (uses >= 0 AND uses <= max_uses),
  revoked INTEGER NOT NULL DEFAULT 0,
  created BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS promo_redemptions (
  promo_id TEXT NOT NULL REFERENCES promo_codes(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  PRIMARY KEY (promo_id, user_id)
);

COMMIT;
