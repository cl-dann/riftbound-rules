// Read-only comparison of an installed node_modules with its package-lock.json. Installs nothing, uses no network.
// Used by verify.mjs; the directory is a parameter, so it can be tried on a copy.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const tryJson = (p) => { try { return readJson(p); } catch { return null; } };

// Semantics of the package.json "os" and "cpu" fields: allow list, or deny list with "!" entries.
function allows(list, value) {
  if (!list) return true;
  if (list.includes('!' + value)) return false;
  return list.includes(value) || list.every((x) => x.startsWith('!'));
}

// npm leaves out optional packages of other platforms. One that names this platform has to be there (native bindings);
// the libc variants cannot be told apart from os and cpu, so a missing one is accepted.
function mayBeAbsent(pkg) {
  if (!pkg.optional) return false;
  const named = (pkg.os || pkg.cpu) && !pkg.libc;
  return !(named && allows(pkg.os, process.platform) && allows(pkg.cpu, process.arch));
}

/** Differences between <dir>/node_modules and <dir>/package-lock.json, one line each; empty if they match. */
export function depProblems(dir) {
  // First, because the npm ci command printed for every other problem needs the lockfile too.
  const want = tryJson(join(dir, 'package-lock.json'))?.packages;
  if (!want) return ['package-lock.json is missing or unreadable: restore it from git first, npm ci needs it'];
  if (!existsSync(join(dir, 'node_modules'))) return ['node_modules is missing'];
  // npm writes this file at the end of every install: the tree that is actually installed.
  const hidden = join(dir, 'node_modules', '.package-lock.json');
  const have = tryJson(hidden)?.packages;
  if (!have) return ['node_modules/.package-lock.json is missing or unreadable (incomplete install)'];
  const out = [];
  for (const [path, pkg] of Object.entries(want)) {
    if (!path) continue; // the root project itself
    const got = have[path];
    if (!got) {
      if (!mayBeAbsent(pkg)) out.push(`${path}: not installed, lockfile has ${pkg.version}`);
      continue;
    }
    const manifest = join(dir, path, 'package.json');
    const version = existsSync(manifest) ? readJson(manifest).version : 'no package.json';
    if (version !== pkg.version) out.push(`${path}: installed ${version}, lockfile has ${pkg.version}`);
    else if (got.version !== pkg.version || got.integrity !== pkg.integrity) out.push(`${path}: installed from a different lockfile entry`);
  }
  for (const path of Object.keys(have)) if (!want[path]) out.push(`${path}: installed, but not in the lockfile`);
  return out;
}

/** The command the user has to run; nothing here runs it. */
export const installCommand = (dir) => `npm ci --ignore-scripts --prefix ${/\s/.test(dir) ? `"${dir}"` : dir}`;
