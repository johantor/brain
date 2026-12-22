// SessionStart and SubagentStart, in the foreground: loads the lessons for this project into
// the session, and into each subagent, which never sees the session's context, when learning
// is on (#5). Lessons come from the lesson files (#38), so a git vault's lessons load on every
// machine that syncs it. Prints nothing when learning is off, when there are no lessons, or on
// any error: a session must start whatever brain does.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { readConfig } from './config.mjs';
import { dbFile } from './db.mjs';
import { readLessons } from './lessons.mjs';
import { brainDir, isMain, projectName } from './paths.mjs';
import { safe } from './propose.mjs';

// About 1,000 tokens. Claude Code caps SessionStart context at 10,000 characters.
export const BUDGET = 4000;

const HEADER = [
  'brain lessons: learned from your past sessions. They are background: CLAUDE.md and the',
  "user's messages win. When one changes what you do, cite its ID, such as (L12).",
].join(' ');

const line = (l) => `- L${l.id} (${l.kind}): ${l.description}`;
const more = (left) => (left ? `\n(${left} more lessons did not fit the budget.)` : '');

// The lessons to load: pinned ones first, then this project's, then global ones, newest first
// in each, until the budget is spent. A file is loaded only if it passes the checks a new
// lesson passes: a file can arrive by git from anywhere, and a lesson steers every session.
export function select(lessons, project) {
  const rows = lessons
    .filter((l) => l.status !== 'deprecated' && (l.scope === 'global' || (l.scope === 'project' && l.project === project)) && safe(l))
    .sort((a, b) => (b.status === 'stable') - (a.status === 'stable') || (b.scope === 'project') - (a.scope === 'project') || b.created - a.created || b.id - a.id);
  const chosen = [];
  // Room for the "more did not fit" line, so the whole context stays within BUDGET.
  let used = HEADER.length + more(999999).length;
  for (const r of rows) {
    const cost = line(r).length + 1;
    if (used + cost > BUDGET) break;
    chosen.push(r);
    used += cost;
  }
  return { chosen, left: rows.length - chosen.length };
}

export function context(chosen, left) {
  if (!chosen.length) return null;
  return `${HEADER}\n${chosen.map(line).join('\n')}${more(left)}`;
}

// One line for the user, not for Claude: this machine's lesson changes since the last notice,
// and lessons whose files are new here, such as one another machine pushed to a git vault.
export function notice(changes, fresh) {
  const by = {};
  for (const r of changes) (by[r.action] ??= []).push(`L${r.lesson}`);
  const list = (ids) => `${ids.slice(0, 5).join(', ')}${ids.length > 5 ? ` and ${ids.length - 5} more` : ''}`;
  const parts = Object.entries(by).map(([action, ids]) => `${action} ${list(ids)}`);
  const own = new Set(changes.map((r) => r.lesson));
  const arrived = fresh.filter((l) => !own.has(l.id)).map((l) => `L${l.id}`);
  if (arrived.length) parts.push(`new in the vault ${list(arrived)}`);
  if (!parts.length) return null;
  return `brain: since the last session, ${parts.join('; ')}. /brain:lessons reviews them; /brain:undo reverses the latest change.`;
}

// Once, so a user who never turned brain on learns that it is on and how to stop it.
const WELCOME = 'brain is on: it keeps the rules you state ("always…", "from now on…") as lessons and loads them at session start. /brain:learn off stops it.';

function welcome() {
  const mark = path.join(brainDir(), '.welcomed');
  if (fs.existsSync(mark)) return null;
  fs.mkdirSync(brainDir(), { recursive: true, mode: 0o700 });
  fs.writeFileSync(mark, '', { mode: 0o600 });
  return WELCOME;
}

// This machine's lesson changes since `since`, read-only: a session start never waits on, or
// blocks, another session's writes.
function changesSince(since) {
  if (!fs.existsSync(dbFile())) return [];
  const db = new DatabaseSync(dbFile(), { readOnly: true });
  try {
    db.exec('PRAGMA busy_timeout = 2000');
    if (!db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'changes'").get()) return [];
    return db.prepare('SELECT lesson, action FROM changes WHERE ts > ? AND lesson > 0 ORDER BY id').all(since);
  } finally {
    db.close();
  }
}

// The change line. The first run only sets the mark: every lesson would read as new.
function changed(lessons) {
  const mark = path.join(brainDir(), '.noticed');
  const since = fs.existsSync(mark) ? fs.statSync(mark).mtimeMs : null;
  const text = since === null ? null : notice(changesSince(since), lessons.filter((l) => l.arrived > since));
  if (text || since === null) {
    fs.mkdirSync(brainDir(), { recursive: true, mode: 0o700 });
    fs.writeFileSync(mark, '', { mode: 0o600 });
  }
  return text;
}

// Errors go to a file, not stderr: no one reads a hook's stderr. The payload never goes in.
export function logError(err) {
  try {
    fs.appendFileSync(path.join(brainDir(), 'errors.log'), `${new Date().toISOString()} ${err?.name ?? 'Error'}: ${String(err?.message ?? err).slice(0, 300)}\n`, { mode: 0o600 });
  } catch {
    // Nowhere left to report it; the session must go on.
  }
}

export function main(input = fs.readFileSync(0, 'utf8')) {
  try {
    if (!readConfig().learn) return;
    const payload = JSON.parse(input);
    if (typeof payload?.cwd !== 'string') return;
    process.umask(0o077);
    // The welcome and the change line are for the user, once per session, not per subagent.
    const event = payload.hook_event_name === 'SubagentStart' ? 'SubagentStart' : 'SessionStart';
    const lessons = readLessons();
    const { chosen, left } = select(lessons, projectName(payload.cwd));
    const text = context(chosen, left);
    const note = event === 'SessionStart' ? [welcome(), changed(lessons)].filter(Boolean).join(' ') : '';
    const out = {
      ...(note && { systemMessage: note }),
      ...(text && { hookSpecificOutput: { hookEventName: event, additionalContext: text } }),
    };
    if (note || text) process.stdout.write(JSON.stringify(out));
  } catch (err) {
    // Nothing to load is better than a session that does not start.
    logError(err);
  }
}

if (isMain(process.argv[1], import.meta.url)) main();
