// SQLite database using Node's built-in driver (node:sqlite). No third-party packages.

import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  email       TEXT NOT NULL UNIQUE,
  name        TEXT NOT NULL DEFAULT '',
  pw_hash     TEXT NOT NULL,
  pw_salt     TEXT NOT NULL,
  created_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash  TEXT PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf        TEXT NOT NULL,
  created_at  INTEGER NOT NULL,
  last_seen   INTEGER NOT NULL,
  expires_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS user_data (
  user_id     INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  json        TEXT NOT NULL,
  updated_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS reports (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  listing_id  TEXT NOT NULL,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason      TEXT NOT NULL,
  created_at  INTEGER NOT NULL,
  UNIQUE (listing_id, user_id)
);

CREATE TABLE IF NOT EXISTS feedback (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  rating      TEXT NOT NULL,
  comment     TEXT NOT NULL DEFAULT '',
  created_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS listing_status (
  listing_id  TEXT PRIMARY KEY,
  status      TEXT NOT NULL CHECK (status IN ('active', 'paused')),
  note        TEXT NOT NULL DEFAULT '',
  updated_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  updated_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS viewings (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  listing_id  TEXT NOT NULL,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slot_date   TEXT NOT NULL,
  slot_time   TEXT NOT NULL,
  mode        TEXT NOT NULL CHECK (mode IN ('in-person', 'video')),
  message     TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL CHECK (status IN ('requested', 'confirmed', 'declined', 'cancelled')),
  admin_note  TEXT NOT NULL DEFAULT '',
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS viewings_listing ON viewings(listing_id, slot_date, slot_time);
CREATE INDEX IF NOT EXISTS viewings_user ON viewings(user_id);

-- Properties added from the admin page. seq never reuses numbers, so a deleted home's id
-- (nm-201, nm-202...) is never given to a different home.
CREATE TABLE IF NOT EXISTS custom_listings (
  seq         INTEGER PRIMARY KEY AUTOINCREMENT,
  id          TEXT NOT NULL UNIQUE,
  json        TEXT NOT NULL,
  photo       BLOB,
  photo_type  TEXT,
  created_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS login_attempts (
  key         TEXT PRIMARY KEY,
  count       INTEGER NOT NULL,
  lock_until  INTEGER NOT NULL DEFAULT 0
);
`;

export function openDb(file) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(SCHEMA);
  // Migration: admin flag on users (added after the first release).
  const cols = db.prepare('PRAGMA table_info(users)').all().map((c) => c.name);
  if (!cols.includes('is_admin')) db.exec('ALTER TABLE users ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0');
  // Migration: design rating and renter group on feedback (added after the DTI pitch feedback).
  const fcols = db.prepare('PRAGMA table_info(feedback)').all().map((c) => c.name);
  if (!fcols.includes('design')) db.exec("ALTER TABLE feedback ADD COLUMN design TEXT NOT NULL DEFAULT ''");
  if (!fcols.includes('segment')) db.exec("ALTER TABLE feedback ADD COLUMN segment TEXT NOT NULL DEFAULT ''");
  return db;
}
