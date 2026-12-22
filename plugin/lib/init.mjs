// `node init.mjs [<folder> local|git]`: makes <folder> brain's vault (#38). It adds the
// layout from vault-template/ without replacing a file that is there, marks the folder, and
// copies the lessons in. It never deletes: the old lessons folder stays as a backup.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readConfig, write } from './config.mjs';
import { openDb } from './db.mjs';
import { keyOf, lessonFile, maxId, parse, readLessons, writeIndex } from './lessons.mjs';
import { brainDir, isMain, writeAtomic } from './paths.mjs';
import { MARKER, MODES, currentVault, lessonsDir } from './vault.mjs';

const TEMPLATE = fileURLToPath(new URL('../vault-template/', import.meta.url));
const within = (child, parent) => child === parent || child.startsWith(parent + path.sep);

// Copies the template's files that the vault lacks; returns how many it added.
function scaffold(from, to) {
  let added = 0;
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name);
    const dst = path.join(to, entry.name);
    if (entry.isDirectory()) {
      fs.mkdirSync(dst, { recursive: true });
      added += scaffold(src, dst);
    } else if (!fs.existsSync(dst)) {
      fs.copyFileSync(src, dst);
      added += 1;
    }
  }
  return added;
}

// Copies each lesson the vault lacks, from every folder brain may have written lessons to. A
// lesson the vault already holds (same key) is skipped; one whose number another lesson took
// gets the next free number. Returns the count and the renumbered ones, as "L3 as L9".
function copyLessons(sources, to) {
  fs.mkdirSync(to, { recursive: true, mode: 0o700 });
  let copied = 0;
  const renumbered = [];
  for (const from of sources) {
    if (from === to || !fs.existsSync(from)) continue;
    for (const l of readLessons(from)) {
      const held = readLessons(to);
      if (held.some((h) => keyOf(h) === keyOf(l))) continue;
      const id = held.some((h) => h.id === l.id) ? maxId(to) + 1 : l.id;
      if (id !== l.id) renumbered.push(`L${l.id} as L${id}`);
      const { front } = parse(fs.readFileSync(lessonFile(l.id, from), 'utf8'));
      const next = { ...front, title: `L${id}`, ...(front.project && { project: path.basename(front.project) }) };
      const lines = Object.entries(next).map(([k, v]) => `${k}: ${JSON.stringify(v)}`);
      writeAtomic(lessonFile(id, to), `---\n${lines.join('\n')}\n---\n\nDrafted by brain from ${(next.sources ?? []).length} session(s); see \`sources\`.\n`);
      copied += 1;
    }
  }
  writeIndex(to);
  return { copied, renumbered };
}

const USAGE = 'usage: init.mjs [<folder> local|git]';

export function main(argv = process.argv.slice(2), cwd = process.cwd()) {
  if (!argv.length) {
    const v = currentVault();
    console.log(v ? `brain: the vault is ${v.dir} (${v.mode})` : `brain: no vault; lessons are in ${lessonsDir(null)}`);
    return 0;
  }
  if (argv.length !== 2 || !MODES.includes(argv[1])) {
    console.error(USAGE);
    return 2;
  }
  const dir = path.resolve(cwd, argv[0]);
  const mode = argv[1];
  const own = path.resolve(brainDir());
  // Either way round, the records would end up in the vault, and a git vault pushes them.
  if (within(dir, own) || within(own, dir)) {
    console.error(`brain: ${dir} and brain's records folder ${own} hold one another: pick a vault folder apart from it`);
    return 1;
  }
  if (fs.existsSync(dir) && !fs.statSync(dir).isDirectory()) {
    console.error(`brain: ${dir} is a file: pick a folder`);
    return 1;
  }
  if (mode === 'git' && !fs.existsSync(path.join(dir, '.git'))) {
    console.error(`brain: ${dir} is not a git repository: clone your vault's repository there or run git init, then run this again`);
    return 1;
  }
  const sources = [...new Set([lessonsDir(), lessonsDir(null)])];
  fs.mkdirSync(path.join(dir, '.brain'), { recursive: true });
  const added = scaffold(TEMPLATE, dir);
  const vault = { dir, mode };
  const { copied, renumbered } = copyLessons(sources, lessonsDir(vault));
  writeAtomic(path.join(dir, MARKER), `${JSON.stringify({ mode }, null, 2)}\n`);
  write({ ...readConfig(), vault: dir });
  // Undo history holds lesson numbers from before the move; a renumbered one would undo the wrong lesson.
  const db = openDb();
  try {
    db.prepare('UPDATE changes SET undone = 1').run();
  } finally {
    db.close();
  }
  console.log(`brain: the vault is ${dir} (${mode}); ${added} file(s) added, ${copied} lesson(s) copied in`);
  if (renumbered.length) console.log(`brain: the vault already used some numbers, so ${renumbered.join(', ')}`);
  if (copied) console.log(`brain: the old lesson files stay as a backup; brain now writes lessons in the vault`);
  return 0;
}

if (isMain(process.argv[1], import.meta.url)) process.exitCode = main();
