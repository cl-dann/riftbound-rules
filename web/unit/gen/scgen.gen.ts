/* Forgatókönyv-generátor az "Interakciók" blokkhoz (nem része a tesztkörnek).
   Futtatás: BATCH=1 npx vitest run --config unit/gen/vitest.config.ts unit/gen/scgen.gen.ts
   Laponként a lap saját forrásaira (spell, play trigger, más trigger, activated ability) valós ellenlappal épít Chain helyzetet,
   lefuttatja az elemzőt, és a kérdést és a lépésenkénti választ az elemző eredményéből írja meg. Csak az a forgatókönyv marad,
   amelyik szabályos (nincs "Nem szabályos" és "nincs megadva" sor), és az ellenhatás ténylegesen érvényesül; a többi lapnál
   szöveges forgatókönyv készül a gépi esetből, gomb nélkül, indokkal. Kimenet: src/domain/chain/scenarios/sc_<köteg>.json. */
import { it } from 'vitest';
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { CARDS } from '../../src/domain/data/store';
import { analyze } from '../../src/render/html/chainReport';
import { triggersOf, abilitiesOf, phrasesTxt } from '../../src/domain/chain/parser';
import { stripRem } from '../../src/domain/chain/text';
import { interactions } from '../../src/domain/chain/interact';
import { HARD_TIER } from '../../src/domain/chain/hardExamples';
import { art, Art } from '../../src/domain/chain/engine/labels';

type Cs = any; type Card = any;
const LG_A = "Kai'Sa, Daughter of the Void", LG_B = "Rek'Sai, Void Burrower";
const BASE_BD = () => [{ n: 'Shipyard Skulker', pl: 'A', loc: 'bf0' }, { n: 'Shipyard Skulker', pl: 'B', loc: 'bf0' }, { n: "Doran's Ring", pl: 'A', loc: 'base' }, { n: "Doran's Ring", pl: 'B', loc: 'base' },
  { n: 'Vanguard Sergeant', pl: 'A', loc: 'base' }, { n: 'Vanguard Sergeant', pl: 'B', loc: 'bf0' }, { n: 'Recruit', pl: 'A', loc: 'bf0' }, { n: 'Recruit', pl: 'B', loc: 'bf0' }];
const XID = 'b8';
let BF = '';
const mk = (lgA: string, bd: any[], steps: any[]): Cs => ({ lg: { A: lgA, B: lgA === LG_B ? LG_A : LG_B }, bf: [{ n: BF, c: 'A' }, { n: '', c: '' }], bd, steps, hand: { A: [], B: [] }, ch: { A: '', B: '' }, turn: 'A' });
const DBG: Record<string, string[]> = {}; let CUR = '';
const run = (cs: Cs) => { try { const r = analyze(JSON.parse(JSON.stringify(cs))) as any; if (bad(r)) (DBG[CUR] ||= []).push(JSON.stringify(cs.steps).slice(0, 160) + ' => ' + (r.rows.filter((x: any) => /nincs megadva|szabályos/.test(x[1])).map((x: any) => x[1]).join(' / ').slice(0, 300) || (r.empty ? 'üres' : ''))); return r; } catch (e) { (DBG[CUR] ||= []).push('HIBA ' + String(e).slice(0, 200)); return null; } };
const bad = (r: any) => !r || r.empty || r.rows.some((x: any) => /nincs megadva|Nem szabályos|nem szabályos/.test(x[1]));
const DASH = new RegExp('\\s*[' + String.fromCharCode(0x2013, 0x2014) + ']\\s*', 'g');
const q = (s: string) => '"' + s.replace(/\s+/g, ' ').replace(DASH, ': ').trim() + '"';
const REF = /\b(here|my|I|I'm)\b|(?<!\b(?:besides|other than|except|than) )\bme\b/;

/* célpontok: az A játékos forrásához a friendly a b0 (Skulker A), az enemy és az any a b1 (Skulker B); gear: b2 és b3 */
const CANDS: Record<string, string[]> = { uf: ['b0', 'b6', 'b4'], ue: ['b1', 'b7', 'b5'], ub: ['b4'], gf: ['b2'], ge: ['b3'], bf: ['F0', 'F1'], sp: ['s0'] };
/** A célpont-változatok: az első az alapválasztás (különböző objektumok, ha van elég), utána paraméterenként a többi jelölt. */
function tgVariants(eff: string): string[][] {
  const ps = phrasesTxt(eff.replace(/\buntil\b[^.]*/gi, '')) as any[];
  const keys: string[] = []; let split = false;
  for (const p of ps) {
    if (p.split) { if (split) continue; split = true; }
    const k = p.type === 'unit' ? (p.rel === 'friendly' ? (p.base ? 'ub' : 'uf') : 'ue') : p.type === 'gear' ? (p.rel === 'friendly' ? 'gf' : 'ge') : p.type === 'perm' ? 'ue' : p.type === 'battlefield' ? 'bf' : p.type === 'spell' || p.type === 'ability' ? 'sp' : null;
    if (!k) return [];
    keys.push(k);
  }
  const used: Record<string, number> = {};
  const base = keys.map((k) => { const i = used[k] || 0; used[k] = i + 1; return CANDS[k][Math.min(i, CANDS[k].length - 1)]; });
  const out = [base];
  keys.forEach((k, i) => CANDS[k].forEach((v) => { if (v !== base[i]) { const t = base.slice(); t[i] = v; out.push(t); } }));
  return out.slice(0, 10);
}
const firstOk = (vars: string[][], f: (tg: string[]) => Sc | null): Sc | null => { for (const v of vars.length ? vars : [[]]) { const r = f(v); if (r) return r; } return null; };

const effOf = (c: Card) => (c.txt || '').split('\n').map(stripRem).filter((l: string) => l && !/^\[(Action|Reaction)\]$/.test(l)).join(' ');

type Sc = { id: string; c: string; kind: string; q: string; a: string; r: string; f: number; cs?: Cs; x?: any; why?: string };

/** Az X elem utasításainak sorsa, magyarázattal (az elemző állapota és szabályszáma). */
function instrLines(item: any, refs: Set<string>, ctx: 'forras' | 'celpont' | '' = ''): string[] {
  return item.instr.map((x: any) => {
    const t = q(x.t.length > 90 ? x.t.slice(0, 87) + '...' : x.t);
    const ref = x.ref || '';
    ref.split(/,\s*/).filter(Boolean).forEach((v: string) => refs.add(v));
    if (x.st === 'executed') return t + ': végrehajtódik.';
    if (x.st === 'ignored') {
      if (/359\.3\.f\.2|359\.3\.e\.12/.test(ref)) return t + ': Ignored, mert ' + (ctx === 'celpont' ? 'a már illegális célpont adatára hivatkozik ("its", "it")' : ctx === 'forras' ? 'a forrásra hivatkozik ("here", "my", "me"), és a forrás már nincs a boardon' : 'a hivatkozott objektum már nem elérhető') + ', így az érték null (' + ref + ').';
      if (/359\.3\.e\.14/.test(ref)) return t + ': Ignored, mert a hozzá kapcsolt korábbi utasítás Ignored lett (' + ref + ').';
      return t + ': Ignored, mert a célpontja már nem legális (' + (ref || '359.3.e.6') + ').';
    }
    if (x.st === 'negated') return t + ': Negated, nem hajtható végre, de nem célpont miatt (' + (ref || '359.3.e.6') + ').';
    return t + ': nem hajtódik végre, mert a feltétele nem teljesül' + (ref ? ' (' + ref + ')' : '') + '.';
  });
}
const sumRefs = (refs: Set<string>) => [...refs].filter((r) => /^\d{3}(\.\w+)*$/.test(r)).join(', ');
function flag2(r: any): string | null {
  const row = r.rows.find((x: any) => x[2] === 2 || /1\. értelmezés/.test(x[1]));
  return row ? String(row[1]).replace(/<[^>]+>/g, '') : null;
}

/* ---------- archetípusok ---------- */
function counterFor(c: Card, tg: string[]): { n: string; why: string; r: string } {
  if (tg.includes('b1') || tg.includes('b3')) return { n: 'Not So Fast', why: 'A Not So Fast feltétele teljesül: a spell az ellenfél egy unitját vagy gearjét választja.', r: '426.1' };
  if ((c.e ?? 0) <= 4 && (c.p ?? 0) <= 1) return { n: 'Defy', why: 'A Defy feltétele teljesül: a spell legfeljebb [4] Energy és legfeljebb [A] Power költségű.', r: '426.1' };
  if ((c.p ?? 0) >= 2) return { n: 'Hush', why: 'A Hush feltétele teljesül: a spell Power költsége legalább [A][A].', r: '426.1' };
  return { n: 'Wind Wall', why: 'A Wind Wall feltétel nélkül counterel egy spellt.', r: '426.1' };
}

function spellCounter(c: Card, lgA: string, tg: string[]): Sc | null {
  if (tg.includes('s0')) return onSpell(c, lgA, tg);
  const k0 = counterFor(c, tg);
  for (const k of [k0, { n: 'Wind Wall', why: 'A Wind Wall feltétel nélkül counterel egy spellt.', r: '426.1' }]) {
    const steps = [{ k: 'card', n: c.n, pl: 'A', from: 'hand', tg, ext: {} }, { k: 'card', n: k.n, pl: 'B', from: 'hand', tg: ['s0'], ext: {} }];
    const cs = mk(lgA, BASE_BD(), steps); const r = run(cs);
    if (bad(r)) continue;
    const it = r.items.find((i: any) => i.name === c.n);
    if (!it || it.res !== 'countered') continue;
    return {
      id: '', c: c.n, kind: 'counter', f: 0, cs, x: { items: r.items.map((i: any) => i.name), res: { [c.n]: 'countered' } },
      q: 'Kijátszod ' + art(c.n) + ' lapot, az ellenfél válaszként ' + art(k.n) + ' lappal counterelné. Sikerül, és mi lesz a költséggel?',
      a: ['1. ' + Art(k.n) + ' később került a chainre, ezért előbb resolve-ol (340.1).', '2. ' + k.why, '3. ' + Art(c.n) + ' counterelve: semmit nem csinál, lekerül a chainről, és a trashbe kerül (426.1.a, 426.1.a.1).', '4. A kifizetett költség, a Power is, nem jár vissza (426.1.c).'].join('\n'),
      r: '340.1, ' + k.r + ', 426.1.a, 426.1.a.1, 426.1.c',
    };
  }
  return null;
}
const RES: Record<string, string> = { countered: 'counterelve, semmit nem csinál, és a trashbe kerül (426.1.a, 426.1.a.1)', ok: 'resolve-ol', partial: 'resolve-ol, de nem minden utasítása hajtódik végre', fizzle: 'minden célpontja illegális, nem csinál semmit' };
/** Spellre vagy abilityre ható lap: az ellenfél Gusttal a te unitodat küldené kézbe, te erre játszod ki a lapot. */
function onSpell(c: Card, lgA: string, tg: string[]): Sc | null {
  for (const [bn, bq] of [['Gust', 'a battlefielden álló Shipyard Skulkeredet a kezedbe küldje'], ['Vengeance', 'megölje a Shipyard Skulkeredet']]) {
    const steps = [{ k: 'card', n: bn, pl: 'B', from: 'hand', tg: ['b0'], ext: {} }, { k: 'card', n: c.n, pl: 'A', from: 'hand', tg: tg.map((v) => (['b1', 'b5', 'b7'].includes(v) ? 'b0' : v)), ext: {} }];
    const cs = { ...mk(lgA, BASE_BD(), steps), turn: 'B' }; const r = run(cs);
    if (bad(r) || r.items[0]?.name !== c.n) continue;
    const refs = new Set<string>(['340.1']);
    const lines = r.items.map((it: any, i: number) => [(i + 1) + '. ' + Art(it.name) + ': ' + (RES[it.res] || it.res) + '.', ...instrLines(it, refs).map((l: string) => '   ' + l)]).flat();
    if (r.items.some((i: any) => i.res === 'countered')) ['426.1.a', '426.1.a.1'].forEach((x) => refs.add(x));
    const f2 = flag2(r);
    return {
      id: '', c: c.n, kind: 'valasz', f: f2 ? 2 : 1, cs, x: { items: r.items.map((i: any) => i.name), res: Object.fromEntries(r.items.map((i: any) => [i.name, i.res])) },
      q: 'Az ellenfél kijátssza ' + art(bn) + ' lapot, hogy ' + bq + '. Válaszként kijátszod ' + art(c.n) + ' lapot. Mi lesz a sorrend és az eredmény?',
      a: ['A később chainre tett lap resolve-ol előbb (340.1).', ...lines, ...(f2 ? ['Nyitott kérdés: ' + f2] : [])].join('\n'),
      r: sumRefs(refs),
    };
  }
  return null;
}
/** A célpont eltávolítása: B a saját unitját Retreattel, A unitját Gusttal viszi kézbe. */
function targetGone(c: Card, lgA: string, srcStep: any, extraBd: any[], label: string, sid: string): Sc | null {
  const tg: string[] = srcStep.tg || [];
  const ti = tg.findIndex((v) => ['b0', 'b1', 'b6', 'b7', 'b5'].includes(v));
  if (ti < 0) return null;
  const v = tg[ti]; const enemy = ['b1', 'b7', 'b5'].includes(v);
  const resp = enemy ? { k: 'card', n: 'Retreat', pl: 'B', from: 'hand', tg: [v], ext: {} } : { k: 'card', n: 'Gust', pl: 'B', from: 'hand', tg: [v], ext: {} };
  const UN: Record<string, string> = { b0: 'Shipyard Skulker', b1: 'Shipyard Skulker', b5: 'Vanguard Sergeant', b6: 'Recruit', b7: 'Recruit' };
  const cs = mk(lgA, [...BASE_BD(), ...extraBd], [srcStep, resp]); const r = run(cs);
  if (bad(r)) return null;
  const it = r.items.find((i: any) => i.name !== resp.n && i.instr.some((x: any) => x.st === 'ignored'));
  if (!it || r.items[0].name !== resp.n) return null;
  const refs = new Set<string>(['340.1']);
  const who = enemy ? 'az ellenfél ' + UN[v] + ' unitja' : 'a saját ' + UN[v] + ' unitod';
  const how = enemy ? 'a Retreat lappal visszaveszi a kezébe' : 'a Gust lappal visszaküldi a kezedbe (legfeljebb 3 Might, battlefielden áll)';
  const lines = instrLines(it, refs, 'celpont');
  const f2 = flag2(r);
  return {
    id: '', c: c.n, kind: 'celpont', f: f2 ? 2 : 1, cs, x: { items: r.items.map((i: any) => i.name), st: { [it.name]: it.instr.map((x: any) => x.st) } },
    q: label + ', a célpont ' + who + '. Az ellenfél válaszként ' + how + '. Mi történik a hatással?',
    a: ['1. ' + Art(resp.n) + ' később került a chainre, ezért előbb resolve-ol (340.1); a célpont elhagyja a boardot.', '2. ' + Art(it.name) + ' resolve-ol, utasításonként:', ...lines.map((l: string) => '   ' + l), ...(f2 ? ['Nyitott kérdés: ' + f2] : [])].join('\n'),
    r: sumRefs(refs), why: sid,
  };
}

/** A forrás eltávolítása: B Star-Crossed-dal az X unitot és a saját unitját kézbe küldi, mielőtt X triggere vagy abilityje resolve-ol. */
function sourceGone(c: Card, lgA: string, srcStep: any, extraBd: any[], xid: string, label: string, sid: string): Sc | null {
  const resp = { k: 'card', n: 'Star-Crossed', pl: 'B', from: 'hand', tg: ['b1', xid], ext: {} };
  const cs = mk(lgA, [...BASE_BD(), ...extraBd], [srcStep, resp]); const r = run(cs);
  if (bad(r)) return null;
  if (r.items[0].name !== 'Star-Crossed') return null;
  const it = r.items[1]; if (!it || !it.instr.length) return null;
  const refs = new Set<string>(['340.1', '359.3.f.2']);
  const lines = instrLines(it, refs, 'forras');
  const anyIgn = it.instr.some((x: any) => x.st === 'ignored');
  const f2 = flag2(r);
  return {
    id: '', c: c.n, kind: 'forras', f: f2 ? 2 : 1, cs, x: { items: r.items.map((i: any) => i.name), st: { [it.name]: it.instr.map((x: any) => x.st) } },
    q: label + ' Az ellenfél válaszként a Star-Crossed lappal visszaküldi ' + art(c.n) + ' lapot a kezedbe (és a saját Shipyard Skulkerét a kezébe). Mi fut le?',
    a: ['1. A Star-Crossed később került a chainre, ezért előbb resolve-ol (340.1); ' + c.n + ' a kezedbe kerül.', '2. ' + Art(it.name) + ' ettől még a chainen marad és resolve-ol: a forrás elvesztése nem törli. A forrásra vonatkozó adatot a végrehajtáskor nézi a játék (359.3.f.2).', ...lines.map((l: string) => '   ' + l), '3. ' + (anyIgn ? 'Ami a forrásra hivatkozik, elmarad; ami nem, lefut.' : 'Egyik utasítás sem hivatkozik a forrásra, ezért minden lefut.'), ...(f2 ? ['Nyitott kérdés: ' + f2] : [])].join('\n'),
    r: sumRefs(refs), why: sid,
  };
}

/** Deathknell és "when I die": az ellenfél a saját körében Vengeance-szel megöli X-et. */
function dies(c: Card, lgA: string, label: string): Sc | null {
  const cs = { ...mk(lgA, [...BASE_BD(), { n: c.n, pl: 'A', loc: 'bf0' }], [{ k: 'card', n: 'Vengeance', pl: 'B', from: 'hand', tg: [XID], ext: {} }]), turn: 'B' };
  const r = run(cs);
  if (bad(r) || r.items[0]?.name !== 'Vengeance') return null;
  const it = r.items.find((i: any) => i.name !== 'Vengeance'); if (!it) return null;
  const refs = new Set<string>(['340.1']);
  const lines = instrLines(it, refs); const f2 = flag2(r);
  const dk = /Deathknell/.test(label);
  if (dk) refs.add('808');
  return {
    id: '', c: c.n, kind: 'halal', f: f2 ? 2 : 1, cs, x: { items: r.items.map((i: any) => i.name), st: { [it.name]: it.instr.map((x: any) => x.st) } },
    q: 'Az ellenfél a saját körében Vengeance-szel megöli ' + art(c.n) + ' lapot. Mi történik ' + label + ' hatással?',
    a: ['1. A Vengeance resolve-ol, ' + c.n + ' meghal és a trashbe kerül.', '2. A halála triggerel' + (dk ? ' (Deathknell, 808)' : '') + ': a trigger a chainre kerül, és resolve-ol (340.1).', ...lines.map((l: string) => '   ' + l), ...(f2 ? ['Nyitott kérdés: ' + f2] : [])].join('\n'),
    r: sumRefs(refs),
  };
}
/** Deflect: az ellenfél Vengeance-szel választaná X-et, ezért plusz Powert fizet. */
function deflect(c: Card, lgA: string): Sc | null {
  const cs = { ...mk(lgA, [...BASE_BD(), { n: c.n, pl: 'A', loc: 'bf0' }], [{ k: 'card', n: 'Vengeance', pl: 'B', from: 'hand', tg: [XID], ext: {} }]), turn: 'B' };
  const r = run(cs);
  if (bad(r) || !r.rows.some((x: any) => /Deflect/.test(x[1]))) return null;
  const row = r.rows.find((x: any) => /Deflect/.test(x[1]));
  return {
    id: '', c: c.n, kind: 'deflect', f: 0, cs, x: { items: r.items.map((i: any) => i.name), has: ['Deflect'] },
    q: 'Az ellenfél Vengeance-szel választaná ' + art(c.n) + ' lapot. Mennyibe kerül neki, és mi történik?',
    a: ['1. ' + String(row[1]).replace(/<[^>]+>/g, '') + ' (809.1.c)', '2. A Deflect nem véd meg, csak drágítja a választást: ha kifizeti, a Vengeance megöli ' + art(c.n) + ' lapot.', '3. A plusz Power countereléskor sem jár vissza (426.1.c).'].join('\n'),
    r: '809.1.c, 426.1.c',
  };
}

/** Legend és battlefield triggere vagy abilityje célpont nélkül: a forrás nem hagyja el a helyét, a hivatkozás végig él. */
function stays(c: Card, lgA: string, step: any, label: string, sid: string): Sc | null {
  const cs = mk(lgA, BASE_BD(), [step]); const r = run(cs);
  if (bad(r) || !r.items.length) return null;
  const it = r.items[0]; if (!it.instr.length) return null;
  const refs = new Set<string>(['340.1', '359.3.f.2']);
  const lines = instrLines(it, refs); const f2 = flag2(r);
  const where = c.t === 'Legend' ? 'a Legend Zone-ban marad' : 'battlefieldként a board része marad';
  return {
    id: '', c: c.n, kind: 'onmaga', f: f2 ? 2 : 1, cs, x: { items: r.items.map((i: any) => i.name), st: { [it.name]: it.instr.map((x: any) => x.st) } },
    q: label + ' Számít, ha az ellenfél közben a unitjaidat mozgatja vagy kézbe küldi?',
    a: ['1. A forrás ' + where + ', ezért ami rá hivatkozik ("me", "here"), a végrehajtáskor is elérhető (359.3.f.2).', '2. ' + Art(it.name) + ' resolve-ol (340.1), utasításonként:', ...lines.map((l: string) => '   ' + l), '3. A unitok elmozdítása csak azt változtatja, hogy a végrehajtáskor kik vannak ott, ahová a hatás néz.', ...(f2 ? ['Nyitott kérdés: ' + f2] : [])].join('\n'),
    r: sumRefs(refs), why: sid,
  };
}
/** Unit vagy gear, amelyre más archetípus nem illik: az ellenfél a saját körében megöli (Vengeance, illetve An Offer You Can't Refuse). */
function killed(c: Card, lgA: string): Sc | null {
  const unit = c.t === 'Unit'; const k = unit ? 'Vengeance' : "An Offer You Can't Refuse";
  const loc = unit || /\[Deploy\]/.test(c.txt || '') ? 'bf0' : 'base';
  const cs = { ...mk(lgA, [...BASE_BD(), { n: c.n, pl: 'A', loc }], [{ k: 'card', n: k, pl: 'B', from: 'hand', tg: [XID], ext: {} }]), turn: 'B' };
  const r = run(cs);
  if (bad(r) || r.items[0]?.name !== k) return null;
  const refs = new Set<string>(['340.1']);
  const lines = r.items.map((it: any, i: number) => [(i + 1) + '. ' + Art(it.name) + ': ' + (RES[it.res] || it.res) + '.', ...instrLines(it, refs).map((l: string) => '   ' + l)]).flat();
  const f2 = flag2(r);
  return {
    id: '', c: c.n, kind: 'kill', f: f2 ? 2 : 1, cs, x: { items: r.items.map((i: any) => i.name), res: Object.fromEntries(r.items.map((i: any) => [i.name, i.res])) },
    q: 'Az ellenfél a saját körében ' + art(k) + ' lappal megöli ' + art(c.n) + ' lapot. Mi marad meg a lap hatásaiból?',
    a: [...lines, (unit ? 'A unit' : 'A gear') + ' a trashbe kerül: a folyamatos hatása megszűnik, és a triggerei ezután nem triggerelnek; ami már a chainen volt, az ettől még resolve-ol (359.3.f.2).', ...(f2 ? ['Nyitott kérdés: ' + f2] : [])].join('\n'),
    r: sumRefs(new Set([...refs, '359.3.f.2'])),
  };
}

/* ---------- egy lap forgatókönyvei ---------- */
function forCard(c: Card, lgA: string): { sc: Sc[]; text: Sc[] } {
  const sc: Sc[] = []; const text: Sc[] = [];
  const add = (s: Sc | null) => { if (s && sc.length < 3 && !sc.some((o) => o.kind === s.kind && o.why === s.why)) sc.push(s); return !!s; };
  if (c.t === 'Spell') {
    const vars = tgVariants(effOf(c));
    if (vars.length && vars[0].length) add(firstOk(vars, (tg) => targetGone(c, lgA, { k: 'card', n: c.n, pl: 'A', from: 'hand', tg, ext: {} }, [], 'Kijátszod ' + art(c.n) + ' lapot', 'spell')));
    add(firstOk(vars, (tg) => spellCounter(c, lgA, tg)));
  } else {
    const isUnit = c.t === 'Unit'; const isLegend = c.t === 'Legend';
    const xloc = isUnit || /\[Deploy\]/.test(c.txt || '') ? 'bf0' : 'base';
    const xBd = isLegend || c.t === 'Battlefield' ? [] : [{ n: c.n, pl: 'A', loc: xloc }];
    const xid = XID; const srcId = isLegend ? 'LA' : c.t === 'Battlefield' ? 'F0' : xid;
    const trs = triggersOf(c) as any[];
    trs.forEach((t, ti) => {
      if (sc.length >= 3 || t.dk || /^when I die\b/i.test(t.why || '')) return;
      const eff = t.eff + ' ' + (t.opts || []).join(' ');
      const isPlay = /^when you play (?:or move )?(?:me|this)\b/i.test(t.why || '');
      const modes = t.modal ? (t.opts || []).map((_: any, i: number) => i) : [undefined];
      for (const mode of modes) {
        const vars = tgVariants(mode === undefined ? eff : t.eff + ' ' + t.opts[mode]);
        const mk1 = (mtg: string[]) => {
        const step: any = isPlay && !isLegend ? { k: 'card', n: c.n, pl: 'A', from: 'hand', loc: xloc, tg: mtg, ext: {}, ...(mode !== undefined ? { mode } : {}) }
          : { k: 'tg', src: srcId, ti, pl: 'A', tg: mtg, ...(mode !== undefined ? { mode } : {}) };
        const bd = isPlay && !isLegend ? [] : xBd;
        const lab = isPlay && !isLegend ? 'Kijátszod ' + art(c.n) + ' lapot, a play triggere (' + q(t.why) + ') a chainre kerül' + (mode !== undefined ? ', a választott mód: ' + q(t.opts[mode]) : '') + '.'
          : Art(c.n) + ' triggere (' + q(t.why) + ') a chainre kerül' + (mode !== undefined ? ', a választott mód: ' + q(t.opts[mode]) : '') + '.';
        return { step, bd, lab }; };
        const sid = 't' + ti + 'm' + mode;
        if (isUnit && (REF.test(eff) || !sc.some((s) => s.kind === 'forras'))) add(firstOk(vars, (tg) => { const m = mk1(tg); return sourceGone(c, lgA, m.step, m.bd, isPlay ? 's0' : xid, m.lab, sid); }));
        if (vars.length && vars[0].length) add(firstOk(vars, (tg) => { const m = mk1(tg); return targetGone(c, lgA, m.step, m.bd, m.lab.replace(/\.$/, ''), sid); }));
        else if ((isLegend || c.t === 'Battlefield') && !sc.length) { const m = mk1([]); add(stays(c, lgA, m.step, m.lab, sid)); }
      }
    });
    if (isUnit && trs.some((t) => t.dk || /^when I die\b/i.test(t.why || ''))) { const t = trs.find((t) => t.dk || /^when I die\b/i.test(t.why || '')); add(dies(c, lgA, t.dk ? 'a Deathknell' : 'a ' + q(t.why))); }
    if (isUnit && !sc.length && /\[Deflect/.test(c.txt || '')) add(deflect(c, lgA));
    (abilitiesOf(c) as any[]).forEach((a, ai) => {
      if (sc.length >= 3 || a.add) return;
      const vars = tgVariants(a.eff);
      const st = (tg: string[]) => ({ k: 'ab', src: srcId, ai, n: c.n, pl: 'A', tg });
      const lab = 'Aktiválod ' + art(c.n) + ' abilityjét (' + q(a.label || a.cost) + ').';
      if (isUnit) add(firstOk(vars, (tg) => sourceGone(c, lgA, st(tg), xBd, xid, lab, 'a' + ai)));
      if (vars.length && vars[0].length) add(firstOk(vars, (tg) => targetGone(c, lgA, st(tg), xBd, lab.replace(/\.$/, ''), 'a' + ai)));
      else if ((isLegend || c.t === 'Battlefield') && !sc.length) add(stays(c, lgA, st([]), lab, 'a' + ai));
    });
    if (!sc.length && (isUnit || c.t === 'Gear')) add(killed(c, lgA));
  }
  if (!sc.length) {
    const b = interactions(c); const cs0 = b.flatMap((x) => x.cases);
    const pick = cs0.find((x) => x.flag !== 2) || cs0[0];
    if (pick) text.push({ id: '', c: c.n, kind: 'szoveg', q: 'Mi változik, ha a lapra vagy a hatására más hatás reagál?', a: pick.t, r: pick.r, f: pick.flag === 2 ? 2 : 0, why: 'nincs' });
  }
  return { sc, text };
}

/* ---------- kötegek ---------- */
function batches() {
  const ws = Object.keys(JSON.parse(readFileSync('../src/data/steps/ws_01.json', 'utf8')));
  const withCases = CARDS.filter((c: Card) => interactions(c).length);
  const champOf = (lg: Card) => (lg.ch || lg.tg[0]) as string;
  const LGS = CARDS.filter((c: Card) => c.t === 'Legend');
  const sa = LGS.filter((l: Card) => HARD_TIER[l.n]);
  const relOf = (lgs: Card[]) => new Set(lgs.flatMap((l: Card) => [l.n, ...CARDS.filter((c: Card) => c.tg.includes(champOf(l)) && (c.st.includes('Champion') || c.st.includes('Signature'))).map((c: Card) => c.n)]));
  const b1 = new Set([...relOf(sa), ...ws]);
  const b2 = new Set([...relOf(LGS.filter((l: Card) => !HARD_TIER[l.n]))].filter((n) => !b1.has(n)));
  const lgFor = (c: Card) => { const l = LGS.find((l: Card) => c.t !== 'Legend' && c.tg.includes(champOf(l)) && HARD_TIER[l.n]) || LGS.find((l: Card) => c.tg.includes(champOf(l))); return c.t === 'Legend' ? c.n : l ? l.n : LG_A; };
  return { withCases, b1, b2, lgFor };
}

it('generálás', () => {
  const B = process.env.BATCH || '1';
  const { withCases, b1, b2, lgFor } = batches();
  const sel = withCases.filter((c: Card) => (B === '1' ? b1.has(c.n) : B === '2' ? b2.has(c.n) : !b1.has(c.n) && !b2.has(c.n)));
  const out: Sc[] = []; const stat = { cards: sel.length, withSc: 0, sc: 0, text: 0 };
  const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  sel.forEach((c: Card) => {
    const lg = lgFor(c); CUR = c.n; BF = c.t === 'Battlefield' ? c.n : '';
    const { sc, text } = forCard(c, lg);
    if (sc.length) stat.withSc++;
    [...sc, ...text].forEach((s, i) => { s.id = slug(c.n) + '-' + s.kind + '-' + i; out.push(s); });
    stat.sc += sc.length; stat.text += text.length;
  });
  mkdirSync('src/domain/chain/scenarios', { recursive: true });
  writeFileSync('src/domain/chain/scenarios/sc_' + B + '.json', JSON.stringify(out.map(({ why, ...s }) => ({ ...s, q: s.q.replace(DASH, ': '), a: s.a.replace(DASH, ': '), ...(s.cs ? {} : { why: 'Az elemző ezt a helyzetet nem futtatja' }) })), null, 0));
  writeFileSync('/tmp/syn/scgen_' + B + '.stat.json', JSON.stringify(stat));
  writeFileSync('/tmp/syn/scgen_' + B + '.dbg.json', JSON.stringify(DBG, null, 1));
});
