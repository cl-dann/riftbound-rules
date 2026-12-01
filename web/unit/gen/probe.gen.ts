import { it } from 'vitest';
import { writeFileSync } from 'fs';
import { analyze } from '../../src/render/html/chainReport';
const base = (o: any) => ({ lg: { A: "Kai'Sa, Daughter of the Void", B: 'Vex, Gloomist' }, bf: [{ n: '', c: 'A' }, { n: '', c: '' }], bd: [{ n: 'Shipyard Skulker', pl: 'A', loc: 'bf0' }, { n: 'Shipyard Skulker', pl: 'B', loc: 'bf0' }], steps: [], hand: { A: [], B: [] }, ch: { A: '', B: '' }, turn: 'A', ...o });
it('p', () => {
  const S: any = {
    counter: base({ steps: [{ k: 'card', n: 'Falling Star', pl: 'A', from: 'hand', tg: ['b1', 'b0'], ext: {} }, { k: 'card', n: 'Wind Wall', pl: 'B', from: 'hand', tg: ['s0'], ext: {} }] }),
    retreat: base({ steps: [{ k: 'card', n: 'Falling Star', pl: 'A', from: 'hand', tg: ['b1', 'b0'], ext: {} }, { k: 'card', n: 'Retreat', pl: 'B', from: 'hand', tg: ['b1'], ext: {} }] }),
    star: base({ steps: [{ k: 'card', n: 'Anivia, Primal', pl: 'A', from: 'hand', loc: 'bf0', tg: [], ext: {} }, { k: 'res' }] }),
    playtrig: base({ steps: [{ k: 'card', n: 'Angler Beast', pl: 'A', from: 'hand', loc: 'bf0', tg: [], ext: {} }, { k: 'res' }, { k: 'card', n: 'Star-Crossed', pl: 'B', from: 'hand', tg: ['b1', 's0'], ext: {} }] }),
    tgstep: base({ bd: [{ n: 'Shipyard Skulker', pl: 'A', loc: 'bf0' }, { n: 'Shipyard Skulker', pl: 'B', loc: 'bf0' }, { n: 'Anivia, Primal', pl: 'A', loc: 'bf0' }], steps: [{ k: 'tg', src: 'b2', ti: 0, pl: 'A', tg: [] }, { k: 'card', n: 'Star-Crossed', pl: 'B', from: 'hand', tg: ['b1', 'b2'], ext: {} }] }),
  };
  const out: any = {};
  for (const k in S) { const r: any = analyze(JSON.parse(JSON.stringify(S[k]))); out[k] = { items: r.items.map((i: any) => ({ n: i.name, res: i.res, instr: i.instr })), bad: r.rows.filter((x: any) => /nincs megadva|Nem szabályos/.test(x[1])), rows: r.rows.slice(0, 40) }; }
  writeFileSync('/tmp/syn/probe.json', JSON.stringify(out, null, 1));
});
