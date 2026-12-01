/* Forgatókönyv résztvevői: melyik lap szövege vesz ténylegesen részt egy Chain helyzetben. Egy lap részt vesz, ha
   (a) a spellje, abilityje vagy triggere a chainre kerül (az elemző egy eleme a lapról szól), (b) valamelyik elem célpontja, vagy
   (a') az elemzés kimondja, hogy a triggere vagy abilityje (nem) triggerel vagy (nem) aktiválható, (b') a kijátszáskor választják
   (célpont vagy "each player" választás), (c) folyamatos hatása módosítja az eredményt: ha a lapot szöveg nélküli lapra cseréljük (unit: Shipyard Skulker, gear: Gold token
   helyett a pályán maradó szöveg nélküli unit nem kell, legend: a másik oldal legendje sem), az elemzés kimenete eltér.
   A kártya-ablak a forgatókönyvet csak a résztvevő lapoknál mutatja (src/domain/chain/scenarios/part.json). */
import { analyze } from '../src/render/html/chainReport';
import { findCard } from '../src/domain/data/store';
import type { ChainState } from '../src/domain/chain/state';

const strip = (s: string) => s.replace(/ #\d+$/, '').replace(/ \((?:play trigger|[^)]*trigger)\)$/, '').replace(/ (?:play triggere|triggere|abilityje)(?: \(.*\))?$/, '').replace(/ #\d+$/, '').trim();
const clone = (cs: ChainState) => JSON.parse(JSON.stringify(cs)) as ChainState;
/** Az eredmény ujjlenyomata a vizsgált lap nevétől függetlenül: elemek állapota, objektumok állapota azonosító szerint. */
function fp(r: any, skip = ''): string {
  const it = r.items.map((i: any) => i.res + ':' + i.instr.map((x: any) => x.st).join(',') + ':' + (i.targets || []).map((t: any) => t.ok).join(',')).join(';');
  const ob = Object.keys(r.objs).sort().filter((k) => k !== skip).map((k) => { const o = r.objs[k]; return k + '=' + [o.zone, o.loc, o.m, o.dmg, o.ex, o.st, o.bu, o.ctrl, o.on || ''].join('/'); }).join(' ');
  const pts = r.rows.map((x: any) => String(x[1])).join(' ').match(/\d+ damage-et kap|Mightja \d+ → \d+|húz \d+ lapot|\d+ pontot|Bonus Damage|megelőzve/g) || [];
  return it + '|' + ob + '|' + pts.join(',');
}
const run = (cs: ChainState, skip: string) => { try { return fp(analyze(clone(cs)), skip); } catch { return null; } };
/** A helyzet résztvevő lapjai (lásd a fájl elején). */
export function participants(cs: ChainState): string[] {
  const r: any = analyze(clone(cs)); const out = new Set<string>();
  const add = (n: string) => { const c = findCard(strip(n)); if (c) out.add(c.n); };
  r.items.forEach((i: any) => { add(i.name); (i.targets || []).forEach((t: any) => add(t.n)); });
  cs.steps.forEach((s) => { if (s.k === 'card' && s.n) add(s.n); });
  /* az elemzés kimondja, hogy a lap triggere vagy abilityje triggerel, nem triggerel, vagy módosít (Bonus Damage, replacement) */
  const txt = r.rows.map((x: any) => String(x[1])).join(' ');
  for (const m of txt.matchAll(/\d+\. célpont: ([^(]+?) \(|választása: ([^;.(]+?)[;.(]/g)) add((m[1] || m[2]).trim());
  [cs.lg.A, cs.lg.B, ...cs.bd.map((b) => b.n)].forEach((n) => { if (n && new RegExp(n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?: #\\d+)? (?:triggere|abilityje|abilityjét|play triggere|triggerel|replacement)').test(txt)) add(n); });
  cs.bd.forEach((b, i) => {
    const c = findCard(b.n); if (!c || !c.txt || out.has(c.n) || c.t !== 'Unit') return;
    const alt = clone(cs); alt.bd[i] = { ...alt.bd[i], n: 'Shipyard Skulker' };
    const f = run(alt, 'b' + i); if (f !== null && f !== fp(r, 'b' + i)) out.add(c.n);
  });
  (['A', 'B'] as const).forEach((p) => {
    const n = cs.lg[p]; const c = n && findCard(n); if (!c || out.has(c.n)) return;
    const alt = clone(cs); alt.lg[p] = '';
    const f = run(alt, 'L' + p); if (f !== null && f !== fp(r, 'L' + p)) out.add(c.n);
  });
  return [...out];
}
