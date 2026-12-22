# What brain keeps, and its hooks

## On this machine

`~/.claude/brain/` (mode 700, files 600; `CLAUDE_BRAIN_DIR` moves it):

| File | What it holds |
|---|---|
| `brain.db` | Each session's id, folder and times, so a lesson can name its project; how often a session was asked to reflect; this machine's lesson changes, for `/brain:undo`. Never a prompt's text. Kept 90 days. |
| `config.json` | `learn` on or off, and the vault folder. |
| `changes.log` | One line per lesson change you made here. |
| `learned.md` | The global lessons, to read. |
| `lessons/` | The lessons, until you make a vault; then a backup. |
| `errors.log` | What went wrong in a hook, without its payload. |

With a vault, the lessons live in its `wiki/lessons/` ([vault.md](vault.md)).

## The hooks

| Hook | Event | What it does |
|---|---|---|
| `capture.sh` | `UserPromptSubmit` | Records the session. When your message states a rule for later, adds one line asking Claude to consider a lesson ([learning.md](learning.md)). |
| `load.sh` | `SessionStart`, `SubagentStart` | Loads the lessons for the project, and at session start one line about what changed. |
| `guard.sh` | `PreToolUse` on file edits | In a vault, refuses an edit to a saved source under `raw/` or to a lesson. In a cloud session, also to the vault's rules. |

All run in the foreground for up to 5 seconds, and none fails a session: no Node, a bad payload
or a locked database all let the session go on. In a Claude Code cloud session, `capture.sh` and
`load.sh` do nothing; only the guard runs there. The hooks never run `git`: a vault syncs from the
commands.
