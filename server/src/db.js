import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS notes (
  id         TEXT PRIMARY KEY,
  title      TEXT NOT NULL,
  content    TEXT NOT NULL DEFAULT '',
  pinned     INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_notes_live
  ON notes (deleted_at, pinned DESC, updated_at DESC);
`;

/**
 * Opens (and migrates) the SQLite database.
 * Pass ':memory:' in tests so every run starts from a clean slate.
 */
export function createDb(file = process.env.DB_FILE || 'data/notes.db') {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });

  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.exec(SCHEMA);

  return db;
}
