---
description: "Answer a question from your vault's wiki, with links to the pages it used. Add \"keep\" to save the answer in outputs/."
---

1. Find the vault with the Bash tool:

   ```bash
   node --disable-warning=ExperimentalWarning "${CLAUDE_PLUGIN_ROOT}/lib/vault.mjs"
   ```

   If it fails, show its message and stop.

2. Read `<vault>/CLAUDE.md` and follow its *Ask* section. The question is `$ARGUMENTS`.

3. Read `wiki/index.md` first, then only the pages you need. Answer from them, and link each one
   as `[[page]]`. Say plainly when the vault holds no answer, and mark anything you add from
   your own knowledge.

4. If the user asked to keep the answer (the word "keep" in `$ARGUMENTS`, or later in the
   conversation), save it as the vault's rules say and name the file. Then run
   `node --disable-warning=ExperimentalWarning "${CLAUDE_PLUGIN_ROOT}/lib/sync.mjs" answer` with the Bash tool, and report its line.
