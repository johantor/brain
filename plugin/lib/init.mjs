// `node init.mjs [<folder> local|git]`: makes <folder> brain's vault (#38). It adds the
// layout from vault-template/ without replacing a file that is there, marks the folder, and
// copies the lessons in. It never deletes: the old lessons folder stays as a backup.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readConfig, write } from './config.mjs';
import { parse, renderIndex, projectLabel } from './lessons.mjs';
import { brainDir, isMain, writeAtomic } from './paths.mjs';
import { MARKER, MODES, currentVault, lessonsDir } from './vault.mjs';

const TEMPLATE = fileURLToPath(new URL('../vault-template/', import.meta.url));
const LESSON = /^L\d+\.md$/;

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

// Copies lesson files the vault lacks, then relabels every project in a git vault and
// rewrites the index from the files. A number the vault already holds is left alone.
function moveLessons(from, to, vault) {
  fs.mkdirSync(to, { recursive: true });
  let moved = 0;
  const kept = [];
  if (from !== to && fs.existsSync(from)) {
    for (const name of fs.readdirSync(from).filter((n) => LESSON.test(n))) {
      if (fs.existsSync(path.join(to, name))) kept.push(name.slice(0, -3));
      else {
        fs.copyFileSync(path.join(from, name), path.join(to, name));
        moved += 1;
      }
    }
  }
  const all = [];
  for (const name of fs.readdirSync(to).filter((n) => LESSON.test(n))) {
    const file = path.join(to, name);
    const text = fs.readFileSync(file, 'utf8');
    const { front } = parse(text);
    if (front.project && projectLabel(front.project, vault) !== front.project) {
      writeAtomic(file, text.replace(`project: ${JSON.stringify(front.project)}`, `project: ${JSON.stringify(projectLabel(front.project, vault))}`));
    }
    all.push({ id: Number(name.slice(1, -3)), description: front.description });
  }
  all.sort((a, b) => a.id - b.id);
  writeAtomic(path.join(to, 'index.md'), renderIndex(all));
  return { moved, kept };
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
  if (dir === own || dir.startsWith(own + path.sep)) {
    console.error(`brain: ${dir} is inside brain's records folder: pick a folder outside it`);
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
  const from = lessonsDir();
  fs.mkdirSync(path.join(dir, '.brain'), { recursive: true });
  const added = scaffold(TEMPLATE, dir);
  writeAtomic(path.join(dir, MARKER), `${JSON.stringify({ mode }, null, 2)}\n`);
  const vault = { dir, mode };
  const { moved, kept } = moveLessons(from, lessonsDir(vault), vault);
  write({ ...readConfig(), vault: dir });
  console.log(`brain: the vault is ${dir} (${mode}); ${added} file(s) added, ${moved} lesson(s) copied in`);
  if (kept.length) console.log(`brain: the vault already held ${kept.join(', ')}; those files were kept as they are`);
  if (moved && from !== lessonsDir(vault)) console.log(`brain: ${from} stays as a backup; brain no longer writes there`);
  return 0;
}

if (isMain(process.argv[1], import.meta.url)) process.exitCode = main();
