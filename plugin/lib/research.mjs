// `node research.mjs due|list [<vault>]`: the researchers' schedule (#38). Topics live in the
// vault's research/topics.md, one `## <name>` section each with `- every: day|week|month`;
// a run is the log's `## [YYYY-MM-DD] research | <name>` entry, so the log is the one record
// of when a topic last ran. `due` prints the topics whose interval has passed.
import fs from 'node:fs';
import path from 'node:path';
import { isMain } from './paths.mjs';
import { findVault } from './vault.mjs';

export const EVERY = { day: 1, week: 7, month: 30 };
const DAY = 86_400_000;

// Each `## name` section with its `- key: value` lines.
export function topics(text) {
  const out = [];
  let current = null;
  for (const line of text.split('\n')) {
    const head = /^##\s+(.+?)\s*$/.exec(line);
    if (head) {
      current = { name: head[1], fields: {} };
      out.push(current);
      continue;
    }
    const field = current && /^\s*[-*]\s*([\w-]+):\s*(.*?)\s*$/.exec(line);
    if (field) current.fields[field[1].toLowerCase()] = field[2];
  }
  return out.filter((t) => !/^example\b/i.test(t.name));
}

// The latest run per topic name, from the log, as a date string.
export function lastRuns(log) {
  const runs = new Map();
  for (const m of log.matchAll(/^## \[(\d{4}-\d{2}-\d{2})\] research \| (.+?)\s*$/gm)) {
    if (!runs.has(m[2]) || runs.get(m[2]) < m[1]) runs.set(m[2], m[1]);
  }
  return runs;
}

export function due(vault, now = Date.now()) {
  const read = (rel) => {
    try {
      return fs.readFileSync(path.join(vault, rel), 'utf8');
    } catch {
      return '';
    }
  };
  const runs = lastRuns(read('wiki/log.md'));
  return topics(read('research/topics.md')).map((t) => {
    const days = EVERY[(t.fields.every ?? 'week').toLowerCase()] ?? EVERY.week;
    const last = runs.get(t.name) ?? null;
    // By calendar date (UTC), as the log writes it: a daily topic run this morning is not due this afternoon.
    const today = Date.parse(new Date(now).toISOString().slice(0, 10));
    return { ...t, days, last, due: !last || (today - Date.parse(last)) / DAY >= days };
  });
}

export function main(argv = process.argv.slice(2), cwd = process.cwd()) {
  const [what, dir] = argv;
  if (!['due', 'list'].includes(what)) {
    console.error('usage: research.mjs due|list [<vault>]');
    return 2;
  }
  const vault = dir ? path.resolve(cwd, dir) : findVault(cwd);
  if (!vault) {
    console.error('brain: no vault. Make one with /brain:init <folder> local|git.');
    return 1;
  }
  const all = due(vault);
  const rows = what === 'due' ? all.filter((t) => t.due) : all;
  if (!all.length) console.log('brain: research/topics.md lists no topic yet');
  for (const t of rows) console.log([t.name, `every ${t.days}d`, `last ${t.last ?? 'never'}`, t.due ? 'due' : 'not due'].join('\t'));
  return 0;
}

if (isMain(process.argv[1], import.meta.url)) process.exitCode = main();
