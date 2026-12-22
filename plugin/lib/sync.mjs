// `node sync.mjs [<what>]`: in a git vault (#38), commits every change in the vault, pulls with
// rebase, and pushes when the branch has an upstream. Each vault command runs it once it has
// written, and so does a lesson command. It never forces: a conflict stops it, for the user.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { isMain } from './paths.mjs';
import { currentVault, findVault, vaultMode } from './vault.mjs';

// Bounded, and never waiting for a password: a lesson command runs it inside Claude's Bash call.
const TIMEOUT_MS = 15_000;

function git(dir, ...args) {
  const r = spawnSync('git', ['-C', dir, ...args], {
    encoding: 'utf8',
    timeout: TIMEOUT_MS,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_EDITOR: 'true' },
  });
  return { ok: r.status === 0, out: `${r.stdout ?? ''}${r.stderr ?? ''}`.trim() };
}

function midway(dir) {
  return ['rebase-merge', 'rebase-apply', 'MERGE_HEAD'].some((state) => {
    const p = git(dir, 'rev-parse', '--git-path', state);
    return p.ok && fs.existsSync(path.resolve(dir, p.out));
  });
}

// The line of git's output that says why, not the first one (often "To <remote>").
const why = (out) => out.split('\n').find((l) => /rejected|error|fatal|denied|conflict/i.test(l)) ?? out.split('\n')[0] ?? '';

// One line that says what happened, and whether it worked.
export function sync(dir, what = 'vault') {
  if (vaultMode(dir) !== 'git') return { ok: true, line: 'brain: a local vault; nothing to sync' };
  // A rebase or merge left halfway (a killed command, a conflict) is the user's to finish, and so
  // is any unmerged file, from a cherry-pick or a stash too: committing it would push the markers.
  if (midway(dir) || git(dir, 'ls-files', '-u').out) return { ok: false, line: 'brain: the vault has a rebase, merge or conflict in progress; finish it with git, then run /brain:sync' };
  if (!git(dir, 'add', '-A').ok) return { ok: false, line: 'brain: git add failed in the vault' };
  const staged = !git(dir, 'diff', '--cached', '--quiet').ok;
  if (staged) {
    const c = git(dir, 'commit', '-q', '-m', `brain: ${what}`);
    if (!c.ok) return { ok: false, line: `brain: the commit failed: ${c.out.split('\n')[0]}` };
  }
  if (!git(dir, 'rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}').ok) {
    if (!git(dir, 'remote').out.split('\n').includes('origin')) {
      return { ok: true, line: staged ? 'brain: committed; the vault has no remote, so nothing was pushed' : 'brain: nothing to commit' };
    }
    // No upstream yet. If origin already has this branch (another machine pushed first), track it
    // and pull below; else this is an empty repository, and the first push sets the upstream.
    const branch = git(dir, 'rev-parse', '--abbrev-ref', 'HEAD').out;
    git(dir, 'fetch', '-q', 'origin');
    if (git(dir, 'rev-parse', '--verify', '-q', `refs/remotes/origin/${branch}`).ok) {
      git(dir, 'branch', `--set-upstream-to=origin/${branch}`);
    } else {
      const first = git(dir, 'push', '-q', '-u', 'origin', 'HEAD');
      return first.ok ? { ok: true, line: 'brain: committed and pushed' } : { ok: false, line: `brain: the push failed: ${why(first.out)}` };
    }
  }
  const pull = git(dir, 'pull', '--rebase', '-q');
  if (!pull.ok) {
    // Only a rebase that started and stopped is a conflict; anything else is the network or the remote.
    if (midway(dir)) {
      git(dir, 'rebase', '--abort');
      return { ok: false, line: 'brain: the pull hit a conflict; your commit is kept. Resolve it in the vault with git, then run /brain:sync' };
    }
    return { ok: false, line: `brain: the pull failed: ${why(pull.out) || 'no answer in time'}` };
  }
  const push = git(dir, 'push', '-q');
  if (!push.ok) return { ok: false, line: `brain: the push failed: ${why(push.out)}` };
  return { ok: true, line: staged ? 'brain: committed, pulled and pushed' : 'brain: pulled and pushed; nothing new to commit' };
}

// After a lesson write from a command (propose, forget, pin, undo): syncs a git vault, and says
// only when that failed. Never from a hook: the hooks spawn no git (rubric, "No fork per event").
export function syncLessons(what) {
  const vault = currentVault();
  if (vault?.mode !== 'git') return;
  const r = sync(vault.dir, what);
  if (!r.ok) console.error(r.line);
}

export function main(argv = process.argv.slice(2), cwd = process.cwd()) {
  const dir = findVault(cwd);
  if (!dir) {
    console.error('brain: no vault. Make one with /brain:init <folder> local|git.');
    return 1;
  }
  const r = sync(dir, argv.join(' ') || 'vault');
  (r.ok ? console.log : console.error)(r.line);
  return r.ok ? 0 : 1;
}

if (isMain(process.argv[1], import.meta.url)) process.exitCode = main();
