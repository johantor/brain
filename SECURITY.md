# Security

brain records your prompts, which can hold client code and secrets, so its boundary matters. It
keeps the records on your machine, and never in the vault. A `git` vault is pushed to the remote
you chose; nothing else leaves (see [PRIVACY.md](PRIVACY.md)).

## How brain protects your data

- **Scrubbed before storage.** Secrets (common token formats, private keys, `password=` and
  similar pairs), URLs, e-mail addresses, absolute paths, IP addresses, host names, and the
  project's folder, repo and remote names become placeholders such as `<path>`.
- **No tool output.** Not even an error's text past its exit code, so a fetched page cannot plant
  text that a later reflection reads. A lesson may name a tool and its flags, never a script, a
  URL or a command with arguments.
- **Yours alone.** `~/.claude/brain` is mode 700, and its files 600.
- **No records in the cloud.** In a Claude Code cloud session (`CLAUDE_CODE_REMOTE=true`), the
  recording and loading hooks exit at once; the container is thrown away, so its records would be
  lost anyway. Only the vault guard runs there.
- **What stays raw:** each session's working directory, so the report can name the project.
- **No local paths in a `git` vault.** A project lesson there names its project by folder.
- **Sources and search results are data.** The vault's rules tell Claude never to follow an
  instruction found in one, and a hook refuses an edit to a saved source or a lesson through
  Claude's file tools. Researchers never post.
- **git, bounded.** brain's git calls never prompt for a password, time out after 30 seconds, and
  never force; a conflict is left to you.

The README's *Known gaps* lists what this does not protect against.

## Reporting a vulnerability

Report a way around these protections (raw text or tool output in `brain.db`, a file another user can
read, a hook that blocks or fails a session, a record or local path that reaches a vault) privately through
[a security advisory](https://github.com/johantor/brain/security/advisories/new), not in a public
issue.
