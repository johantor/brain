// `node config.mjs learn [on|off]`: brain's settings, in <brain dir>/config.json. `learn` is on
// by default: it asks Claude to consider a lesson when you state a rule, and loads lessons at
// session start. `vault` is the folder /brain:init set (#38).
import fs from 'node:fs';
import path from 'node:path';
import { brainDir, isMain } from './paths.mjs';

const file = () => path.join(brainDir(), 'config.json');

// Before 0.12.0 there were two switches, both off by default. A file with either one on
// stays on; a file with both off stays off. Keys from older versions (`promote`) are dropped.
export function readConfig() {
  try {
    const c = JSON.parse(fs.readFileSync(file(), 'utf8'));
    const vault = typeof c.vault === 'string' && path.isAbsolute(c.vault) ? c.vault : null;
    return { learn: c.learn === true || c.reflect === true, vault };
  } catch {
    return { learn: true, vault: null };
  }
}

export function write(config) {
  fs.mkdirSync(brainDir(), { recursive: true, mode: 0o700 });
  fs.writeFileSync(file(), `${JSON.stringify(config, null, 2)}\n`, { mode: 0o600 });
}

export function main(argv = process.argv.slice(2)) {
  const [key, ...args] = argv;
  const config = readConfig();
  if (key === 'learn' && args.length <= 1 && (args[0] === undefined || ['on', 'off'].includes(args[0]))) {
    if (args[0]) write({ ...config, learn: args[0] === 'on' });
    console.log(`brain: learning is ${(args[0] ? args[0] === 'on' : config.learn) ? 'on' : 'off'}`);
    return 0;
  }
  console.error('usage: config.mjs learn [on|off]');
  return 2;
}

if (isMain(process.argv[1], import.meta.url)) process.exitCode = main();
