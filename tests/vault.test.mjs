// The vault (#38): /brain:init, lessons stored in it, the guard, lint, sync and research.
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
import { lessonFile, parse, readLessons, writeLesson } from '../plugin/lib/lessons.mjs';
import { lint } from '../plugin/lib/lint.mjs';
import { forget as forgetLesson } from '../plugin/lib/manage.mjs';
import { check, main as proposeMain, store } from '../plugin/lib/propose.mjs';
import { due, topics } from '../plugin/lib/research.mjs';
import { sync } from '../plugin/lib/sync.mjs';
import { currentVault, findVault, lessonsDir } from '../plugin/lib/vault.mjs';

const NOW = Date.parse('2026-12-22T12:00:00Z');
const seen = (db, sid) => record(db, { session_id: sid, cwd: '/w/shop', hook_event_name: 'UserPromptSubmit', prompt: 'hi' }, { now: NOW });

// A brain folder with one stored project lesson, L1 for the shop, and an empty parent for vaults.
function setup(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brain-vault-'));
  process.env.CLAUDE_BRAIN_DIR = path.join(root, 'brain');
  t.after(() => delete process.env.CLAUDE_BRAIN_DIR);
  t.mock.method(console, 'log', () => {});
  t.mock.method(console, 'error', () => {});
  const db = openDb(path.join(process.env.CLAUDE_BRAIN_DIR, 'brain.db'));
  seen(db, 's1');
  store(db, check({ kind: 'project-fact', sessions: ['s1'], description: 'The shop builds with the make target dist, not the npm script.' }, { cwd: '/w/shop' }).lesson, NOW);
  return { db, root };
}

const front = (id) => parse(fs.readFileSync(lessonFile(id), 'utf8')).front;

test('init lays out the vault, marks it, and copies the lessons in', (t) => {
  const { root } = setup(t);
  const vault = path.join(root, 'vault');
  const before = lessonsDir();
  assert.equal(init([vault, 'local']), 0);
  assert.deepEqual(currentVault(), { dir: vault, mode: 'local' });
  for (const f of ['CLAUDE.md', 'backlog.md', 'research/topics.md', 'wiki/index.md', 'wiki/log.md', 'raw/clips/.gitkeep', 'wiki/lessons/L1.md', 'wiki/lessons/index.md']) {
    assert.ok(fs.existsSync(path.join(vault, f)), f);
  }
  assert.equal(lessonsDir(), path.join(vault, 'wiki', 'lessons'));
  assert.equal(front(1).project, 'shop');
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

test('init joins a vault another machine made: same lessons skipped, a taken number renumbered', (t) => {
  const { db, root } = setup(t);
  const vault = path.join(root, 'vault');
  const theirs = path.join(vault, 'wiki', 'lessons');
  // The other machine's vault holds its own L1, and a copy of our lesson as L2.
  const ours = readLessons()[0];
  writeLesson({ description: 'The blog renders drafts only behind the preview flag.', kind: 'project-fact', scope: 'project', project: 'blog', status: 'draft', by: 'x', at: '2026-01-01T00:00:00Z', sources: [] }, theirs);
  writeLesson({ ...ours, by: 'x', at: '2026-01-01T00:00:00Z', sources: [] }, theirs);
  seen(db, 's2');
  store(db, check({ kind: 'project-fact', sessions: ['s2'], description: 'The shop deploys from the release branch, never main.' }, { cwd: '/w/shop' }).lesson, NOW);
  assert.equal(init([vault, 'local']), 0);
  const all = readLessons();
  assert.deepEqual(all.map((l) => [l.id, l.project, l.description.slice(0, 15)]), [
    [1, 'blog', 'The blog render'], [2, 'shop', 'The shop builds'], [3, 'shop', 'The shop deploy'],
  ]);
  assert.equal(front(3).title, 'L3');
  assert.equal(db.prepare('SELECT count(*) AS n FROM changes WHERE undone = 0').get().n, 0, 'undo cannot reach a renumbered lesson');
});

test('git mode needs a repository; a lesson stored after init lands in the vault', (t) => {
  const { db, root } = setup(t);
  const vault = path.join(root, 'vault');
  fs.mkdirSync(vault, { recursive: true });
  assert.equal(init([vault, 'git']), 1);
  assert.equal(currentVault(), null);
  execFileSync('git', ['init', '-q', vault]);
  assert.equal(init([vault, 'git']), 0);
  seen(db, 's2');
  const { id } = store(db, check({ kind: 'project-fact', sessions: ['s2'], description: 'The shop deploys from the release branch, never from main.' }, { cwd: '/w/shop' }).lesson, NOW);
  assert.equal(path.dirname(lessonFile(id)), path.join(vault, 'wiki', 'lessons'));
  assert.equal(front(id).project, 'shop');
});

test('init refuses a vault that holds brain records or sits inside them, a file, or a bad mode', (t) => {
  const { root } = setup(t);
  assert.equal(init([path.join(process.env.CLAUDE_BRAIN_DIR, 'v'), 'local']), 1);
  assert.equal(init([root, 'local']), 1, 'brain records inside the vault would be pushed');
  fs.writeFileSync(path.join(root, 'file'), '');
  assert.equal(init([path.join(root, 'file'), 'local']), 1);
  assert.equal(init([path.join(root, 'v'), 'cloud']), 2);
  assert.equal(currentVault(), null);
});

test('a vault whose marker is gone reads as none; lessons written meanwhile come back at init', (t) => {
  const { db, root } = setup(t);
  const vault = path.join(root, 'vault');
  init([vault, 'local']);
  fs.rmSync(path.join(vault, '.brain'), { recursive: true });
  assert.equal(currentVault(), null);
  assert.equal(lessonsDir(), path.join(process.env.CLAUDE_BRAIN_DIR, 'lessons'));
  seen(db, 's2');
  store(db, check({ kind: 'method-error', sessions: ['s2'], description: 'Read the failing log before you guess a cause of a failure.' }, { cwd: '/w/shop' }).lesson, NOW);
  init([vault, 'local']);
  assert.equal(readLessons().length, 2);
});

test('the guard refuses an edit in raw/ or wiki/lessons/, through a link too, and allows the rest', (t) => {
  const { root } = setup(t);
  const vault = path.join(root, 'vault');
  init([vault, 'local']);
  fs.writeFileSync(path.join(vault, 'raw', 'clips', 'a.md'), 'source\n');
  const edit = (file_path, cwd = vault, opts) => refusal({ cwd, tool_input: { file_path } }, opts);
  assert.match(edit('raw/clips/a.md'), /raw\/ keeps each source/);
  assert.match(edit(path.join(vault, 'raw', 'clips', 'a.md'), '/'), /raw\/ keeps each source/);
  assert.match(edit('wiki/lessons/L1.md'), /written by brain/);
  assert.match(edit('wiki/lessons/L99.md'), /written by brain/, 'a new lesson file too');
  fs.symlinkSync(path.join(vault, 'raw'), path.join(root, 'rawlink'));
  assert.match(edit(path.join(root, 'rawlink', 'clips', 'a.md'), '/'), /raw\/ keeps each source/);
  assert.equal(edit('raw/clips/new.md'), null, 'a new source may be added');
  assert.equal(edit('wiki/topics/mcp.md'), null);
  assert.equal(edit('CLAUDE.md', vault, { remote: false }), null, 'the user may edit the rules');
  assert.match(edit('CLAUDE.md', vault, { remote: true }), /cloud session/);
  assert.match(edit('research/topics.md', vault, { remote: true }), /cloud session/);
  assert.match(edit('.brain/vault.json', vault, { remote: true }), /cloud session/);
  assert.equal(edit(path.join(root, 'elsewhere', 'raw', 'a.md'), '/'), null, 'outside a vault');
  assert.notEqual(refusal({ cwd: vault, tool_input: { notebook_path: 'raw/clips/a.md' } }), null);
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
  page('topics/mcp.md', '---\ntype: topic\nsources:\n  - raw/clips/post.md\n---\n\nSee [[agents#Memory]], [[raw/clips/post.md]] and [[nowhere]], not `[[in code]]`.\n');
  page('topics/agents.md', '---\ntype: topic\nsources: []\n---\n\nBack to [[MCP]].\n');
  page('topics/lonely.md', '---\nsources: ["raw/clips/post.md"]\n---\n\nNo one links here.\n');
  const r = lint(vault);
  assert.deepEqual(r.broken, [['topics/mcp', 'nowhere']]);
  assert.deepEqual(r.unindexed, ['topics/lonely']);
  assert.deepEqual(r.orphans, ['topics/lonely']);
  assert.deepEqual(r.noSources, ['topics/agents']);
});

// A git vault cloned from a bare remote, so pull and push have somewhere to go.
const identity = (dir, who = 't') => {
  for (const [k, v] of [['user.email', `${who}@example.com`], ['user.name', who], ['commit.gpgsign', 'false']]) execFileSync('git', ['-C', dir, 'config', k, v]);
};
function gitVault(root) {
  const remote = path.join(root, 'remote.git');
  const vault = path.join(root, 'vault');
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remote]);
  execFileSync('git', ['clone', '-q', remote, vault], { stdio: 'ignore' });
  identity(vault);
  return { remote, vault };
}

const log = (dir) => execFileSync('git', ['-C', dir, 'log', '--format=%s'], { encoding: 'utf8' }).trim().split('\n');

test('sync commits, pulls and pushes a git vault, and leaves a local one alone', (t) => {
  const { root } = setup(t);
  const { remote, vault } = gitVault(root);
  // init syncs at once; the first push of an empty repository's clone sets the upstream.
  init([vault, 'git']);
  assert.deepEqual(log(remote), ['brain: init']);
  fs.writeFileSync(path.join(vault, 'raw', 'clips', 'a.md'), 'a source\n');
  assert.match(sync(vault, 'ingest').line, /committed, pulled and pushed/);
  assert.deepEqual(log(remote), ['brain: ingest', 'brain: init']);
  assert.match(sync(vault).line, /nothing new to commit/);
  const local = path.join(root, 'local');
  init([local, 'local']);
  assert.match(sync(local).line, /local vault/);
});

test('sync commits without pushing when the vault has no remote', (t) => {
  const { root } = setup(t);
  const vault = path.join(root, 'vault');
  execFileSync('git', ['init', '-q', vault]);
  identity(vault);
  init([vault, 'git']);
  fs.writeFileSync(path.join(vault, 'raw', 'clips', 'a.md'), 'a source\n');
  const r = sync(vault, 'ingest');
  assert.equal(r.ok, true, r.line);
  assert.match(r.line, /no remote/);
  assert.deepEqual(log(vault), ['brain: ingest', 'brain: init']);
});

test('sync stops on a conflict, keeps the commit, and leaves no rebase behind', (t) => {
  const { root } = setup(t);
  const { remote, vault } = gitVault(root);
  init([vault, 'git']);
  sync(vault);
  // Someone else changes the same line and pushes first.
  const other = path.join(root, 'other');
  execFileSync('git', ['clone', '-q', remote, other], { stdio: 'ignore' });
  identity(other, 'o');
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

test('a pull that fails for another reason is not called a conflict', (t) => {
  const { root } = setup(t);
  const { vault } = gitVault(root);
  init([vault, 'git']);
  sync(vault);
  execFileSync('git', ['-C', vault, 'remote', 'set-url', 'origin', path.join(root, 'gone.git')]);
  const r = sync(vault);
  assert.equal(r.ok, false);
  assert.match(r.line, /pull failed/);
});

test('research reads the topics and the log, and says which topics are due, by date', (t) => {
  const { root } = setup(t);
  const vault = path.join(root, 'vault');
  init([vault, 'local']);
  assert.deepEqual(due(vault).map((x) => x.name), [], 'the template example is not a topic');
  fs.appendFileSync(path.join(vault, 'research', 'topics.md'), '\n## CSS\n- query: new CSS\n- every: week\n\n## Agents\n- every: day\n\n## Odd\n- every: fortnight\n\n## Today\n- every: day\n');
  fs.appendFileSync(path.join(vault, 'wiki', 'log.md'), '\n## [2026-12-20] research | CSS\n## [2026-12-10] research | Agents\n## [2026-12-21] research | Agents\n## [2026-12-22] research | Today\n');
  const byName = Object.fromEntries(due(vault, Date.parse('2026-12-22T23:00:00Z')).map((x) => [x.name, x]));
  assert.deepEqual([byName.CSS.due, byName.CSS.last, byName.CSS.days], [false, '2026-12-20', 7]);
  assert.deepEqual([byName.Agents.due, byName.Agents.last], [true, '2026-12-21'], 'a day has passed since the latest run');
  assert.equal(byName.Today.due, false, 'a daily topic run this morning is not due tonight');
  assert.deepEqual([byName.Odd.due, byName.Odd.days, byName.Odd.last], [true, 7, null], 'an unknown interval reads as a week');
  assert.equal(topics('## A\n- query: x\n- Every: Month\n')[0].fields.every, 'Month');
});

test('a lesson stored by brain propose is committed and pushed in a git vault', (t) => {
  const { db, root } = setup(t);
  const { remote, vault } = gitVault(root);
  init([vault, 'git']);
  sync(vault, 'vault');
  seen(db, 's3');
  const input = JSON.stringify({ kind: 'method-error', sessions: ['s3'], description: 'Read the build log before you change the shop build script.' });
  assert.equal(proposeMain(input, '/w/shop'), 0);
  assert.equal(log(remote)[0], 'brain: lesson L2');
});

test('init never replaces a vault lesson file it cannot parse, and carries a forget over', (t) => {
  const { db, root } = setup(t);
  const vault = path.join(root, 'vault');
  const theirs = path.join(vault, 'wiki', 'lessons');
  fs.mkdirSync(theirs, { recursive: true });
  fs.writeFileSync(path.join(theirs, 'L1.md'), '<<<<<<< half a merge\n');
  // The vault holds our second lesson as a draft; we forgot it here.
  seen(db, 's2');
  const { id } = store(db, check({ kind: 'method-error', sessions: ['s2'], description: 'Read the failing log before you guess a cause of a failure.' }, { cwd: '/w/shop' }).lesson, NOW);
  const ours = readLessons().find((l) => l.id === id);
  writeLesson({ ...ours, status: 'draft', by: 'x', at: '2026-01-01T00:00:00Z', sources: [] }, theirs);
  forgetLesson(db, id, NOW);
  init([vault, 'local']);
  assert.equal(fs.readFileSync(path.join(theirs, 'L1.md'), 'utf8'), '<<<<<<< half a merge\n');
  const byText = Object.fromEntries(readLessons().map((l) => [l.description.slice(0, 20), l]));
  assert.equal(byText['The shop builds with'].id, 3, 'our L1 took the next free number');
  assert.equal(byText['Read the failing log'].status, 'deprecated', 'the forget carried over');
});

test('init refuses a link to brain records', (t) => {
  const { root } = setup(t);
  fs.symlinkSync(process.env.CLAUDE_BRAIN_DIR, path.join(root, 'link'));
  assert.equal(init([path.join(root, 'link'), 'local']), 1);
});

test('a marker written inside a vault makes no unguarded sub-vault', (t) => {
  const { root } = setup(t);
  const vault = path.join(root, 'vault');
  init([vault, 'local']);
  fs.mkdirSync(path.join(vault, 'wiki', '.brain'), { recursive: true });
  fs.writeFileSync(path.join(vault, 'wiki', '.brain', 'vault.json'), '{"mode":"local"}');
  assert.match(refusal({ cwd: vault, tool_input: { file_path: 'wiki/lessons/L1.md' } }), /written by brain/);
  assert.match(refusal({ cwd: vault, tool_input: { file_path: '.claude/settings.json' } }, { remote: true }), /cloud session/);
  assert.match(refusal({ cwd: vault, tool_input: { file_path: 'CLAUDE.local.md' } }, { remote: true }), /cloud session/);
});

test('lesson files: CRLF parses, and a special file is skipped without hanging', (t) => {
  setup(t);
  const dir = lessonsDir();
  const text = fs.readFileSync(lessonFile(1), 'utf8').replace(/\n/g, '\r\n');
  fs.writeFileSync(lessonFile(1), text);
  fs.symlinkSync('/dev/zero', path.join(dir, 'L7.md'));
  const all = readLessons();
  assert.deepEqual(all.map((l) => l.id), [1]);
  assert.equal(all[0].scope, 'project');
});

test('lint reads an escaped alias pipe in a table', (t) => {
  const { root } = setup(t);
  const vault = path.join(root, 'vault');
  init([vault, 'local']);
  fs.writeFileSync(path.join(vault, 'wiki', 'topics', 'a.md'), '---\nsources: [x]\n---\n');
  fs.writeFileSync(path.join(vault, 'wiki', 'index.md'), '| page |\n|---|\n| [[topics/a\\|A]] |\n');
  assert.deepEqual(lint(vault).broken, []);
});

test('a second machine joins a remote that already has a vault, and its sync pulls', (t) => {
  const { root } = setup(t);
  const { remote, vault } = gitVault(root);
  init([vault, 'git']);
  // Machine B cloned the empty remote before A pushed, so its branch tracks nothing.
  const b = path.join(root, 'b');
  execFileSync('git', ['init', '-q', '-b', 'main', b]);
  identity(b, 'b');
  execFileSync('git', ['-C', b, 'remote', 'add', 'origin', remote]);
  fs.writeFileSync(path.join(vault, 'raw', 'clips', 'from-a.md'), 'from a\n');
  sync(vault, 'a');
  assert.equal(init([b, 'git']), 0);
  fs.writeFileSync(path.join(b, 'raw', 'clips', 'from-b.md'), 'from b\n');
  const r = sync(b, 'b');
  assert.equal(r.ok, true, r.line);
  assert.ok(fs.existsSync(path.join(b, 'raw', 'clips', 'from-a.md')), "it pulled A's work");
  assert.equal(log(remote)[0], 'brain: b');
});

test('sync refuses to commit unmerged files', (t) => {
  const { root } = setup(t);
  const { vault } = gitVault(root);
  init([vault, 'git']);
  fs.writeFileSync(path.join(vault, 'n.md'), 'one\n');
  sync(vault);
  execFileSync('git', ['-C', vault, 'checkout', '-q', '-b', 'side']);
  fs.writeFileSync(path.join(vault, 'n.md'), 'side\n');
  execFileSync('git', ['-C', vault, 'commit', '-qam', 'side']);
  execFileSync('git', ['-C', vault, 'checkout', '-q', 'main']);
  fs.writeFileSync(path.join(vault, 'n.md'), 'main\n');
  execFileSync('git', ['-C', vault, 'commit', '-qam', 'main']);
  try {
    execFileSync('git', ['-C', vault, 'cherry-pick', 'side'], { stdio: 'ignore' });
  } catch {
    // The conflict is the point.
  }
  const r = sync(vault);
  assert.equal(r.ok, false);
  assert.match(r.line, /conflict in progress/);
});
