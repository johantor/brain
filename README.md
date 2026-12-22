# brain

[![Validate](https://github.com/johantor/brain/actions/workflows/validate.yml/badge.svg)](https://github.com/johantor/brain/actions/workflows/validate.yml)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)

**A second brain for Claude Code.** brain is a
[Claude Code](https://code.claude.com/docs/en/overview) plugin. It keeps a vault of Markdown you
read in [Obsidian](https://obsidian.md): it turns your sources into a wiki, runs researchers that
follow your topics and rank what is worth sharing, and keeps the rules you give Claude in your
coding sessions, loading them into every later one. The vault design is
[#38](https://github.com/johantor/brain/issues/38).

```bash
claude plugin marketplace add johantor/plugins
claude plugin install brain@johantor
```

Then, in Claude Code, make a vault:

```text
/brain:init ~/notes/vault local
```

Site: <https://johantor.github.io/brain/>

## Three parts

- **brain is the process.** It runs inside Claude Code: commands that ingest, answer, lint and
  research, and three small hooks that keep your rules and guard the vault.
- **The vault is the memory.** A folder of Markdown in the shape of Karpathy's
  [LLM wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f): `raw/` sources
  kept as saved, a `wiki/` Claude writes from them, your lessons, research topics and a backlog.
  It is yours; uninstall brain and it stays.
- **Obsidian is the window.** You browse, link and read the vault there, or in any editor.

## The vault

| Command | What it does |
|---|---|
| `/brain:init <folder> local\|git` | Makes a folder the vault, or shows it. `git` keeps it in a repository brain syncs. |
| `/brain:ingest [files]` | Turns new sources in `raw/` into wiki pages, the index and the log. |
| `/brain:ask <question>` | Answers from the wiki, with links. Add "keep" to save the answer. |
| `/brain:lint` | Finds broken links, orphans, missing sources, contradictions and stale claims. |
| `/brain:sync` | Syncs a `git` vault now; brain also does it after each vault command and lesson. |

Details: [docs/vault.md](docs/vault.md).

## Researchers

| Command | What it does |
|---|---|
| `/brain:research add <topic>` | Follows a topic, and runs it once. |
| `/brain:research [<topic>]` | Runs the topics that are due, or one topic now. |
| `/brain:researchers` | Shows how to run them on a schedule, as a cloud task on a `git` vault. |

Each run searches the web, files the finds under `raw/research/`, writes them into the wiki, and
ranks `backlog.md`: ideas for a talk, a post or your colleagues, scored on how new, relevant,
well sourced and timely they are. It never posts anything. Details:
[docs/research.md](docs/research.md).

## Lessons

When you state a rule for later in a coding session ("always use pnpm", "in this repo we keep
components in src/ui", "from now on, tests first"), Claude considers keeping it as a lesson once
your request is done. Plain pushback ("no, not that file") teaches nothing that lasts, and Claude
stores nothing from it. Each lesson is a file in the vault's `wiki/lessons/`, loaded into every later session and
subagent: this project's first, then the global ones. Claude cites one as (L12) when it changes
what it does.

| Command | What it does |
|---|---|
| `/brain:lessons` | Review each lesson: keep, pin or forget. |
| `/brain:forget L12` | Stop a lesson for good. |
| `/brain:undo` | Reverse this machine's latest change to a lesson. |
| `/brain:learn on\|off` | Turn learning and loading on or off. |

Details: [docs/learning.md](docs/learning.md).

## Privacy

brain never stores your prompts. Its small database on your machine holds which session ran in
which folder, and your undo history; it never goes into the vault. Lessons are scrubbed of
secrets, URLs and paths, and name a project by its folder. Data leaves your machine only where
you set it to: a `git` vault is pushed to the remote you chose, and researchers search the web
through Claude Code. Details: [docs/records.md](docs/records.md), [SECURITY.md](SECURITY.md) and
[PRIVACY.md](PRIVACY.md).

## Requirements

- [Claude Code](https://code.claude.com/docs/en/overview) with plugin support.
- Node.js 22.13 or later on the `PATH` that Claude Code's hooks see, for `node:sqlite`. With an
  older Node, the hooks do nothing.
- On Windows, Git for Windows, so that the hooks run in Git Bash.
- For a `git` vault, git, with push access to the vault's repository set up outside brain: brain
  never asks for a password.

`CLAUDE_BRAIN_DIR` (default `~/.claude/brain`) sets where brain's own files live. Uninstalling
leaves them and the vault; delete them to remove them.

## Upgrading from 0.x

1.0.0 removes the session records and everything built on them: `/brain:report`, the `brain`
skill, Promote, brain skills, and the friction hooks. Your lessons stay and keep loading; a
lesson that named its project by path now matches by the folder name. A brain skill already
installed in `~/.claude/skills/brain-*` stays until you delete it.

## Known gaps

- The scrubber works from pattern lists. A secret in an unknown format, a host under an unlisted
  top-level domain, or a client name that is not the folder, repo or remote name stays in a
  lesson's text. A path is scrubbed from two segments up.
- A rule is spotted by words such as "always", "never" and "from now on". One worded otherwise
  starts no reflection; ask Claude to "remember that …" instead.
- `brain propose` cannot prove that a lesson's words came from you and not from a page Claude
  read. It blocks the forms an injected rule takes (scripts, URLs, paths, commands with
  arguments), at storing and again at loading, and the line at each session start lists new
  lessons.
- Two projects in folders with the same name share their project lessons.
- The vault's hooks are a floor, not a sandbox: they stop an edit through Claude's file tools, not
  a shell command that writes there.
- A `git` vault commits everything in it, your own notes included, at each sync. The hooks run no
  git, so the vault syncs only after a vault command or a lesson. Two machines that write a lesson
  or edit the same page between syncs meet a conflict, which brain leaves to you.
- Researchers follow the vault's rules, not code: a run can save a weak source or rank an idea
  oddly. Check the finds in `raw/research/` and the backlog's scores.
- A scheduled cloud task cannot be created by brain. `/brain:researchers` gives the steps.
- Node prints that `node:sqlite` is experimental. The hook hides the warning; the API could
  still change in a later Node.

## Documentation

- [docs/vault.md](docs/vault.md): making a vault, its layout, and the commands that work it.
- [docs/research.md](docs/research.md): researchers, the backlog, and running them on a schedule.
- [docs/learning.md](docs/learning.md): when brain learns, loading, and reviewing lessons.
- [docs/records.md](docs/records.md): what brain keeps on your machine, and its hooks.
- [AGENTS.md](AGENTS.md): contributing, validating and releasing.
- [SECURITY.md](SECURITY.md): how brain protects your data, and how to report a vulnerability.
- [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
- [board](https://github.com/johantor/board): every Claude Code session on one local board.

## License

[Apache-2.0](LICENSE). The plugin collects no data and sends nothing to the maintainers; see
[PRIVACY.md](PRIVACY.md). An independent project, not affiliated with or endorsed by Anthropic.
