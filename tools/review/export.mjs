// Review batch in one step: data, build, local preview, card export, rules.txt, completeness check. Downloads nothing and leaves
// nothing running. Run: node tools/review/export.mjs <first index> <last index>   (for example 120 159)
// Output in tools/review/out (not versioned): cards/NNNN_<slug>.txt for each card, rules.txt.
// SKIP_BUILD=1 uses the existing build (only if nothing has changed since).
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { missingTexts } from './check-export.mjs';
import { writeRulesTxt } from './rules-txt.mjs';

const ROOT = join(import.meta.dirname, '../..');
const WEB = join(ROOT, 'web');
const CARDS_OUT = join(ROOT, 'tools/review/out/cards');
// The new batch is written here first and replaces the old files only after a successful export.
const TMP_OUT = join(ROOT, 'tools/review/out/cards.tmp');
const PORT = 4179;
const [first, last] = process.argv.slice(2).map(Number);
if (!(first >= 0 && last >= first)) { console.error('Usage: node tools/review/export.mjs <first index> <last index>'); process.exit(2); }

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { cwd: WEB, stdio: ['ignore', 'ignore', 'inherit'], ...opts });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed (${r.error?.message || 'exit code ' + r.status})`);
}

async function withPreview(fn) {
  const srv = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', String(PORT), '--strictPort'], { cwd: WEB, stdio: ['ignore', 'ignore', 'inherit'] });
  try {
    for (let k = 0; ; k++) {
      // A server that is already on the port may serve an old build: strictPort stops ours, and the export stops too.
      if (srv.exitCode !== null) throw new Error(`vite preview did not start, is port ${PORT} in use?`);
      if (k >= 20 && await fetch(`http://localhost:${PORT}/`).then((r) => r.ok, () => false)) break;
      if (k > 300) throw new Error('vite preview does not answer');
      await new Promise((r) => setTimeout(r, 100));
    }
    await fn();
  } finally { srv.kill(); }
}

if (!process.env.SKIP_BUILD) for (const s of ['data', 'build']) run('npm', ['run', '--silent', s], { shell: process.platform === 'win32' });
const total = JSON.parse(readFileSync(join(WEB, 'src/generated/cards.json'), 'utf8')).length;
const want = Math.min(last, total - 1) - first + 1;
const inBatch = (f) => +f.slice(0, 4) >= first && +f.slice(0, 4) <= last;
mkdirSync(CARDS_OUT, { recursive: true });
rmSync(TMP_OUT, { recursive: true, force: true });
mkdirSync(TMP_OUT);
await withPreview(async () => {
  // Asynchronous on purpose: the preview server's messages have to get through meanwhile.
  const code = await new Promise((r) => spawn(process.execPath, [join(ROOT, 'scripts/export-cards.mjs'), TMP_OUT, String(first), String(want)], { stdio: 'inherit' }).on('exit', r));
  if (code !== 0) throw new Error('scripts/export-cards.mjs failed');
});
for (const f of readdirSync(CARDS_OUT).filter(inBatch)) rmSync(join(CARDS_OUT, f));
for (const f of readdirSync(TMP_OUT)) renameSync(join(TMP_OUT, f), join(CARDS_OUT, f));
rmSync(TMP_OUT, { recursive: true });

const files = readdirSync(CARDS_OUT).filter(inBatch).sort();
const sizes = files.map((f) => statSync(join(CARDS_OUT, f)).size);
const missing = files.flatMap((f) => missingTexts(ROOT, +f.slice(0, 4), readFileSync(join(CARDS_OUT, f), 'utf8')).map((m) => f + ': ' + m));
const rules = writeRulesTxt(ROOT);
console.log(`${CARDS_OUT}: ${files.length} of ${want} cards, ${(sizes.reduce((a, b) => a + b, 0) / 1024).toFixed(0)} KB, largest ${(Math.max(...sizes) / 1024).toFixed(0)} KB`);
console.log(`${rules.file}: ${rules.count} rules, same as rules.json`);
if (files.length !== want || missing.length) {
  console.error(`Incomplete export, ${missing.length} texts are missing:\n  ` + missing.slice(0, 20).join('\n  '));
  process.exit(1);
}
console.log('Every text the data files hold for the cards is in the export; the sections computed in the page are checked by their headings only.');
