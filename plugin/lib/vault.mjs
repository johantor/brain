// The vault: a folder of Markdown, readable in Obsidian, that holds brain's lessons next to
// the user's sources and wiki (#38). `config.json` names the folder; the folder's own
// `.brain/vault.json` marks it and holds its mode, so a cloud session that has only the
// repository still finds it.
import fs from 'node:fs';
import path from 'node:path';
import { readConfig } from './config.mjs';
import { brainDir, isMain } from './paths.mjs';

export const MARKER = path.join('.brain', 'vault.json');
export const MODES = ['local', 'git'];

// The marker's mode, or null when the folder holds no valid marker.
export function vaultMode(dir) {
  try {
    const { mode } = JSON.parse(fs.readFileSync(path.join(dir, MARKER), 'utf8'));
    return MODES.includes(mode) ? mode : null;
  } catch {
    return null;
  }
}

// The configured vault, or null. A vault whose marker is gone (a drive not mounted, a folder
// deleted) reads as none, so lessons fall back to <brain dir>/lessons rather than fail.
export function currentVault() {
  const dir = readConfig().vault;
  const mode = dir && vaultMode(dir);
  return mode ? { dir, mode } : null;
}

export function lessonsDir(vault = currentVault()) {
  return vault ? path.join(vault.dir, 'wiki', 'lessons') : path.join(brainDir(), 'lessons');
}

// The vault that holds a path: the outermost folder above it with a marker, so a marker written
// inside a vault (wiki/.brain/vault.json) cannot make a new, unguarded vault of its subfolder.
export function vaultRoot(file) {
  let dir = path.dirname(path.resolve(file));
  let found = null;
  for (;;) {
    if (vaultMode(dir)) found = dir;
    const up = path.dirname(dir);
    if (up === dir) return found;
    dir = up;
  }
}

// The vault a command works on: the one the session runs in, as a scheduled task in the vault's
// repository does, else the configured one.
export function findVault(cwd = process.cwd()) {
  return vaultRoot(path.join(cwd, 'x')) ?? currentVault()?.dir ?? null;
}

// `node vault.mjs`: prints the vault folder for the commands, or says how to make one.
export function main(cwd = process.cwd()) {
  const dir = findVault(cwd);
  if (!dir) {
    console.error('brain: no vault. Make one with /brain:init <folder> local|git.');
    return 1;
  }
  console.log(dir);
  return 0;
}

if (isMain(process.argv[1], import.meta.url)) process.exitCode = main();
