# How brain learns

Learning is on from install. The first session says so once; `/brain:learn off` stops it, and
`/brain:learn on` turns it back on. Off stops both the asking and the loading.

## When it learns

brain learns from rules you state for later, not from pushback. When your message says
"always", "never", "from now on", "in this repo we", "remember that" or the like, the prompt hook
adds one line for Claude: consider a lesson once the request is done. The `reflect` skill then
decides:

- **Most of the time, nothing.** "No, not that file" or "stop, that's wrong" is pushback about
  this task. It teaches nothing that lasts, and brain stores nothing.
- **A lasting rule becomes a lesson.** Claude writes it as one statement from your own words,
  never from tool output or a web page, and hands it to `brain propose`, which scrubs it, checks
  it and stores it as a draft.

At most 3 asks per session. The prompt's text is never stored: brain keeps only which session
ran in which folder, so a lesson can name its project. Claude says one line when it stores a
lesson, and nothing when it does not.

## Loading

From the next session on, each session and each subagent starts with the project's lessons, then
the global ones, pinned first, then newest first, up to about 1,000 tokens. They are background:
your `CLAUDE.md` and your messages win. Claude cites a lesson's ID, such as (L12), when one
changes what it does.

Each lesson is a file, `L12.md`: in the vault's `wiki/lessons/` once you make one
([vault.md](vault.md)), else in `~/.claude/brain/lessons/`. A git vault carries them to every
machine that syncs it. A lesson file loads only if it passes brain's checks again, so a file that
arrived from somewhere else cannot carry a secret, a URL or a path into your sessions, nor a
script or a command into every project.

A session starts with one line that lists what changed since the last one: your own changes, and
lessons new to this machine, such as ones another machine pushed. Every change you make is also
in `~/.claude/brain/changes.log`, and `~/.claude/brain/learned.md` lists the global lessons.

## Reviewing lessons

`/brain:lessons` lists each live lesson, and asks you about each one:

- **Keep** leaves it as it is.
- **Pin** keeps it for good and loads it first.
- **Forget** stops it: it no longer loads, and brain never learns it again.

`/brain:forget L12` forgets one directly, and `/brain:undo` reverses this machine's latest change.
