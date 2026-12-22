// PreToolUse for Edit, Write, MultiEdit and NotebookEdit: in a vault (#38), refuses to change
// a file under raw/, which holds sources as saved (a new file there is fine), or under
// wiki/lessons/, which brain owns. Bash can still write: this is a floor, not a sandbox.
import fs from 'node:fs';
import path from 'node:path';
import { isMain } from './paths.mjs';
import { vaultRoot } from './vault.mjs';

const LESSONS = path.join('wiki', 'lessons') + path.sep;

// The reason to refuse, or null.
export function refusal(payload) {
  const input = payload?.tool_input ?? {};
  const target = input.file_path ?? input.notebook_path;
  if (typeof target !== 'string' || !target) return null;
  const file = path.resolve(payload.cwd ?? process.cwd(), target);
  const root = vaultRoot(file);
  if (!root) return null;
  const rel = path.relative(root, file);
  if (rel.startsWith(`raw${path.sep}`) && fs.existsSync(file)) {
    return 'brain: raw/ keeps each source as it was saved. Add a new file there, or write what you made of it under wiki/ (see the vault CLAUDE.md).';
  }
  if (rel.startsWith(LESSONS)) {
    return 'brain: wiki/lessons/ is written by brain. Change a lesson with /brain:lessons, /brain:forget or /brain:undo.';
  }
  return null;
}

export function main(input = fs.readFileSync(0, 'utf8')) {
  let payload;
  try {
    payload = JSON.parse(input);
  } catch {
    return;
  }
  const reason = refusal(payload);
  if (reason) {
    console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } }));
  }
}

if (isMain(process.argv[1], import.meta.url)) main();
