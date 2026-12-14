-- Skema SQLite untuk demo lokal (Bun). Target produksi: db/schema/ (PostgreSQL).
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS posyandus (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'real' CHECK (kind IN ('real', 'demo')),
  name TEXT NOT NULL,
  village TEXT,
  puskesmas_name TEXT,
  timezone TEXT NOT NULL DEFAULT 'Asia/Jakarta',
  scan_config TEXT NOT NULL DEFAULT '{}',
  message_templates TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  posyandu_id TEXT NOT NULL REFERENCES posyandus(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('BIDAN','KADER')),
  display_name TEXT NOT NULL,
  username TEXT NOT NULL,
  email TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0,
  password_hash TEXT NOT NULL,
  must_change_password INTEGER NOT NULL DEFAULT 0,
  phone_pseudonym TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (posyandu_id, username)
);

-- Index email unik dibuat di migrasi db.ts (setelah kolom email ada di DB lama).

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_expires ON sessions(user_id, expires_at);

-- Throttle auth persisten (kunci = SHA-256 identifier+IP; tanpa data mentah).
CREATE TABLE IF NOT EXISTS login_attempts (
  key_hash TEXT PRIMARY KEY,
  failures INTEGER NOT NULL,
  first_at_ms INTEGER NOT NULL,
  locked_until_ms INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS kader_assignments (
  id TEXT PRIMARY KEY,
  posyandu_id TEXT NOT NULL REFERENCES posyandus(id) ON DELETE CASCADE,
  kader_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rt_rw TEXT NOT NULL,
  dasawisma TEXT,
  is_primary INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (posyandu_id, kader_user_id, rt_rw, dasawisma)
);

