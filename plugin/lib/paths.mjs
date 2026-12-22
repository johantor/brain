// Where brain keeps its data, and the shared file helpers. A fixed directory, not
// CLAUDE_PLUGIN_DATA: a command run from a terminal must find the same files the hooks write.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Node resolves import.meta.url through symlinks, but argv[1] keeps the path as
// typed: a symlinked ~/.claude or --plugin-dir must still match.
export function isMain(argv1, metaUrl) {
  if (!argv1) return false;
  try {
    return fs.realpathSync(argv1) === fs.realpathSync(fileURLToPath(metaUrl));
  } catch {
    return false;
  }
}

// Writes a whole file or none: a temp file named for this process, then a rename. A
// fixed temp name would let two hooks that run at once rename each other's file.
export function writeAtomic(file, text) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, text, { mode: 0o600 });
  fs.renameSync(tmp, file);
}

export function brainDir() {
  return process.env.CLAUDE_BRAIN_DIR || path.join(os.homedir(), '.claude', 'brain');
}

// The project a session belongs to: the nearest folder with a `.git`, else the folder.
export function projectRoot(dir) {
  let d = path.resolve(dir);
  for (;;) {
    if (fs.existsSync(path.join(d, '.git'))) return d;
    const parent = path.dirname(d);
    if (parent === d) return path.resolve(dir);
    d = parent;
  }
}

// How a lesson names its project: the folder, never the path, so no local path reaches a vault.
export function projectName(dir) {
  return path.basename(projectRoot(dir));
}
