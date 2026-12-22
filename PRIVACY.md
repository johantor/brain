# Privacy Policy

**Effective date:** 2026-12-22

This policy covers the `brain` plugin published from this repository and distributed through the
`johantor` marketplace.

## The short version

The plugin collects nothing. It runs on your machine, there is no server behind it, no account and
no telemetry, and no data of yours reaches the maintainers.

## Data processed on your machine

The prompt hook writes to `~/.claude/brain/brain.db` (directory mode 700, files mode 600): each
session's id, working directory and times, and how often it was asked to reflect. It never stores
a prompt's text or any tool output. Rows are deleted after 90 days. Lesson changes made on this
machine are kept there too, for undo, and logged in `~/.claude/brain/changes.log`. Lessons are
files, with secrets, URLs, e-mail addresses, paths, host names and project names scrubbed from
their text, in the vault's `wiki/lessons/` once you make one with `/brain:init`, else in
`~/.claude/brain/lessons/`. Errors go to `~/.claude/brain/errors.log` without the hook payload.
`brain.db` never goes into the vault.

## Data that leaves your machine

Only what you set up. In a `git` vault, brain commits the vault and pushes it to the remote you
chose: your lessons (a project lesson names its project by folder, not by path), your sources and
your wiki. In a `local` vault, brain pushes nothing. The researchers search and read the web
through Claude Code's own tools; brain makes no network request of its own besides `git`. In a
Claude Code cloud session, brain records nothing.

With learning on (the default; `/brain:learn off` stops it), the lessons for the current project
become part of the session's context, so Claude Code sends them to Anthropic like the rest of
that session. Claude Code itself sends your prompts to Anthropic, under
[Anthropic's Privacy Policy](https://www.anthropic.com/legal/privacy), with or without this plugin.

## Third parties

The maintainers share no data with anyone, because they receive none.

## Changes to this policy

Changes are made in this file, and its history is public in this repository's git log.

## Contact

Questions about this policy: open an issue at <https://github.com/johantor/brain/issues>. To
report a security vulnerability, follow [SECURITY.md](SECURITY.md) instead.
