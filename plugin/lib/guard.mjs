// PreToolUse for Edit, Write, MultiEdit and NotebookEdit: in a vault (#38), refuses to change
// a file under raw/, which holds sources as saved (a new file there is fine), or anything under
// wiki/lessons/, which brain owns. In a cloud session, where a scheduled researcher reads the
// web unattended, it also keeps what steers later sessions: the vault's rules, .claude/, .brain/.
// Bash can still write: this is a floor, not a sandbox.
import fs from 'node:fs';
import path from 'node:path';
import { isMain } from './paths.mjs';
import { vaultRoot } from './vault.mjs';

// macOS and Windows match file names without case, so `RAW/a.md` is the real raw/a.md there.
const FOLD = ['darwin', 'win32'].includes(process.platform);
const fold = (s) => (FOLD ? s.toLowerCase() : s);
// What steers a later session in the vault, or on the user's machine after a pull.
const RULES = ['CLAUDE.md', 'CLAUDE.local.md', 'AGENTS.md', '.mcp.json', path.join('research', 'topics.md')];
const RULE_DIRS = ['.brain', '.claude'];

// The path with its existing part resolved through symlinks, so a link into raw/ is caught.
function real(file) {
  let head = file;
  const rest = [];
  while (!fs.existsSync(head)) {
    const up = path.dirname(head);
    if (up === head) return file;
    rest.unshift(path.basename(head));
    head = up;
  }
  try {
    return path.join(fs.realpathSync(head), ...rest);
  } catch {
    return file;
  }
}

// The reason to refuse, or null.
export function refusal(payload, { remote = process.env.CLAUDE_CODE_REMOTE === 'true' } = {}) {
  const input = payload?.tool_input ?? {};
  const target = input.file_path ?? input.notebook_path;
  if (typeof target !== 'string' || !target) return null;
  const file = real(path.resolve(typeof payload.cwd === 'string' ? payload.cwd : process.cwd(), target));
  const root = vaultRoot(file);
  if (!root) return null;
  const rel = fold(path.relative(fs.realpathSync(root), file));
  const under = (dir) => rel.startsWith(fold(dir) + path.sep);
  if (under('raw') && fs.existsSync(file)) {
    return 'brain: raw/ keeps each source as it was saved. Add a new file there, or write what you made of it under wiki/ (see the vault CLAUDE.md).';
  }
  if (under(path.join('wiki', 'lessons'))) {
    return 'brain: wiki/lessons/ is written by brain. Change a lesson with /brain:lessons, /brain:forget or /brain:undo.';
  }
  if (remote && (RULES.some((r) => rel === fold(r)) || RULE_DIRS.some(under))) {
    return "brain: in a cloud session the vault's rules stay as they are: CLAUDE.md, research/topics.md, .claude/ and .brain/. Change them in your own session.";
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
