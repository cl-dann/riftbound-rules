// Every distinct cell text of the "Mi történik, ha..." tables with its number of cells and an example card, most frequent first:
// shows how many cards a faulty pattern affects. Output: tools/review/out/uniq.txt
// Run: node tools/review/uniq.mjs [regex]   with a regex: only the matching texts, each with all of its cards
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { wrap } from './wrap.mjs';

const ROOT = join(import.meta.dirname, '../..');
const DIR = join(ROOT, 'web/src/domain/chain/mitortenik');
const OUT = join(ROOT, 'tools/review/out');
const KIND = { h: 'hat', n: 'nem hat', x: 'nem fordulhat elő', u: 'nem számolt' };
const re = process.argv[2] ? new RegExp(process.argv[2]) : null;

const all = new Map();
for (const f of readdirSync(DIR)) {
  const { D, C } = JSON.parse(readFileSync(join(DIR, f), 'utf8'));
  for (const [card, blocks] of Object.entries(C)) for (const b of blocks) for (const [, , cells] of b.rows) for (const c of cells) {
    const [k, r, w, refs] = D[c.i];
    const t = `[${KIND[k]}] ${k === 'h' ? r + ': ' : ''}${w}${refs ? ` (${refs})` : ''}`;
    if (re && !re.test(t)) continue;
    const e = all.get(t) || { n: 0, cards: new Set() };
    e.n++; e.cards.add(card); all.set(t, e);
  }
}
const rows = [...all].sort((a, b) => b[1].n - a[1].n || (a[0] < b[0] ? -1 : 1));
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'uniq.txt'), rows.flatMap(([t, e]) => wrap(`${e.n} cells, ${e.cards.size} cards: ${t} <- ${re ? [...e.cards].join('; ') : [...e.cards][0]}`, '    ')).join('\n') + '\n');
console.log(`${join(OUT, 'uniq.txt')}: ${rows.length} distinct texts, ${rows.reduce((a, r) => a + r[1].n, 0)} cells`);
