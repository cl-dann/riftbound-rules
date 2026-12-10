// Runs the generators again after a fix in them or in the chain engine. They rewrite versioned files, so look at the git diff after.
// Run: node tools/review/regen.mjs tables      "Mi történik, ha..." tables: batches 1 to 4, then the packed chunks
//      node tools/review/regen.mjs scenarios   generated scenarios: batches 1 to 3, then the participants (part.json)
// Statistics and debug output: tools/review/out/gen. Afterwards: tools/review/export.mjs for the affected cards.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const WEB = join(import.meta.dirname, '../../web');
const PLANS = {
  tables: [...['1', '2', '3', '4'].map((b) => ['mtgen', { BATCH: b }]), ['mtgen', { PACK: '1' }]],
  scenarios: [...['1', '2', '3'].map((b) => ['scgen', { BATCH: b }]), ['part', {}]],
};
const plan = PLANS[process.argv[2]];
if (!plan) { console.error('Usage: node tools/review/regen.mjs ' + Object.keys(PLANS).join('|')); process.exit(2); }

// Settings of an earlier manual run must not narrow the generation.
const { BATCH: _b, PACK: _p, ONLY: _o, DOMS: _d, ...env } = process.env;
for (const [gen, vars] of plan) {
  console.log(`\n=== ${gen} ${Object.entries(vars).map((x) => x.join('=')).join(' ')}`);
  const r = spawnSync(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', '--config', 'unit/gen/vitest.config.ts', `unit/gen/${gen}.gen.ts`], { cwd: WEB, stdio: 'inherit', env: { ...env, ...vars } });
  if (r.status !== 0) process.exit(r.status || 1);
}
