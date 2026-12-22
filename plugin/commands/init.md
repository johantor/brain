---
description: "Make a folder brain's vault, an Obsidian-readable knowledge base that holds your lessons, sources and wiki, or show the current one. local keeps it as files; git keeps it in a repository you sync."
---

Run this one command with the Bash tool. Add `<folder> local` or `<folder> git` after it only
when the user gave a folder in `$ARGUMENTS`. With a folder but no mode, ask which mode they want
first: `local` (files only) or `git` (the folder is a git repository they push; needed for
scheduled researchers).

```bash
node --disable-warning=ExperimentalWarning "${CLAUDE_PLUGIN_ROOT}/lib/init.mjs"
```

Report its output as printed. When it set up a vault, add the next steps in three short lines:
open the folder in Obsidian (*Open folder as vault*); point the Web Clipper at `raw/clips`; drop
a source into `raw/` and say "ingest". In `git` mode, add that a project lesson names its project
by folder, not by path, since the repository leaves the machine.
