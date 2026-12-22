// UserPromptSubmit, in the foreground: records the session (its id, folder and times, so
// propose.mjs can tie a lesson to it) and, when the prompt states a rule for later, asks
// Claude to consider a lesson. The prompt's text is never stored. No model runs here.
import fs from 'node:fs';
import { openDb, prune, tx } from './db.mjs';
import { readConfig } from './config.mjs';
import { isMain } from './paths.mjs';
import { decide } from './reflect.mjs';
import { logError } from './load.mjs';

const UPSERT_SESSION = `
  INSERT INTO sessions (sid, cwd, started, last) VALUES (?, ?, ?, ?)
  ON CONFLICT(sid) DO UPDATE SET
    cwd = coalesce(sessions.cwd, excluded.cwd),
    started = min(coalesce(sessions.started, excluded.started), excluded.started),
    last = max(coalesce(sessions.last, 0), excluded.last)`;

// Records one prompt payload; returns the context to add, or null.
export function record(db, p, { enabled = true, now = Date.now() } = {}) {
  if (!p || typeof p !== 'object' || typeof p.session_id !== 'string' || p.hook_event_name !== 'UserPromptSubmit') return null;
  const sid = p.session_id;
  return tx(db, () => {
    db.prepare(UPSERT_SESSION).run(sid, typeof p.cwd === 'string' ? p.cwd : null, now, now);
    const asked = db.prepare("SELECT count(*) AS n FROM events WHERE sid = ? AND kind = 'reflect'").get(sid).n;
    const context = decide(p.prompt, { enabled, asked, sid });
    if (context) db.prepare("INSERT INTO events (sid, ts, kind) VALUES (?, ?, 'reflect')").run(sid, now);
    return context;
  });
}

export function main() {
  let payload;
  try {
    payload = JSON.parse(fs.readFileSync(0, 'utf8'));
  } catch {
    return; // Not a hook payload: nothing to record, and not brain's fault.
  }
  let db;
  try {
    db = openDb();
    const context = record(db, payload, { enabled: readConfig().learn });
    prune(db);
    // additionalContext: Claude reads it with the prompt and goes on (#3, "Reflect").
    if (context) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: context } }));
  } catch (err) {
    logError(err);
  } finally {
    db?.close();
  }
}

if (isMain(process.argv[1], import.meta.url)) main();
