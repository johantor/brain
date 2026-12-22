---
description: "Turn brain's learning on or off, or show whether it is on. On (the default), brain considers a lesson when you state a rule for later, and loads lessons at session start."
---

Run this one command with the Bash tool. Add `on` or `off` after it only when the user gave one
in `$ARGUMENTS`:

```bash
node --disable-warning=ExperimentalWarning "${CLAUDE_PLUGIN_ROOT}/lib/config.mjs" learn
```

Report its one line of output as printed. When it turned learning off, add one sentence: brain
drafts and loads no lessons until `/brain:learn on`; the vault commands still work.
