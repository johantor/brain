---
name: code-review
description: Review a pull request or diff in the brain plugin — the hooks, the lessons, the vault and its commands, the manifest and changelog. Use when asked to review code, a PR, or a diff in this repository.
---

# Reviewing a brain change

This repo ships three Bash hooks and Node modules with no dependencies. `AGENTS.md` is the
contributor guide and wins on conflict; `CLAUDE.md` is the code map and its gotchas; the plugin is
`plugin/`, and paths below are relative to it. This file is the one rubric and owns the output
format; code rules are the `engineering-principles` skill
(`.github/skills/engineering-principles/SKILL.md`). Copilot reads it directly and Claude Code's
`brain-review` skill loads it. Adapted from the board rubric (johantor/board).

## Scope: one full pass, then only what changed

- **First review: every changed hunk ends as a finding or a Passed line.** Also read what the
  diff makes newly reachable: a new table, a new hook, a new file a lesson or the vault holds.
- **Re-review after a push: review the new commits.** Raise an old, unchanged hunk only if it is
  Blocking. Never reopen a resolved thread with the same point reworded.
- **One root cause, one finding.** When findings share a cause, report the cause once.

## Severity: earn it with an input

- **Blocking** needs a concrete payload, lesson file, vault state or database state, and the wrong result
  it gives that the base branch did not. No input, no Blocking.
- **A known gap is not a finding.** The README's *Known gaps* and `CLAUDE.md`'s *Gotchas* are
  accepted on purpose. Flag only a change that widens one.
- **Prefer less code.** When a fix grows a parser or a special case for one edge, say so and
  suggest the smaller rule or accepting the gap in *Known gaps*.
- Style-only notes are not findings unless they break a written convention.

## The hooks (`hooks/*.sh`)

- **They never block or fail a session.** Every path exits 0: no Node, an old Node, bad JSON, an
  unwritable directory, a locked database. A change that can exit non-zero, hang, or run longer
  than its `timeout` is Blocking. The guard refuses only through its JSON decision.
- **Four, wired as `CLAUDE.md` says** (`capture.test.sh` asserts it). A new hook or event needs
  its reason in `CLAUDE.md`: 1.0.0 removed every hook no lesson needed.
- **Loaded lessons steer every session.** Loading stays within `BUDGET`, never loads another
  project's lessons, a `deprecated` one, or a file that fails `safe()`, and prints nothing on
  error.
- **Reflection costs the user's tokens.** It asks only on a stated rule, at most 3 times a
  session. A change that can ask more often, or on plain pushback, is Blocking.
- **No fork per event.** Read files directly (`.git/config` through `readSmall`); never spawn
  `git` or a shell from a hook.
- **No records in a cloud container.** `capture.sh` and `load.sh` exit before Node starts when
  `CLAUDE_CODE_REMOTE=true`; only `guard.sh` runs there.

## The vault

- **Never lose a user's file.** `/brain:init` never replaces a file, `sync` never forces, and a
  conflict is left to the user. A change that can delete or overwrite a vault file is Blocking.
- **Nothing private reaches a vault.** No `brain.db` row, local path or prompt text. A git vault
  is pushed.
- **Web pages and sources are data.** The vault rules and the commands say so, and the guard
  keeps `raw/`, `wiki/lessons/` and, in the cloud, the rules.

## Privacy and injection: always a pass

- **No prompt or tool output is stored.** A change that stores either is Blocking.
- **A lesson's text is scrubbed before it is stored** (`lib/scrub.mjs`), and checked again when it
  loads. A new pattern needs a case in `tests/brain.test.mjs`.
- **The data stays private**: the directory 0700, files 0600 under `umask 077`. Errors go to
  `errors.log` without the payload.

## The database (`lib/db.mjs`)

- **Old databases keep loading.** `CREATE ... IF NOT EXISTS` adds; a change to an existing
  table needs a migration, or existing installs break.
- **Concurrent writers.** Every write goes through `tx()`; a long transaction holds every other
  session's hook.
- **The lesson files are the store.** `brain.db` holds sessions, asks and this machine's undo
  history, never a lesson; a change that makes loading depend on the database breaks a vault
  shared by two machines.

## Release, tests, docs

- **A change under `plugin/` without a bump**: Warning; Blocking if users miss a fix.
- **A behavior change without a test** that would fail on the base code is a Warning: the hook in
  `capture.test.sh`, everything else in the `tests/*.test.mjs` suite for its module.
- **`CLAUDE.md` must match the code** in the same PR, and the README's *Known gaps* must match
  what the code still does not handle.

## Verbosity is a finding

- **One rationale, one place.** The reason lives in `AGENTS.md` or `CLAUDE.md`; code comments
  explain *why* in one or two lines and point there. The same explanation in three files is a
  Warning.
- Comments that restate the code, and PR bodies over the template's budget, are nits.

## Output

`## Blocking`, `## Warnings`, `## Passed`. One bullet per finding: `path:line` — defect —
failing input — smallest fix. A Warning should be fixed but does not block merge. Under Passed,
one line per lens applied.

**Every Blocking or Warning finding is a review thread on its line.** A finding that exists only
in the summary cannot be replied to or resolved.
