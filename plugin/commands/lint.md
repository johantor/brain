---
description: "Check your vault's wiki: broken links, pages missing from the index, orphans, pages with no sources, contradictions and stale claims. Fixes only what is unambiguous."
---

1. Run this with the Bash tool:

   ```bash
   node --disable-warning=ExperimentalWarning "${CLAUDE_PLUGIN_ROOT}/lib/lint.mjs"
   ```

   If it fails, show its message and stop. Otherwise it prints four sections; the folder it
   checked is the vault.

2. Read `<vault>/CLAUDE.md` and follow its *Lint* section.

3. Fix the broken links and the missing index lines when the right target is clear. Report the
   rest; do not delete a page.

4. Then read the topic pages for what a script cannot see: claims that contradict each other
   with no `Conflict` callout, near-duplicate pages, and claims on fast-moving topics whose
   newest source is more than 6 months old. Report each with its page.

5. Add the `log.md` entry, then run `node --disable-warning=ExperimentalWarning "${CLAUDE_PLUGIN_ROOT}/lib/sync.mjs" lint` with the
   Bash tool. End with a short report: fixed, to review, clean, and the sync line.
