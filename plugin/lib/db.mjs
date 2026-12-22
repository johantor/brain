// brain.db: one SQLite file on this machine, written by every session's prompt hook at once.
// WAL and a busy timeout let concurrent writers wait instead of failing. It holds sessions (to
// tie a lesson to its project), reflection asks, and lesson changes for /brain:undo; never a
// prompt's text. A database from before 1.0.0 keeps its older tables, unused. Schema: CLAUDE.md.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { brainDir } from './paths.mjs';

export const DAY = 86_400_000;
export const KEEP_DAYS = 90;
// Well under the hook's 5 s timeout: a locked database must end in errors.log, not in
// Claude Code's "hook timed out" notice.
export const BUSY_MS = 2000;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS sessions (sid TEXT PRIMARY KEY, cwd TEXT, started INTEGER, last INTEGER);
CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY, sid TEXT NOT NULL, ts INTEGER NOT NULL, kind TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS events_sid ON events (sid, kind);
-- Every change to a lesson, with what it replaced, so /brain:undo can reverse the latest.
CREATE TABLE IF NOT EXISTS changes (
  id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, lesson INTEGER NOT NULL, action TEXT NOT NULL,
  before TEXT, undone INTEGER NOT NULL DEFAULT 0);
`;

export function dbFile() {
  return path.join(brainDir(), 'brain.db');
}

// Private to the user, also when the directory or the file already existed with wider modes.
// The umask covers the -wal and -shm files SQLite adds.
export function openDb(file = dbFile()) {
  process.umask(0o077);
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  fs.chmodSync(path.dirname(file), 0o700);
  if (fs.existsSync(file)) fs.chmodSync(file, 0o600);
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA busy_timeout = ${BUSY_MS}; PRAGMA journal_mode = WAL;`);
  db.exec(SCHEMA);
  return db;
}

// Runs fn in one write transaction.
export function tx(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const out = fn();
    db.exec('COMMIT');
    return out;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// Drops sessions and asks past the retention window.
export function prune(db, now = Date.now()) {
  const cutoff = now - KEEP_DAYS * DAY;
  tx(db, () => {
    db.prepare('DELETE FROM events WHERE ts < ?').run(cutoff);
    db.prepare('DELETE FROM sessions WHERE coalesce(last, started, 0) < ?').run(cutoff);
  });
}
