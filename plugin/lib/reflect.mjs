// The UserPromptSubmit decision: ask Claude to consider a lesson or not. A lesson comes only
// from a rule the user states for later ("always", "never", "from now on", "in this repo we"),
// never from plain pushback: a "no, not that file" teaches nothing that lasts (#38). Code
// decides when; the agent drafts, and propose.mjs decides what is stored.

export const MAX_PER_SESSION = 3;

// A cheap marker, not a classifier: pushback that happens to say "never" or "always" asks too,
// and the reflect skill then stores nothing.
export const RULE = /\b(always|never(?! mind)(?!-)|from now on|going forward|in (?:this|our) (?:repo|repository|project|codebase|team)|remember (?:that|to)|every time|whenever you|we (?:always|never|don'?t use|prefer)|i (?:always )?prefer|don'?t ever|stop (?:using|doing))\b/i;

// Returns the additionalContext to add to the prompt, or null. The caller records the ask, so a
// session gets at most MAX_PER_SESSION.
export function decide(prompt, { enabled, asked, sid }) {
  if (!enabled || typeof prompt !== 'string' || asked >= MAX_PER_SESSION) return null;
  if (!RULE.test(prompt)) return null;
  // The id goes in the message: brain propose ties the lesson to this session, and Claude has no other way to know it.
  return `brain: the user may have stated a rule for later sessions (session ${sid}). After you finish their request, use the brain:reflect skill.`;
}
