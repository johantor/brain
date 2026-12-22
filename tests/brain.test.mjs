// Node suite: scrubbing, the database, and the prompt hook that asks for a lesson.
// Run by tests/capture.test.sh, or alone: node --test tests/*.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { record } from '../plugin/lib/capture.mjs';
import { main as config, readConfig } from '../plugin/lib/config.mjs';
import { DAY, KEEP_DAYS, openDb, prune, tx } from '../plugin/lib/db.mjs';
import { MAX_PER_SESSION, RULE } from '../plugin/lib/reflect.mjs';
import { projectNames, scrub } from '../plugin/lib/scrub.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'brain-test-'));
const freshDb = () => openDb(path.join(tmp(), 'brain.db'));
const NOW = Date.parse('2026-12-22T12:00:00Z');
const prompt = (db, sid, text, now = NOW) => record(db, { session_id: sid, cwd: '/w/shop', hook_event_name: 'UserPromptSubmit', prompt: text }, { now });

test('scrub removes secrets, URLs, e-mail, paths, IPs, hosts and project names', () => {
  const cases = [
    ['token ghp_abcdefghijklmnopqrstuvwxyz0123 here', 'token <secret> here'],
    ['key sk-ant-api03-abcdefghijklmnopqrstu', 'key <secret>'],
    ['aws AKIAABCDEFGHIJKLMNOP', 'aws <secret>'],
    ['password: hunter2 ok', 'password: <secret> ok'],
    ['API_KEY=xyz', 'API_KEY=<secret>'],
    ['see https://acme.example.com/a?b=c now', 'see <url> now'],
    ['mail jo@acme.se', 'mail <email>'],
    ['open /home/jo/acme/src/a.ts and ~/notes.md', 'open <path> and <path>'],
    ['on C:\\work\\acme\\a.cs', 'on <path>'],
    ['read /home/客户/private.txt', 'read <path>'],
    ['in /home/jane/client+private/data', 'in <path>'],
    ['ping 10.0.0.12', 'ping <ip>'],
    ['deploy to api.acme.internal', 'deploy to <host>'],
    ['in Acme-Web the build fails', 'in <project> the build fails'],
  ];
  for (const [input, want] of cases) assert.equal(scrub(input, ['acme-web']), want, input);
});

test('scrub keeps ordinary text and short names', () => {
  assert.equal(scrub('no, use rg not grep -r in src/cart.ts', ['ui']), 'no, use rg not grep -r in src/cart.ts');
  assert.equal(scrub('fix the ui', ['ui']), 'fix the ui');
  assert.equal(scrub(42), null);
  // One segment is left: it cannot be told apart from a slash command (README, Known gaps).
  assert.equal(scrub('run /brain:lessons on /client'), 'run /brain:lessons on /client');
});

test('projectNames reads the folder, the repo root and each remote', () => {
  const root = path.join(tmp(), 'shop');
  fs.mkdirSync(path.join(root, '.git'), { recursive: true });
  fs.mkdirSync(path.join(root, 'web'));
  fs.writeFileSync(path.join(root, '.git', 'config'), '[remote "origin"]\n\turl = git@github.com:acme/shop-api.git\n');
  assert.deepEqual(projectNames(path.join(root, 'web')).sort(), ['acme', 'shop', 'shop-api', 'web']);
  assert.deepEqual(projectNames(''), []);
});

test('a stated rule asks for a reflection; plain pushback does not', () => {
  const asks = [
    'Always use pnpm here, never npm.',
    'From now on, write tests before the fix.',
    'In this repo we keep components in src/ui.',
    'Remember that the API needs a trailing slash.',
    "Don't ever push to main.",
    'We prefer Vitest to Jest.',
  ];
  const quiet = [
    'no, not that file', 'wrong, try again', 'stop', 'never mind, do the other one', 'actually use the second option',
    'Do we use jest or vitest?', 'what does this never-ending loop do',
  ];
  for (const p of asks) assert.ok(RULE.test(p), p);
  for (const p of quiet) assert.ok(!RULE.test(p), p);
});

test('the hook records the session and the ask, never the prompt', () => {
  const db = freshDb();
  assert.equal(prompt(db, 's1', 'no, not that file'), null);
  assert.match(prompt(db, 's1', 'Always use pnpm here, never npm. My token is ghp_abcdefghijklmnopqrstuvwxyz0123'), /brain:reflect/);
  assert.deepEqual({ ...db.prepare('SELECT sid, cwd, started FROM sessions').get() }, { sid: 's1', cwd: '/w/shop', started: NOW });
  const text = JSON.stringify(db.prepare('SELECT * FROM events').all()) + JSON.stringify(db.prepare('SELECT * FROM sessions').all());
  assert.ok(!/pnpm|ghp_/.test(text), 'no prompt text is stored');
  assert.equal(record(db, { session_id: 's1', hook_event_name: 'Stop' }), null, 'only UserPromptSubmit is recorded');
});

test('learning off, and the per-session cap, ask nothing', () => {
  const db = freshDb();
  assert.equal(record(db, { session_id: 's1', hook_event_name: 'UserPromptSubmit', prompt: 'Always use pnpm.' }, { enabled: false }), null);
  for (let i = 0; i < MAX_PER_SESSION; i += 1) assert.ok(prompt(db, 's2', `Always do thing ${i}.`, NOW + i));
  assert.equal(prompt(db, 's2', 'Always do one more thing.', NOW + 9), null);
  assert.ok(prompt(db, 's3', 'Always do it in a new session.'));
});

test('a database from before 1.0.0 keeps working', () => {
  const file = path.join(tmp(), 'brain.db');
  const old = new DatabaseSync(file);
  old.exec(`CREATE TABLE sessions (sid TEXT PRIMARY KEY, cwd TEXT, started INTEGER, last INTEGER, ended INTEGER, model TEXT);
    CREATE TABLE events (id INTEGER PRIMARY KEY, sid TEXT NOT NULL, ts INTEGER NOT NULL, kind TEXT NOT NULL, tool TEXT, call TEXT, code INTEGER, text TEXT, agent TEXT);
    CREATE TABLE lessons (id INTEGER PRIMARY KEY, key TEXT);`);
  old.close();
  const db = openDb(file);
  assert.ok(prompt(db, 's1', 'Always use pnpm.'));
  assert.equal(db.prepare("SELECT count(*) AS n FROM events WHERE kind = 'reflect'").get().n, 1);
});

test('prune drops sessions and asks past the retention window', () => {
  const db = freshDb();
  prompt(db, 'old', 'Always use pnpm.', NOW - (KEEP_DAYS + 1) * DAY);
  prompt(db, 'new', 'Always use pnpm.', NOW);
  prune(db, NOW);
  assert.deepEqual(db.prepare('SELECT sid FROM sessions').all().map((r) => r.sid), ['new']);
  assert.equal(db.prepare('SELECT count(*) AS n FROM events').get().n, 1);
});

test('a locked database fails before the hook timeout', () => {
  const file = path.join(tmp(), 'brain.db');
  const holder = openDb(file);
  const waiter = openDb(file);
  holder.exec('BEGIN IMMEDIATE');
  const t0 = Date.now();
  assert.throws(() => tx(waiter, () => {}), /locked/);
  const hooks = JSON.parse(fs.readFileSync(new URL('../plugin/hooks/hooks.json', import.meta.url), 'utf8')).hooks;
  const limits = Object.values(hooks).flat().flatMap((g) => g.hooks).filter((h) => h.timeout).map((h) => h.timeout * 1000);
  assert.ok(Date.now() - t0 < Math.min(...limits) - 2000, 'the wait leaves room for Node to start');
  holder.close();
  waiter.close();
});

test('openDb makes an existing directory and database private', () => {
  const dir = path.join(tmp(), 'brain');
  fs.mkdirSync(dir, { mode: 0o755 });
  fs.chmodSync(dir, 0o755);
  const file = path.join(dir, 'brain.db');
  fs.writeFileSync(file, '');
  fs.chmodSync(file, 0o644);
  openDb(file).close();
  assert.equal(fs.statSync(dir).mode & 0o777, 0o700);
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);
});

test('config: learning is on until turned off; an older file keeps its choice', (t) => {
  process.env.CLAUDE_BRAIN_DIR = tmp();
  t.after(() => delete process.env.CLAUDE_BRAIN_DIR);
  t.mock.method(console, 'log', () => {});
  assert.deepEqual(readConfig(), { learn: true, vault: null });
  config(['learn', 'off']);
  assert.equal(readConfig().learn, false);
  fs.writeFileSync(path.join(process.env.CLAUDE_BRAIN_DIR, 'config.json'), '{"reflect": true, "promote": ["x@y"]}');
  assert.deepEqual(readConfig(), { learn: true, vault: null }, 'a pre-0.12.0 switch reads as on; promote is dropped');
});

test('the ask names the session, which brain propose needs', () => {
  assert.match(prompt(freshDb(), 'abc-123', 'Always use pnpm.'), /session abc-123/);
});

test('opening a pre-1.0.0 database drops its prompts and old tables', () => {
  const file = path.join(tmp(), 'brain.db');
  const old = new DatabaseSync(file);
  old.exec(`CREATE TABLE events (id INTEGER PRIMARY KEY, sid TEXT NOT NULL, ts INTEGER NOT NULL, kind TEXT NOT NULL, tool TEXT, call TEXT, code INTEGER, text TEXT, agent TEXT);
    CREATE TABLE queue (sid TEXT); CREATE TABLE transcripts (sid TEXT);
    INSERT INTO events (sid, ts, kind, text) VALUES ('s', 1, 'prompt', 'my secret prompt'), ('s', 2, 'reflect', 'distill:rg');`);
  old.close();
  const db = openDb(file);
  assert.deepEqual(db.prepare('SELECT kind, text FROM events').all().map((r) => [r.kind, r.text]), [['reflect', null]]);
  assert.equal(db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE name IN ('queue', 'transcripts')").get().n, 0);
});
