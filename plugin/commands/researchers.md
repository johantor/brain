---
description: "Set up brain's researchers to run on a schedule, as a Claude Code cloud task on your git vault's repository. Prints the steps and the task's prompt."
---

1. Find the vault with the Bash tool, and its mode:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/lib/init.mjs"
   ```

   If it reports no vault, or a `local` one, say that scheduled researchers run in the cloud on
   the vault's repository, so they need a `git` vault (`/brain:init <folder> git`), and stop.

2. Read the vault's `research/topics.md`. If it lists no topic but the example, say so and offer
   `/brain:research add <topic>` first.

3. Give the user these steps, in this order, with the prompt in a code block they can copy:

   - Open <https://claude.ai/code/routines> (or run `/schedule` in Claude Code), and create a
     task on the vault's repository, at least an hour apart; daily suits most topics, since each
     topic's own `every:` decides whether it runs.
   - The prompt:

     ```text
     You are in my brain vault. Read CLAUDE.md and follow its Research and Backlog sections.
     Run each topic in research/topics.md that is due: a topic is due when wiki/log.md has no
     "## [YYYY-MM-DD] research | <name>" entry within its "every:" interval. Run at most 3
     topics. Never post anything anywhere. Commit with the message "brain: research" and push
     to the default branch.
     ```

   - Let the task push to the vault's default branch. If it opens a branch instead, merge it;
     the next vault command, or `/brain:sync`, pulls it.
   - To have brain's raw/ guard in the task too, add brain to the claude.ai account at
     <https://claude.ai/customize/plugins>. The task works without it, from the vault's rules.

4. Say that brain cannot create the task itself, and that the first run is the test: check its
   finds in `raw/research/` and the ranked `backlog.md`.
