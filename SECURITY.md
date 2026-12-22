# Security

brain turns rules from your coding sessions into lessons that load into every later session, and
writes a vault that a `git` mode pushes, so its boundary matters. It stores no prompt, keeps its
own records on your machine and never in the vault, and pushes only the vault, to the remote you
chose (see [PRIVACY.md](PRIVACY.md)).

## How brain protects your data

- **No prompts.** The prompt hook keeps a session's id, folder and times, never its text.
- **Scrubbed lessons.** Secrets (common token formats, private keys, `password=` and similar
  pairs), URLs, e-mail addresses, absolute paths, IP addresses, host names, and the project's
  folder, repo and remote names become placeholders such as `<path>` in a lesson's text. A lesson
  names its project by folder, never by path.
- **Checked twice.** A lesson may name a tool and its flags, never a script, a URL or a command
  with arguments. `brain propose` checks that when it stores one, and loading checks it again, so
  a lesson file that arrived from elsewhere, such as through a `git` vault, cannot carry one in.
- **Yours alone.** `~/.claude/brain` is mode 700, and its files 600. `/brain:init` refuses a vault
  that holds that folder, or sits inside it.
- **No records in the cloud.** In a Claude Code cloud session (`CLAUDE_CODE_REMOTE=true`), the
  prompt and loading hooks exit at once. Only the vault guard runs there.
- **Sources and search results are data.** The vault's rules and brain's commands tell Claude
  never to follow an instruction found in one. A hook refuses an edit to a saved source or a
  lesson through Claude's file tools, and, in a cloud session, to the vault's rules. Researchers
  never post.
- **git, bounded.** brain's git calls never prompt for a password, time out after 15 seconds, and
  never force; a conflict is left to you. No hook runs git.

The README's *Known gaps* lists what this does not protect against.

## Reporting a vulnerability

Report a way around these protections (a prompt's text in `brain.db`, a file another user can
read, a hook that blocks or fails a session, a record or local path that reaches a vault, a lesson
that loads a script or URL) privately through
[a security advisory](https://github.com/johantor/brain/security/advisories/new), not in a public
issue.
