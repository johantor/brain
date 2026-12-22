---
description: "Sync a git vault now: commit every change in it, pull with rebase, and push. brain also does this at each session start and after each vault command."
---

Run this one command with the Bash tool:

```bash
node "${CLAUDE_PLUGIN_ROOT}/lib/sync.mjs"
```

Report its one line as printed. If it reports a conflict or a rebase in progress, tell the user to
resolve it in the vault with git, and do not run git yourself to fix it.
