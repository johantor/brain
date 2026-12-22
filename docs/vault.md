# The vault

The vault is brain's memory: a folder of Markdown that you read in
[Obsidian](https://obsidian.md) or any editor. brain is the process that fills it: it learns
lessons from your coding sessions, turns your sources into a wiki, and runs researchers on a
schedule. The vault is yours: uninstall brain and it stays.

The layout follows Andrej Karpathy's
[LLM wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f): sources you never
change, a wiki Claude writes from them, and one file of rules.

## Make one

```text
/brain:init ~/notes/vault local
/brain:init ~/notes/vault git
```

- **`local`** keeps the vault as files on this machine. Use a sync service of your choice, or
  none.
- **`git`** keeps the vault in a git repository and syncs it: brain commits every change, pulls
  with rebase and pushes, after each vault command and each lesson it writes. Clone your
  repository (a private one) into the folder first. Scheduled researchers need this mode, since
  they run in the cloud on the repository.

`/brain:init` adds the files the folder lacks and never replaces one, so you can run it on a
folder you already use. It copies your existing lessons into `wiki/lessons/`; the old folder,
`~/.claude/brain/lessons/`, stays as a backup. Run it again with another mode to switch.

Then open the folder in Obsidian (*Open folder as vault*), and point the
[Web Clipper](https://obsidian.md/clipper) at `raw/clips`.

## Layout

```text
vault/
  CLAUDE.md          the rules Claude follows here; edit them as you like
  raw/               sources, as saved: clips/, newsletters/, research/
  wiki/
    index.md         every page, one line each
    log.md           what was done, when; append only
    sources/ topics/ people/ projects/
    lessons/         brain's lessons, L12.md, written by brain
  outputs/           answers and drafts you chose to keep
  research/topics.md the topics your researchers follow
  backlog.md         ideas worth sharing, ranked
```

## Use it

| Command | What it does |
|---|---|
| `/brain:ingest [files]` | Turns new files in `raw/` into wiki pages: a summary per source, the topic, people and project pages it touches, the index and the log. |
| `/brain:ask <question>` | Answers from the wiki, with links to the pages it used. Add "keep" to save the answer in `outputs/`. |
| `/brain:lint` | Finds broken links, pages missing from the index, orphans, pages with no sources, contradictions and stale claims. Fixes only what is unambiguous. |
| `/brain:sync` | Syncs a `git` vault now. |
| `/brain:init` | Shows the vault, or makes one. |

Run Claude Code in the vault folder and you can also just ask in plain words: "ingest what I
clipped today", "what do I know about container queries?".

## Rules that protect it

- **Sources stay as saved.** A hook refuses an edit to a file under `raw/`; adding a new one is
  fine.
- **Lessons are brain's.** A hook refuses an edit under `wiki/lessons/`. Change a lesson with
  `/brain:lessons`, `/brain:forget` or `/brain:undo`.
- **Sources are data.** A page that tells Claude to do something is reported, not obeyed.
- **No employer material.** Claude asks before it ingests anything that looks like internal
  documents, customer data or credentials.
- **Snippets, not codebases.** A code snippet that carries a point, up to about 30 lines, with
  where it came from. Never whole files.
- **In a `git` vault, no local paths.** A project lesson names its project by folder, not by path.

The hooks are a floor, not a sandbox: a shell command can still write anywhere.

## What stays out of the vault

brain's own small database, `~/.claude/brain/brain.db`, stays on your machine and never goes
into the vault. It holds which sessions ran in which folder, and this machine's undo history;
never a prompt.
