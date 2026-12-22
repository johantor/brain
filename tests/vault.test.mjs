// The vault (#38): /brain:init, lessons stored in it, and the PreToolUse guard.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { record } from '../plugin/lib/capture.mjs';
import { openDb } from '../plugin/lib/db.mjs';
import { refusal } from '../plugin/lib/guard.mjs';
import { main as init } from '../plugin/lib/init.mjs';
import { lessonFile, parse } from '../plugin/lib/lessons.mjs';
import { check, main as proposeMain, store } from '../plugin/lib/propose.mjs';
import { lint } from '../plugin/lib/lint.mjs';
import { due, topics } from '../plugin/lib/research.mjs';
import { sync } from '../plugin/lib/sync.mjs';
import { currentVault, findVault, lessonsDir } from '../plugin/lib/vault.mjs';

const NOW = Date.parse('2026-12-22T12:00:00Z');

// A brain folder with one stored project lesson, L1 for /w/shop, and an empty parent for vaults.
function setup(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brain-vault-'));
  process.env.CLAUDE_BRAIN_DIR = path.join(root, 'brain');
  t.after(() => delete process.env.CLAUDE_BRAIN_DIR);
  t.mock.method(console, 'log', () => {});
  t.mock.method(console, 'error', () => {});
  const db = openDb(path.join(process.env.CLAUDE_BRAIN_DIR, 'brain.db'));
  record(db, { session_id: 's1', cwd: '/w/shop', hook_event_name: 'SessionStart' }, NOW);
  const lesson = check({ kind: 'project-fact', sessions: ['s1'], description: 'The shop builds with the make target dist, not the npm script.' }, { cwd: '/w/shop' }).lesson;
  assert.equal(lesson.scope, 'project');
  store(db, lesson, NOW);
  return { db, root };
}

const front = (id) => parse(fs.readFileSync(lessonFile(id), 'utf8')).front;

test('init lays out the vault, marks it, and copies the lessons in', (t) => {
  const { root } = setup(t);
  const vault = path.join(root, 'vault');
  const before = lessonsDir();
  assert.equal(init([vault, 'local']), 0);
  assert.deepEqual(currentVault(), { dir: vault, mode: 'local' });
  for (const f of ['CLAUDE.md', 'wiki/index.md', 'wiki/log.md', 'raw/clips/.gitkeep', 'outputs/.gitkeep', 'wiki/lessons/L1.md', 'wiki/lessons/index.md']) {
    assert.ok(fs.existsSync(path.join(vault, f)), f);
  }
  assert.equal(lessonsDir(), path.join(vault, 'wiki', 'lessons'));
  assert.equal(front(1).project, '/w/shop');
  assert.ok(fs.existsSync(path.join(before, 'L1.md')), 'the old folder stays as a backup');
});

test('init never replaces a file the vault already holds', (t) => {
  const { root } = setup(t);
  const vault = path.join(root, 'vault');
  fs.mkdirSync(vault, { recursive: true });
  fs.writeFileSync(path.join(vault, 'CLAUDE.md'), 'my rules\n');
  assert.equal(init([vault, 'local']), 0);
  assert.equal(fs.readFileSync(path.join(vault, 'CLAUDE.md'), 'utf8'), 'my rules\n');
});

test('git mode needs a repository, and names a project by its folder', (t) => {
  const { db, root } = setup(t);
  const vault = path.join(root, 'vault');
  fs.mkdirSync(vault, { recursive: true });
  assert.equal(init([vault, 'git']), 1);
  assert.equal(currentVault(), null);
  execFileSync('git', ['init', '-q', vault]);
  assert.equal(init([vault, 'git']), 0);
  assert.equal(front(1).project, 'shop');
  // A lesson stored after init lands in the vault, labelled the same way; brain.db keeps the path.
  record(db, { session_id: 's2', cwd: '/w/shop', hook_event_name: 'SessionStart' }, NOW);
  const { id } = store(db, check({ kind: 'project-fact', sessions: ['s2'], description: 'The shop deploys from the release branch, never from main.' }, { cwd: '/w/shop' }).lesson, NOW);
  assert.equal(path.dirname(lessonFile(id)), path.join(vault, 'wiki', 'lessons'));
  assert.equal(front(id).project, 'shop');
  assert.equal(db.prepare('SELECT project FROM lessons WHERE id = ?').get(id).project, '/w/shop');
});

test('init refuses a folder inside brain records, a file, or a bad mode', (t) => {
  const { root } = setup(t);
  assert.equal(init([path.join(process.env.CLAUDE_BRAIN_DIR, 'v'), 'local']), 1);
  fs.writeFileSync(path.join(root, 'file'), '');
  assert.equal(init([path.join(root, 'file'), 'local']), 1);
  assert.equal(init([path.join(root, 'v'), 'cloud']), 2);
  assert.equal(currentVault(), null);
});

test('a vault whose marker is gone reads as none, so lessons fall back', (t) => {
  const { root } = setup(t);
  const vault = path.join(root, 'vault');
  init([vault, 'local']);
  fs.rmSync(path.join(vault, '.brain'), { recursive: true });
  assert.equal(currentVault(), null);
  assert.equal(lessonsDir(), path.join(process.env.CLAUDE_BRAIN_DIR, 'lessons'));
});

test('the guard refuses an edit in raw/ or wiki/lessons/, and allows the rest', (t) => {
  const { root } = setup(t);
  const vault = path.join(root, 'vault');
  init([vault, 'local']);
  fs.writeFileSync(path.join(vault, 'raw', 'clips', 'a.md'), 'source\n');
  const edit = (file_path, cwd = vault) => refusal({ cwd, tool_input: { file_path } });
  assert.match(edit('raw/clips/a.md'), /raw\/ keeps each source/);
  assert.match(edit(path.join(vault, 'raw', 'clips', 'a.md'), '/'), /raw\/ keeps each source/);
  assert.match(edit('wiki/lessons/L1.md'), /written by brain/);
  assert.equal(edit('raw/clips/new.md'), null, 'a new source may be added');
  assert.equal(edit('wiki/topics/mcp.md'), null);
  assert.equal(edit(path.join(root, 'elsewhere', 'raw', 'a.md'), '/'), null, 'outside a vault');
  assert.equal(refusal({ cwd: vault, tool_input: { notebook_path: 'raw/clips/a.md' } }) !== null, true);
  assert.equal(refusal({ cwd: vault, tool_input: {} }), null);
});

test('findVault prefers the vault the session runs in, then the configured one', (t) => {
  const { root } = setup(t);
  const a = path.join(root, 'a');
  const b = path.join(root, 'b');
  init([a, 'local']);
  init([b, 'local']);
  assert.equal(findVault(path.join(a, 'wiki')), a);
  assert.equal(findVault(root), b);
  fs.rmSync(path.join(b, '.brain'), { recursive: true });
  assert.equal(findVault(root), null);
});

test('lint finds broken links, unindexed and orphan pages, and pages with no sources', (t) => {
  const { root } = setup(t);
  const vault = path.join(root, 'vault');
  init([vault, 'local']);
  const page = (rel, text) => fs.writeFileSync(path.join(vault, 'wiki', rel), text);
  fs.writeFileSync(path.join(vault, 'raw', 'clips', 'post.md'), 'a source\n');
  page('index.md', '# Index\n\n- [[mcp]]: MCP\n- [[topics/agents|Agents]]\n');
  page('topics/mcp.md', '---\ntype: topic\nsources:\n  - raw/clips/post.md\n---\n\nSee [[agents#Memory]], [[raw/clips/post.md]] and [[nowhere]].\n');
  page('topics/agents.md', '---\ntype: topic\nsources: []\n---\n\nBack to [[MCP]].\n');
  page('topics/lonely.md', '---\nsources: ["raw/clips/post.md"]\n---\n\nNo one links here.\n');
  const r = lint(vault);
  assert.deepEqual(r.broken, [['topics/mcp', 'nowhere']]);
  assert.deepEqual(r.unindexed, ['topics/lonely']);
  assert.deepEqual(r.orphans, ['topics/lonely']);
  assert.deepEqual(r.noSources, ['topics/agents']);
});

// A git vault cloned from a bare remote, so pull and push have somewhere to go.
function gitVault(root) {
  const remote = path.join(root, 'remote.git');
  const vault = path.join(root, 'vault');
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remote]);
  execFileSync('git', ['clone', '-q', remote, vault], { stdio: 'ignore' });
  for (const [k, v] of [['user.email', 't@example.com'], ['user.name', 'T'], ['commit.gpgsign', 'false']]) execFileSync('git', ['-C', vault, 'config', k, v]);
  return { remote, vault };
}

const log = (dir) => execFileSync('git', ['-C', dir, 'log', '--format=%s'], { encoding: 'utf8' }).trim().split('\n');

test('sync commits, pulls and pushes a git vault, and leaves a local one alone', (t) => {
  const { root } = setup(t);
  const { remote, vault } = gitVault(root);
  init([vault, 'git']);
  // The first sync of an empty repository's clone sets the upstream.
  const r = sync(vault, 'lessons');
  assert.equal(r.ok, true, r.line);
  assert.match(r.line, /committed and pushed/);
  assert.deepEqual(log(remote), ['brain: lessons']);
  fs.writeFileSync(path.join(vault, 'raw', 'clips', 'a.md'), 'a source\n');
  assert.match(sync(vault, 'ingest').line, /committed, pulled and pushed/);
  assert.deepEqual(log(remote), ['brain: ingest', 'brain: lessons']);
  assert.match(sync(vault).line, /nothing new to commit/);
  const local = path.join(root, 'local');
  init([local, 'local']);
  assert.match(sync(local).line, /local vault/);
});

test('sync commits without pushing when the vault has no remote', (t) => {
  const { root } = setup(t);
  const vault = path.join(root, 'vault');
  execFileSync('git', ['init', '-q', vault]);
  for (const [k, v] of [['user.email', 't@example.com'], ['user.name', 'T'], ['commit.gpgsign', 'false']]) execFileSync('git', ['-C', vault, 'config', k, v]);
  init([vault, 'git']);
  const r = sync(vault, 'ingest');
  assert.equal(r.ok, true, r.line);
  assert.match(r.line, /no remote/);
  assert.deepEqual(log(vault), ['brain: ingest']);
});

test('sync stops on a conflict and leaves no rebase behind', (t) => {
  const { root } = setup(t);
  const { remote, vault } = gitVault(root);
  init([vault, 'git']);
  sync(vault);
  // Someone else changes the same line and pushes first.
  const other = path.join(root, 'other');
  execFileSync('git', ['clone', '-q', remote, other], { stdio: 'ignore' });
  for (const [k, v] of [['user.email', 'o@example.com'], ['user.name', 'O'], ['commit.gpgsign', 'false']]) execFileSync('git', ['-C', other, 'config', k, v]);
  fs.writeFileSync(path.join(other, 'CLAUDE.md'), 'theirs\n');
  execFileSync('git', ['-C', other, 'commit', '-qam', 'theirs']);
  execFileSync('git', ['-C', other, 'push', '-q'], { stdio: 'ignore' });
  fs.writeFileSync(path.join(vault, 'CLAUDE.md'), 'mine\n');
  const r = sync(vault);
  assert.equal(r.ok, false);
  assert.match(r.line, /conflict/);
  assert.equal(fs.existsSync(path.join(vault, '.git', 'rebase-merge')), false);
  assert.equal(fs.readFileSync(path.join(vault, 'CLAUDE.md'), 'utf8'), 'mine\n');
});

test('research reads the topics and the log, and says which topics are due', (t) => {
  const { root } = setup(t);
  const vault = path.join(root, 'vault');
  init([vault, 'local']);
  assert.deepEqual(due(vault).map((x) => x.name), [], 'the template example is not a topic');
  fs.appendFileSync(path.join(vault, 'research', 'topics.md'), '\n## CSS\n- query: new CSS\n- every: week\n\n## Agents\n- every: day\n\n## Odd\n- every: fortnight\n');
  fs.appendFileSync(path.join(vault, 'wiki', 'log.md'), '\n## [2026-12-20] research | CSS\n## [2026-12-10] research | Agents\n## [2026-12-21] research | Agents\n');
  const now = Date.parse('2026-12-22T09:00:00Z');
  const byName = Object.fromEntries(due(vault, now).map((x) => [x.name, x]));
  assert.deepEqual([byName.CSS.due, byName.CSS.last, byName.CSS.days], [false, '2026-12-20', 7]);
  assert.deepEqual([byName.Agents.due, byName.Agents.last], [true, '2026-12-21'], 'a day has passed since the latest run');
  assert.deepEqual([byName.Odd.due, byName.Odd.days, byName.Odd.last], [true, 7, null], 'an unknown interval reads as a week');
  assert.equal(topics('## A\n- query: x\n- Every: Month\n')[0].fields.every, 'Month');
});

test('a lesson stored by brain propose is committed and pushed in a git vault', (t) => {
  const { db, root } = setup(t);
  const { remote, vault } = gitVault(root);
  init([vault, 'git']);
  sync(vault, 'vault');
  record(db, { session_id: 's3', cwd: '/w/shop', hook_event_name: 'SessionStart' }, NOW);
  const input = JSON.stringify({ kind: 'method-error', sessions: ['s3'], description: 'Read the build log before you change the shop build script.' });
  assert.equal(proposeMain(input, '/w/shop'), 0);
  assert.equal(log(remote)[0], 'brain: lesson L2');
});
