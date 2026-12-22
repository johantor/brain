// `node lint.mjs [<vault>]`: the mechanical half of /brain:lint (#38). It reads every page
// under wiki/ and prints what a script can settle: broken [[links]], pages index.md does not
// link, orphan pages, and pages with no `sources`. Contradictions and stale claims need a
// reader; the command leaves those to Claude.
import fs from 'node:fs';
import path from 'node:path';
import { isMain } from './paths.mjs';
import { findVault } from './vault.mjs';

// Pages brain or the layout owns; they need no sources, index line or inbound link.
const SPECIAL = new Set(['index', 'log']);
// In a table the alias pipe is escaped, `[[page\|alias]]`, so a trailing backslash is not part of the name.
const LINK = /\[\[([^\]|#\\]+)\\?(?:#[^\]|]*)?(?:\\?\|[^\]]*)?\]\]/g;

function pages(wiki, dir = wiki) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...pages(wiki, full));
    else if (entry.name.endsWith('.md')) out.push(path.relative(wiki, full).split(path.sep).join('/').slice(0, -3));
  }
  return out;
}

// Obsidian resolves [[name]] by path from the vault, by path from wiki/, or by file name alone.
function resolver(all) {
  const byName = new Map();
  for (const p of all) {
    const name = path.posix.basename(p).toLowerCase();
    byName.set(name, [...(byName.get(name) ?? []), p]);
  }
  const set = new Set(all.map((p) => p.toLowerCase()));
  return (raw) => {
    const t = raw.trim().replace(/\.md$/i, '').toLowerCase();
    if (set.has(t)) return all.find((p) => p.toLowerCase() === t);
    if (t.startsWith('wiki/') && set.has(t.slice(5))) return all.find((p) => p.toLowerCase() === t.slice(5));
    return byName.get(path.posix.basename(t))?.[0] ?? null;
  };
}

export function lint(vault) {
  const wiki = path.join(vault, 'wiki');
  const all = pages(wiki);
  const resolve = resolver(all);
  const inbound = new Map(all.map((p) => [p, 0]));
  const broken = [];
  const noSources = [];
  let indexed = new Set();
  for (const page of all) {
    const text = fs.readFileSync(path.join(wiki, `${page}.md`), 'utf8');
    const targets = new Set();
    // A link shown inside code, such as the log's entry format, is an example, not a link.
    const prose = text.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
    for (const m of prose.matchAll(LINK)) {
      const target = resolve(m[1]);
      // A link to any file in the vault, such as a raw source, resolves too.
      const name = m[1].trim();
      if (!target && !fs.existsSync(path.join(vault, name)) && !fs.existsSync(path.join(vault, `${name}.md`))) broken.push([page, name]);
      if (target && target !== page) targets.add(target);
    }
    for (const t of targets) inbound.set(t, inbound.get(t) + 1);
    if (page === 'index') indexed = targets;
    const own = page.startsWith('lessons/') || SPECIAL.has(page);
    const front = /^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '';
    // Inline (`sources: [a]`) or a block list, indented or not.
    const sources = /^sources:(.*(?:\n(?:[ \t]+|- ).*)*)/m.exec(front)?.[1].trim() ?? '';
    if (!own && ['', '[]', '""', 'null'].includes(sources)) noSources.push(page);
  }
  const content = all.filter((p) => !SPECIAL.has(p) && !p.startsWith('lessons/'));
  return {
    broken,
    unindexed: content.filter((p) => !indexed.has(p)),
    orphans: content.filter((p) => inbound.get(p) === 0),
    noSources,
  };
}

export function main(argv = process.argv.slice(2), cwd = process.cwd()) {
  const vault = argv[0] ? path.resolve(cwd, argv[0]) : findVault(cwd);
  if (!vault || !fs.existsSync(path.join(vault, 'wiki'))) {
    console.error('brain: no vault with a wiki/ folder. Make one with /brain:init <folder> local|git.');
    return 1;
  }
  const r = lint(vault);
  const section = (title, rows) => console.log(`## ${title} (${rows.length})\n${rows.map((r) => (Array.isArray(r) ? r.join('\t') : r)).join('\n')}${rows.length ? '\n' : ''}`);
  section('broken links: page, link', r.broken);
  section('not in index.md', r.unindexed);
  section('orphans: no page links here', r.orphans);
  section('no sources in frontmatter', r.noSources);
  return 0;
}

if (isMain(process.argv[1], import.meta.url)) process.exitCode = main();
