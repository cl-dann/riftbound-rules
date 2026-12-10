#!/usr/bin/env node
// Push előtti teljes ellenőrzés: ugyanazok a lépések, ugyanabban a sorrendben, mint a .github/workflows/tests.yml.
// Futtatás: cd web && npm run verify
// Ha egy lépés bukik, a szkript ott megáll, és nem nulla kóddal lép ki. Push csak zöld verify után.
// Installs and downloads nothing: if web/node_modules or web/lint/node_modules is missing or differs from its lockfile,
// it stops before the first step and prints the npm ci command to run. Tools are started through npm run, which only
// uses the local node_modules/.bin. On Windows the npm scripts need a POSIX script-shell (Git Bash).
// Helyi eltérések (a végén kiírja):
//   - Playwright uses its own installed Chromium, or the browser given in PW_CHROME;
//   - a vizuális projektek (visual-1300, visual-390) lefutnak, de pixel-összevetés nélkül (--ignore-snapshots):
//     a baseline ubuntun készül, helyben a betűrenderelés eltér; a képeket csak a CI hasonlítja;
//   - a Lighthouse CI kimarad (a CI-ban is continue-on-error, nem buktat).
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { depProblems, installCommand } from './check-deps.mjs';

// From the script's own location, so the result does not depend on the working directory.
const ROOT = join(import.meta.dirname, '..');
const WEB = join(ROOT, 'web');
const t0 = Date.now();
const done = [];

function step(name, cmd, args, opts = {}) {
  const s = Date.now();
  console.log(`\n=== ${name}: ${cmd} ${args.join(' ')}`);
  const r = spawnSync(cmd, args, { cwd: opts.cwd || WEB, stdio: 'inherit', shell: opts.shell || false, env: { ...process.env, ...(opts.env || {}) } });
  const sec = ((Date.now() - s) / 1000).toFixed(0);
  if (r.error) console.error(`Cannot start ${cmd}: ${r.error.message}`);
  if (r.status !== 0) {
    console.error(`\nVERIFY PIROS: "${name}" bukott (${sec} s). Push nem mehet, amíg ez nem zöld.`);
    process.exit(r.status || 1);
  }
  done.push(`${name} (${sec} s)`);
}

// npm is npm.cmd on Windows, which only starts through a shell; the arguments are constants without special characters.
// Offline and without update check: npm itself does not reach the network either.
const npmEnv = { npm_config_offline: 'true', npm_config_update_notifier: 'false' };
function npmRun(name, args, env = {}) {
  step(name, 'npm', ['run', '--silent', ...args], { shell: process.platform === 'win32', env: { ...npmEnv, ...env } });
}

function requireDeps() {
  const bad = [WEB, join(WEB, 'lint')].map((dir) => ({ dir, problems: depProblems(dir) })).filter((x) => x.problems.length);
  if (!bad.length) return;
  for (const { dir, problems } of bad) {
    console.error(`\nDependencies in ${dir} do not match package-lock.json:`);
    for (const p of problems.slice(0, 10)) console.error('  ' + p);
    if (problems.length > 10) console.error(`  ... and ${problems.length - 10} more`);
    console.error(`Run: ${installCommand(dir)}`);
  }
  console.error('\nVERIFY PIROS: dependencies are not installed from the lockfile, no step was started.');
  process.exit(1);
}

// A nem verziókezelt, még nem commitolt fájlokat a check-dashes nem látja (git ls-files); itt ezeket is nézzük.
const DASH = new RegExp('[' + String.fromCharCode(0x2013, 0x2014) + ']');
function dashesUntracked() {
  const list = execFileSync('git', ['ls-files', '--others', '--exclude-standard', '-z'], { cwd: ROOT, encoding: 'utf8' })
    .split('\0').filter((p) => p && !/\.(png|jpe?g|gif|webp|ico|ttf|otf|woff2?|pdf|zip)$/i.test(p));
  const bad = list.filter((p) => existsSync(join(ROOT, p)) && DASH.test(readFileSync(join(ROOT, p), 'utf8')));
  if (bad.length) {
    console.error('Kötőjel (U+2013 vagy U+2014) nem verziókezelt fájlban:\n  ' + bad.join('\n  '));
    process.exit(1);
  }
}

// CI=1: mint a CI-ban (retries 1, és nem használ már futó, esetleg régi buildet kiszolgáló preview szervert).
const pwEnv = { CI: '1' };

requireDeps();
step('ruff', 'python3', ['-m', 'ruff', 'check', 'src/', 'tools/'], { cwd: ROOT });
step('pytest (adatépítés kétszer)', 'python3', ['-m', 'pytest', 'src/tests', '-q'], { cwd: ROOT });
step('kötőjelek', process.execPath, ['scripts/check-dashes.mjs'], { cwd: ROOT });
dashesUntracked();
npmRun('lint (ESLint, dependency-cruiser)', ['lint']);
npmRun('knip', ['knip']);
npmRun('build (tsc -b, vite build, lapoldalak, check-dist)', ['build']);
npmRun('unit és golden (vitest)', ['test:unit']);
npmRun('Playwright: e2e és axe', ['test:e2e', '--', '--reporter=line'], pwEnv);
npmRun('Playwright: visual-1300 és visual-390 (pixel-összevetés nélkül)',
  ['test:e2e', '--', '--project=visual-1300', '--project=visual-390', '--ignore-snapshots', '--reporter=line'],
  { ...pwEnv, VISUAL: '1' });

console.log(`\nVERIFY ZÖLD (${((Date.now() - t0) / 1000).toFixed(0)} s):\n  ` + done.join('\n  '));
console.log('\nHelyben nem ellenőrzött (csak a CI-ban):');
console.log('  - a vizuális képek pixel-összevetése (a baseline ubuntun készül); szándékos vizuális változásnál');
console.log('    előbb az e2e.yml workflow_dispatch update-snapshots fusson az ágra;');
console.log('  - Lighthouse CI (a CI-ban sem buktat);');
console.log(`  - a Playwright böngészője: ${process.env.PW_CHROME ? process.env.PW_CHROME + ' (PW_CHROME)' : 'a Playwright saját Chromiuma'}, a CI-ban a Playwright Chromiuma.`);
