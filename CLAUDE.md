# brain — Claude Code notes

This repository is the `brain` Claude Code plugin: the plugin lives in `plugin/`. The `johantor`
marketplace lives in [johantor/plugins](https://github.com/johantor/plugins). The design is
[#3](https://github.com/johantor/brain/issues/3), and the vault and lean redesign of 1.0.0
[#38](https://github.com/johantor/brain/issues/38).

**Start with [AGENTS.md](AGENTS.md)**: the contributor guide (layout, validating, releasing,
conventions). It is the single source of truth for working in this repo. This file holds how
Claude works here, then the code map. **Keep it accurate: a PR that changes anything stated here
updates this file in the same commit.**

## Communication style

Use ASD-STE-100 (Simplified Technical English) when you speak to the operator: short sentences,
the active voice, one instruction per sentence, and the same word for the same thing each time.
This applies to what you say to the operator, not to what you write into the repository.

## Engineering rules

Every change follows
[`engineering-principles`](.github/skills/engineering-principles/SKILL.md). Read it before you
write code, and re-read your diff against it before you finish. Before you open a PR or push to
one, run the `brain-review` skill on the diff and fix its Blocking and Warning findings first.

## Brevity

- **Replies**: the result first, then what the operator must decide. Under 150 words unless the
  operator asks for more.
- **Code comments**: explain *why*, in one or two lines. A longer rationale lives once, here or in
  `AGENTS.md`, and the comment points there.
- **Docs and PR bodies**: facts, not history. Before you add a paragraph, cut one.
- **Fixes**: prefer removing code to adding a parser. If a second review round finds new edge
  cases of the mechanism you already patched, stop and ask the operator: redesign, or accept the
  gap and list it in the README's *Known gaps*.

## Developing with crew

The repo carries a crew configuration in [.claude/crew.md](.claude/crew.md), so `/crew:feature`
and `claude --agent crew:lead` work here: `lead` plans and delegates each step to a worker
subagent that edits files in this working tree. It is ordinary in-repo development, not remote
execution. With the crew hooks loaded, reads and writes go through `Read`, `Edit` and `Write`,
not the shell, and nothing is pushed until the operator runs `/crew:pr`.

## Map

Paths in *Map* and *Gotchas* are relative to `plugin/`, the directory users install.

### Hooks

Four, all in the foreground with `timeout: 5`, all exit 0; `capture.test.sh` asserts the wiring.
None spawns git or a shell beyond its Node call.

- `hooks/capture.sh`, `lib/capture.mjs`, `lib/reflect.mjs`: `UserPromptSubmit`. Exits at once
  when `CLAUDE_CODE_REMOTE=true`. `record()` upserts the session (`sid`, `cwd`, `started`, `last`)
  and, when `decide()` says so, adds a `reflect` row and prints
  `hookSpecificOutput.additionalContext` asking Claude to use `brain:reflect` after the request.
  `decide()` asks only when learning is on, the prompt matches `RULE` (a rule for later:
  "always", "never" but not "never mind", "from now on", "in this repo we", "remember that"),
  and the session has fewer than `MAX_PER_SESSION` (3) asks; the message carries the session id,
  which `propose` needs. `RULE` is a marker, not a classifier: pushback that says "never" asks
  too, and the skill stores nothing. The prompt's text is never stored. Then `prune()`.
- `hooks/load.sh`, `lib/load.mjs`: `SessionStart` and `SubagentStart`; exits in the cloud. With
  `learn` on, `select()` takes the lesson files (`readLessons()`), keeps the non-`deprecated` ones
  that are global or whose `project` is `projectName(cwd)` and that pass `safe()`, and orders
  pinned (`stable`) first, then project, then newest, within `BUDGET` (4,000 characters), as
  `additionalContext`. At `SessionStart` only, a `systemMessage`: a one-time welcome
  (`.welcomed`), and `notice()`: this machine's `changes` and lesson files whose mtime is past
  the `.noticed` file's (a git pull sets it), as "new in the vault". The first run only sets the
  mark. Errors go to `errors.log` via `logError()`.
- `hooks/guard.sh`, `lib/guard.mjs`: `PreToolUse` on `Edit|Write|MultiEdit|NotebookEdit`, in
  cloud sessions too. `refusal()` resolves the target through symlinks (`real()`), finds its
  vault (`vaultRoot()`), and compares paths without case on darwin and win32. It denies, as JSON,
  a change to a file that exists under `raw/` (a new one is fine), anything under
  `wiki/lessons/`, and, with `CLAUDE_CODE_REMOTE=true`, what steers a later session (`RULES`:
  `CLAUDE.md`, `CLAUDE.local.md`, `AGENTS.md`, `.mcp.json`, `research/topics.md`; `RULE_DIRS`:
  `.claude/`, `.brain/`). A floor, not a sandbox: Bash can still write.

### Lessons

- `lib/lessons.mjs`: the lesson files are the only store, one OKF v0.2 file per lesson,
  `L<id>.md` in `lessonsDir()` (the vault's `wiki/lessons/`, else `<brain dir>/lessons/`), with
  `index.md` rewritten from the files on each write. Frontmatter values are JSON (valid YAML), so
  `parse()` needs no YAML parser and turns CRLF into LF; the body holds no session text.
  `readLessons()` skips a file that is not a regular file of at most `MAX_BYTES` (a symlink to
  `/dev/zero` would hang the hook) or does not parse, reads `project` as a folder name (a
  pre-1.0.0 path becomes its basename), and adds `created` (`generated.at`) and `arrived`
  (mtime). `maxId()` reads file names, so a file that does not parse still holds its number.
  `writeNew()` hard-links a file into place and fails on `EEXIST`, so no file is replaced;
  `writeLesson()` takes the next number until one is free. `keyOf()` (scope,
  project, normalized text) finds a repeat. `recordChange()` adds a `changes` row and a
  `changes.log` line.
- `lib/propose.mjs`, `skills/reflect/SKILL.md`: the skill decides whether the user stated a
  lasting rule (most of the time not: plain pushback stores nothing), writes it from the user's
  own words, and runs `brain propose` with one JSON candidate (`description`, `kind`,
  `sessions`). `check()` scrubs it and decides: a secret, e-mail or IP rejects in any scope; a
  global lesson with a version, URL, path, host or script name is rejected, one that names the
  project becomes a project lesson, and its code spans may hold only a tool and flags. `store()`
  needs every session in `sessions` and in the proposing project, refuses a repeat of any lesson
  file, forgotten ones included, and writes a `draft` naming its project by folder. In a git
  vault, `main()` syncs first, so the number and the repeat check see other machines' lessons,
  then `syncLessons()`. `safe()` is what `load.mjs` checks in every file: a known kind and scope,
  20 to 300 characters on one line, text `scrub()` leaves as it is (no secret, URL, e-mail, path,
  IP or host), and for a global lesson no script, version or command with arguments.
- `lib/manage.mjs`, `commands/lessons.md`, `forget.md`, `undo.md`: `list`, `forget` (sets
  `deprecated`, `retired: "vetoed"`; the key still blocks re-learning), `pin` (`stable`,
  `verified: human:local`), `undo` (restores the `before` of this machine's latest `changes` row
  not undone; a proposal undoes to a veto), each on the files. `writeLearned()` writes
  `learned.md`, a read-only view of the global lessons. After a change, `syncLessons()`.
- `lib/db.mjs`: `brain.db` on this machine, opened with `umask 077`, the directory 700 and the
  file 600, WAL, `busy_timeout` `BUSY_MS` (2 s, under the hook's 5 s). Tables: `sessions` (sid,
  cwd, started, last), `events` (sid, ts, kind: only `reflect` now), `changes` (id, ts, lesson,
  action, before, undone). `CREATE ... IF NOT EXISTS`. `upgrade()` empties a pre-1.0.0 database
  once: it drops the old tables and view, deletes every event but `reflect`, and nulls the old
  text columns, so no prompt outlives the upgrade. `prune()` drops rows past `KEEP_DAYS` (90).
- `lib/scrub.mjs`: `scrub(text, names)`, ordered regex rules, then the project's names
  (`projectNames(cwd)`: the folder, the repo root, each remote's owner and repo, read from
  `.git/config` as a file, no git process; a worktree's `.git` file is followed through
  `commondir`). Paths need two segments.

### The vault

- `lib/vault.mjs`, `lib/init.mjs`, `commands/init.md`, `vault-template/`: a folder in Karpathy's
  LLM-wiki shape (`raw/`, `wiki/`, `outputs/`, `research/`, `backlog.md`, the rules in its
  `CLAUDE.md`). `config.json`'s `vault` names it; its `.brain/vault.json` marks it and holds the
  mode, `local` or `git`, so a cloud session with only the repository finds it (`vaultRoot()`:
  the outermost marker, so one written inside a vault makes no unguarded sub-vault).
  A vault whose marker is gone reads as none, and lessons fall back to `<brain dir>/lessons`.
  `findVault()`: the vault the session runs in, else the configured one. `/brain:init <folder>
  local|git` refuses a folder that holds brain's folder or sits inside it (real paths), and a
  `git` folder with no `.git`; copies the template's files the folder lacks (never replacing
  one); copies every lesson the vault lacks from the current and the default lessons folders with
  `writeNew()`, renumbering one whose number is taken; for a lesson the vault already holds (same
  key) it carries a forget or pin made here (`RANK`); then writes the marker and the config,
  marks every `changes` row undone, since a number may have moved, and in `git` mode syncs. The
  old folders stay.
- `commands/ingest.md`, `ask.md`, `lint.md`: the wiki's three operations. Each finds the vault
  and follows its `CLAUDE.md`, which holds the rules once and which the user may edit.
  `lib/lint.mjs` prints what a script can settle (broken `[[links]]` outside code, pages
  `index.md` does not link, orphans, no `sources`); the command reads the pages for
  contradictions and stale claims.
- `lib/research.mjs`, `commands/research.md`, `researchers.md`: the researchers. Topics are the
  `## <name>` sections of `research/topics.md` (`- every: day|week|month`, a week when unknown; a
  name starting "Example" is skipped); a run is the log's `## [YYYY-MM-DD] research | <name>`
  line, and `due()` compares calendar dates (UTC). The run itself, and `backlog.md`'s five 0-3
  scores, are the vault `CLAUDE.md`'s *Research* and *Backlog* sections. `/brain:researchers`
  prints the steps and a cloud task prompt that needs only the vault's rules, since a
  repository's plugins are not installed in cloud sessions (account plugins are); brain creates
  no task.
- `lib/sync.mjs`, `commands/sync.md`: in a `git` vault, `sync()` stops on a rebase or merge in
  progress (`midway()`) or any unmerged file (`ls-files -u`), runs `git add -A`, commits
  `brain: <what>` when something is staged, pulls with rebase and pushes. With no upstream and an
  `origin`, it fetches: when `origin` has the branch it tracks it and pulls (a second machine
  joining), else it pushes `-u origin HEAD`; with no `origin` it only commits. A failed pull that
  left a rebase is a conflict: it aborts the rebase and keeps the commit; any other failure names
  git's reason (`why()`). Each git call is bounded (`TIMEOUT_MS`, 15 s) with
  `GIT_TERMINAL_PROMPT=0`. It never forces. The vault commands, `propose`, `manage` and `init`
  run it; no hook does.

### Other

- `lib/config.mjs`, `commands/learn.md`: `config.json`. `learn`, on by default, gates the asking
  and the loading; a pre-0.12.0 file with `reflect` or `learn` on reads as on. `vault` is the
  vault folder. Older keys (`promote`) are dropped on the next write.
- `lib/paths.mjs`: `brainDir()` (`CLAUDE_BRAIN_DIR`), `projectRoot()` (nearest `.git`, else the
  folder), `projectName()` (its basename), `writeAtomic()`, `isMain()` (real paths, so a
  symlinked install runs its main).
- `tests/capture.test.sh`: the hooks end to end, then `node --test tests/*.test.mjs`
  (`brain`, `propose`, `lessons`, `vault`). Node 22.13+ is required; an older one fails the suite.

## Gotchas

- `node:sqlite` is experimental in Node 22 and prints a warning; the hooks and the commands pass
  `--disable-warning=ExperimentalWarning`. A Node without it fails to load the module, and the
  wrapper's `|| true` keeps the session going.
- A lesson number is per vault, not per machine: two machines that store a lesson between syncs
  can both write `L<n>.md`, and git reports a conflict. `propose` syncs first to keep the window
  short (README, *Known gaps*).
