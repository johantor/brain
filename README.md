# brain

[![Validate](https://github.com/johantor/brain/actions/workflows/validate.yml/badge.svg)](https://github.com/johantor/brain/actions/workflows/validate.yml)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)

**A second brain for Claude Code.** brain is a
[Claude Code](https://code.claude.com/docs/en/overview) plugin. It learns from your corrections in
every coding session, keeps what it learns in a vault of Markdown you read in
[Obsidian](https://obsidian.md), turns your sources into a wiki, and runs researchers that follow
your topics and rank what is worth sharing. The design is
[#3](https://github.com/johantor/brain/issues/3), the vault [#38](https://github.com/johantor/brain/issues/38).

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

- **brain is the process.** It runs inside Claude Code: hooks that learn from your sessions, and
  commands that ingest, answer, lint and research.
- **The vault is the memory.** A folder of Markdown in the shape of Karpathy's
  [LLM wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f): `raw/` sources
  kept as saved, a `wiki/` Claude writes from them, your lessons, research topics and a backlog.
  It is yours; uninstall brain and it stays.
- **Obsidian is the window.** You browse, link and read the vault there, or in any editor.

## How it learns

1. **It records.** Hooks write your prompts (scrubbed), failed calls, denied permissions and token
   use to a local SQLite file. Tool output is never stored.
2. **It reflects.** After you correct Claude ("no, …", "wrong"), press Esc and say something else,
   or deny a permission, the next clean stop asks Claude to draft at most two lessons from your
   own words.
3. **It loads.** Each session and each subagent starts with the project's lessons, then the global
   ones. Claude cites a lesson as (L12) when it changes what Claude does.
4. **You decide.** `/brain:lessons` shows how often each lesson was cited and how often its
   mistake happened again, and asks you to keep, pin or forget it.

Lessons live in the vault as `wiki/lessons/L12.md`, or in `~/.claude/brain/lessons/` until you
make one. Learning is on from install. `/brain:learn off` stops the drafting and the loading; the
records continue. Details: [docs/learning.md](docs/learning.md) and
[docs/records.md](docs/records.md).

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

## Records and lessons

| Command | What it does |
|---|---|
| `/brain:report [--days N]` | Sessions, failures, denials and tokens per project and per agent, and lesson evidence. |
| `/brain:lessons` | Review each lesson with its evidence: keep, pin, forget, or promote one to its plugin. |
| `/brain:forget L12` | Stop a lesson for good. `S<n>` removes a brain skill. |
| `/brain:undo` | Reverse brain's latest change to a lesson. |
| `/brain:learn on\|off` | Turn learning on or off. |
| `/brain:promote [<plugin>@<marketplace> on\|off]` | List or change the plugins Promote may draft issues for. |

You can also ask in plain words: "what keeps failing in this repo?", "where do my tokens go?",
"what should go in my global CLAUDE.md?". The `brain` skill answers from the records, read-only.

## Privacy

brain keeps your records on your machine. It scrubs secrets, URLs, paths and project names before
it stores a prompt, never stores tool output, and never puts the records in the vault. Data leaves
your machine only where you set it to: a `git` vault is pushed to the remote you chose, and
researchers search the web through Claude Code. Details: [SECURITY.md](SECURITY.md) and
[PRIVACY.md](PRIVACY.md).

## Requirements

- [Claude Code](https://code.claude.com/docs/en/overview) with plugin support.
- Node.js 22.13 or later on the `PATH` that Claude Code's hooks see, for `node:sqlite`. With an
  older Node, the hooks do nothing.
- On Windows, Git for Windows, so that `capture.sh` runs in Git Bash.
- For a `git` vault, git, with push access to the vault's repository set up outside brain: brain
  never asks for a password.

`CLAUDE_BRAIN_DIR` (default `~/.claude/brain`) sets where the records live, and
`CLAUDE_CONFIG_DIR` (default `~/.claude`) where the transcripts are read from. Uninstalling leaves
`~/.claude/brain`; delete it to remove the records.

## Known gaps

- The scrubber works from pattern lists. A secret in an unknown format, a host under an unlisted
  top-level domain, or a client name that is not the folder, repo or remote name stays in the text.
  A path is scrubbed from two segments up: `/client` alone stays, since it looks like a slash
  command. A path with a space keeps the part after the space.
- A correction is spotted by its first words ("no", "wrong", "actually") or by an Esc before it.
  One worded otherwise after a turn that finished starts no reflection. "no worries", or a message
  sent while Claude is still working, can start one that drafts nothing.
- An approved call that is still running, or an identical call that runs once after two requests,
  counts as a denial until it finishes.
- `brain propose` cannot prove that a lesson's words came from you and not from a page Claude
  read. It blocks the forms an injected rule takes (scripts, URLs, paths, commands with
  arguments), and the line at each session start lists new lessons.
- brain does not prove that a lesson helps. A lesson that prevents a mistake without a citation
  shows nothing, and a repeat is found only after a correction or a denied call. A citation by a
  subagent that made no tool call reads as `subagent`, without its name.
- Promote finds a plugin's repository only for an installed plugin: one loaded with
  `--plugin-dir` never gets Promote.
- Lessons are grouped into a skill by the tool they name, not by subject. brain does not rewrite a
  skill that does not trigger; it retires it after 30 days.
- The vault's hooks are a floor, not a sandbox: they stop an edit to a source or a lesson through
  Claude's file tools, not a shell command that writes there.
- A `git` vault commits everything in it, your own notes included, at each sync. The hooks run no
  git, so the vault syncs only after a vault command or a lesson, never on its own. Two machines
  that edit the same page between syncs meet a conflict, which brain leaves to you.
- Researchers follow the vault's rules, not code: a run can save a weak source or rank an idea
  oddly. Check the finds in `raw/research/` and the backlog's scores.
- A scheduled cloud task cannot be created by brain. `/brain:researchers` gives the steps.
- The transcript format is not documented. A Claude Code update can break the scan; the hooks keep
  working.
- Node prints that `node:sqlite` is experimental. The hook hides the warning; the API could
  still change in a later Node.

## Documentation

- [docs/vault.md](docs/vault.md): making a vault, its layout, and the commands that work it.
- [docs/research.md](docs/research.md): researchers, the backlog, and running them on a schedule.
- [docs/learning.md](docs/learning.md): reflection, loading, reviewing lessons, brain skills.
- [docs/records.md](docs/records.md): what is recorded, the report, the hooks and the scan.
- [AGENTS.md](AGENTS.md): contributing, validating and releasing.
- [SECURITY.md](SECURITY.md): how brain protects your data, and how to report a vulnerability.
- [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
- [board](https://github.com/johantor/board): every Claude Code session on one local board.

## License

[Apache-2.0](LICENSE). The plugin collects no data and sends nothing to the maintainers; see
[PRIVACY.md](PRIVACY.md). An independent project, not affiliated with or endorsed by Anthropic.
