/* Forgatókönyv-generátor az "Interakciók" blokkhoz (nem része a tesztkörnek).
   Futtatás: BATCH=1 npx vitest run --config unit/gen/vitest.config.ts unit/gen/scgen.gen.ts
   Laponként a lap saját forrásaira (spell, play trigger, más trigger, activated ability) valós ellenlappal épít Chain helyzetet,
   lefuttatja az elemzőt, és a kérdést és a lépésenkénti választ az elemző eredményéből írja meg. Csak az a forgatókönyv marad,
   amelyik szabályos (nincs "Nem szabályos" és "nincs megadva" sor), és az ellenhatás ténylegesen érvényesül; a többi lapnál
   szöveges forgatókönyv készül a gépi esetből, gomb nélkül, indokkal. Kimenet: src/domain/chain/scenarios/sc_<köteg>.json. */
import { it } from 'vitest';
import { genOut } from './out';
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { CARDS } from '../../src/domain/data/store';
import { analyze } from '../../src/render/html/chainReport';
import { triggersOf, abilitiesOf, phrasesTxt } from '../../src/domain/chain/parser';
import { DK_LINE, KW_ONLY, TRIG_LINE, stripRem } from '../../src/domain/chain/text';
import { interactions } from '../../src/domain/chain/interact';
import { HARD_TIER, HARD_EXAMPLES } from '../../src/domain/chain/hardExamples';
import { SCENARIOS } from '../../src/domain/chain/scenarios';
import { art, Art } from '../../src/domain/chain/engine/labels';
import { genCs, GEN_LG_A } from '../../src/domain/chain/genScenarios';
import { D4_PLAY, D4_WHY, FLAG2, flag2Text } from './flag2';
import { TRIG_COST, trigCostNote, TRIG_COST_REFS } from './trigcost';
import { srcModes, srcModesStep } from './modes';

type Cs = any; type Card = any;
const LG_A = GEN_LG_A;
const BASE_BD = (): any[] => [];
const XID = 'b8';
let BF = '';
/** A helyzet tömör alakja (GenSpec) a cs mezőben; a futtatáshoz genCs bontja ki. */
const mk = (lgA: string, x: any[], steps: any[]): Cs => ({ l: lgA, ...(BF ? { f: BF } : {}), ...(x.length ? { x } : {}), s: steps });
const DBG: Record<string, string[]> = {}; let CUR = ''; const MISSING: string[] = [];
/** A kézi forgatókönyvekkel és a Példák kérdéseivel már lefedett lapok. */
const COVERED = new Set<string>([...SCENARIOS.flatMap((s) => s.cards), ...HARD_EXAMPLES.flatMap((e) => { const cs: any = e.cs(); return [cs.lg.A, cs.lg.B, ...cs.bd.map((b: any) => b.n), ...cs.steps.map((x: any) => x.n)].filter(Boolean); })]);
const run = (cs: Cs) => { try { const r = analyze(JSON.parse(JSON.stringify(genCs(cs)))) as any; if (bad(r)) (DBG[CUR] ||= []).push(JSON.stringify(cs.s).slice(0, 160) + ' => ' + (r.rows.filter((x: any) => /nincs megadva|szabályos/.test(x[1])).map((x: any) => x[1]).join(' / ').slice(0, 300) || (r.empty ? 'üres' : ''))); return r; } catch (e) { (DBG[CUR] ||= []).push('HIBA ' + String(e).slice(0, 200)); return null; } };
/* nem szabályos lépés, hiányzó adat, vagy az elemző maga jelzi, hogy valamit nem követ vagy feltételez: ilyen helyzetből nincs forgatókönyv */
const condUnchecked = (r: any) => r.items.some((i: any) => i.instr.some((x: any) => x.st === 'executed' && /\bif\b(?! you do)/i.test(x.t))
  && !r.rows.some((y: any) => String(y[1]).includes(i.name + ' resolve-ol') && /feltétel/.test(y[1])));
const bad = (r: any) => !r || r.empty || r.rows.some((x: any) => /nincs megadva|Nem szabályos|nem szabályos|nem követi|nem követett|feltételez/.test(x[1])) || condUnchecked(r);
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
    /* "an Equipment with the same controller" (Relentless Pursuit, Angle Shot): the gear of the controller of the unit chosen with it */
    const sc = p.sameCtrl && p.type === 'gear' ? (keys.some((x) => x === 'uf' || x === 'ub') ? 'gf' : 'ge') : null;
    const k = sc ? sc : p.type === 'unit' ? (p.rel === 'friendly' ? (p.base ? 'ub' : 'uf') : 'ue') : p.type === 'gear' ? (p.rel === 'friendly' ? 'gf' : 'ge') : p.type === 'perm' ? 'ue' : p.type === 'battlefield' ? 'bf' : p.type === 'spell' || p.type === 'ability' ? 'sp' : null;
    if (!k) return [];
    keys.push(k);
  }
  const used: Record<string, number> = {};
  const base = keys.map((k) => { const i = used[k] || 0; used[k] = i + 1; return CANDS[k][Math.min(i, CANDS[k].length - 1)]; });
  const out = [base];
  keys.forEach((k, i) => CANDS[k].forEach((v) => { if (v !== base[i]) { const t = base.slice(); t[i] = v; out.push(t); } }));
  /* ugyanaz a lap két célpontként nem választható ("two friendly units", Back to Back: b6, b6) */
  return out.filter((t) => new Set(t).size === t.length).slice(0, 10);
}
const firstOk = (vars: string[][], f: (tg: string[]) => Sc | null): Sc | null => { for (const v of vars.length ? vars : [[]]) { const r = f(v); if (r) return r; } return null; };

const effOf = (c: Card) => (c.txt || '').split('\n').map(stripRem).filter((l: string) => l && !/^\[(Action|Reaction)\]$/.test(l)).join(' ');

type Sc = { id: string; c: string; kind: string; q: string; a: string; r: string; f: number; cs?: Cs; x?: any; why?: string };

/** Az X elem utasításainak sorsa, magyarázattal (az elemző állapota és szabályszáma). */
function instrLines(item: any, refs: Set<string>, ctx: 'forras' | 'celpont' | '' = ''): string[] {
  /* a cost modifier is no instruction of the effect; a play instruction with a cost condition ("play a unit with cost no more than [3]",
     Glasc Mixologist) is */
  return item.instr.filter((x: any) => (!/\bcosts?\b[^.]*\b(?:less|more|reduced|increased)\b/i.test(x.t) || /^\s*(?:you may )?play\b/i.test(x.t)) && !/^Use only\b/i.test(x.t)).map((x: any) => {
    /* a triggered ability's cost (383.3.b) is no instruction of the effect: the quote leaves it out, and when the effect does not
       happen the step says that the paid cost is not given back */
    const tc = / triggere$/.test(String(item.name)) ? TRIG_COST.exec(String(x.t).trim()) : null;
    const tx = tc ? String(x.t).trim().slice(tc[0].length) : x.t;
    if (tc && x.st !== 'executed') TRIG_COST_REFS.forEach((v) => refs.add(v));
    const cn = tc && x.st !== 'executed' ? ' ' + trigCostNote(tc[1]).replace(/^a/, 'A') + ' (' + TRIG_COST_REFS.join(', ') + ').' : '';
    return line(x, q(tx.length > 90 ? tx.slice(0, 87).replace(/\s+\S*$/, '') + '...' : tx)) + cn;
  });
  function line(x: any, t: string): string {
    const ref = x.ref || '';
    ref.split(/,\s*/).filter(Boolean).forEach((v: string) => refs.add(v));
    /* open rule question (flag 2): the step shows both readings instead of a result */
    const f2 = FLAG2[CUR];
    /* exec: the question is whether the executed instruction can be followed; an Ignored one (359.3.e.14.a) is decided by the rules */
    if (f2 && f2.re.test(x.t) && (f2.exec ? x.st === 'executed' || x.st === 'negated' : x.st !== 'executed')) { const ft = flag2Text(f2); (ft.match(/\b\d{3}(?:\.[\da-z]+)+/g) || []).forEach((v) => refs.add(v)); return t + ': ' + ft; }
    /* a card played while the effect resolves (D4): the play happens, best reading with its derivation */
    if (x.st === 'executed' && D4_PLAY[CUR]?.test(x.t)) { ['420.3.a', '312.1.b.1', '420.3.b.2'].forEach((v) => refs.add(v)); return t + ': végrehajtódik (' + D4_WHY + ').'; }
    if (x.st === 'executed') return t + ': végrehajtódik.';
    if (x.st === 'partial') { refs.add('359.3.e.8'); return t + ': csak a még legális célpontra hajtódik végre (359.3.e.8).'; }
    /* the words of the text that refer to the target or the source ("They", "their"; "We", "our") */
    const lw = (re: RegExp) => [...new Set((String(x.t).match(re) || []).map((w: string) => '"' + w + '"'))].slice(0, 3).join(', ');
    if (x.st === 'ignored' && ctx === 'forras' && (REF.test(x.t) || /\b(?:we|our|us)\b/i.test(x.t))) {
      ['359.3.e.12', '359.3.e.6'].forEach((v) => refs.add(v));
      return t + ': Ignored, mert a forrásra hivatkozik (' + lw(/\b(?:here|my|me|I|I'm|we|our|us)\b/gi) + '), és a forrás már nincs a boardon, így az adata (' + (/\bhere\b/i.test(t) ? 'a helye' : 'például a Mightja') + ') null (' + [...new Set(['359.3.e.12', ...(ref || '359.3.e.6').split(/,\s*/)])].join(', ') + ').';
    }
    if (x.st === 'ignored') {
      if (/359\.3\.f\.2|359\.3\.e\.12/.test(ref)) return t + ': Ignored, mert ' + (ctx === 'celpont' ? 'a már illegális célpont adatára hivatkozik (' + (lw(/\b(?:its|it|they|their|them|that unit|each other)\b/gi) || 'a célpontra') + ')' : ctx === 'forras' ? 'a forrásra hivatkozik ("here", "my", "me"), és a forrás már nincs a boardon' : 'a hivatkozott objektum már nem elérhető') + ', így az érték null (' + ref + ').';
      if (/359\.3\.e\.14/.test(ref)) return t + ': Ignored, mert a hozzá kapcsolt korábbi utasítás Ignored lett (' + ref + ').';
      if (ctx === 'forras' && /\bhere\b/i.test(x.t)) return t + ': Ignored, mert a "here" a forrás helyét jelenti, a forrás már nincs a boardon, így a célpont nem felel meg a feltételnek (' + (ref || '359.3.e.6') + ', 359.3.f.2).';
      return t + ': Ignored, mert a célpontja már nem legális (' + (ref || '359.3.e.6') + ').';
    }
    if (x.st === 'negated' && /403\.4/.test(ref)) return t + ': a reflexív trigger választásához nincs legális lehetőség, ezért a trigger választás nélkül lekerül a chainről (' + ref + '; ez nem counter).';
    if (x.st === 'negated') return t + ': Negated, mert nem célpont miatt nem hajtható végre (például a forrás már ready, vagy nincs mire hatnia) (' + (ref || '359.3.e.6') + ').';
    return t + ': nem hajtódik végre, mert a feltétele nem teljesül' + (ref ? ' (' + ref + ')' : '') + '.';
  }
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
      a: ['1. ' + Art(k.n) + ' később került a chainre, ezért előbb resolve-ol (340.1).', '2. ' + k.why, '3. ' + Art(c.n) + ' counterelve: semmit nem csinál, lekerül a chainről, és a trashbe kerül (426.1.a, 426.1.a.1).', '4. A kifizetett költség' + ((c.p ?? 0) > 0 ? ', a Power is,' : '') + ' nem jár vissza (426.1.c).'].join('\n'),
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
    const cs = { ...mk(lgA, BASE_BD(), steps), t: 'B' }; const r = run(cs);
    if (bad(r) || r.items[0]?.name !== c.n) continue;
    const refs = new Set<string>(['340.1']);
    /* "Return it to its owner's hand instead of putting it in their trash" (Abandon): a counterelt spell a kézbe megy (a lap szövege, 426.1.a) */
    const toHand = /owner's hand instead of putting it in their trash/i.test(c.txt || '');
    const lines = r.items.map((it: any, i: number) => [(i + 1) + '. ' + Art(it.name) + ': ' + (it.res === 'countered' && toHand && it.name !== c.n ? 'counterelve, semmit nem csinál, és ' + art(c.n) + c.n + ' szövege szerint a trash helyett a gazdája kezébe kerül (426.1.a)' : RES[it.res] || it.res) + '.', ...instrLines(it, refs).map((l: string) => '   ' + l)]).flat();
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
function sourceGone(c: Card, lgA: string, srcStep: any, extraBd: any[], xid: string, label: string, sid: string, eff = ''): Sc | null {
  if (/can't be chosen/i.test(c.txt || '')) return null; // a választhatósági tiltást a helyzet nem modellezi
  const own = ['b1', 'b7', 'b5'].find((v) => !(srcStep.tg || []).includes(v))!;
  const resp = { k: 'card', n: 'Star-Crossed', pl: 'B', from: 'hand', tg: [own, xid], ext: {} };
  const OWN: Record<string, string> = { b1: 'Shipyard Skulker', b7: 'Recruit', b5: 'Vanguard Sergeant' };
  const cs = mk(lgA, [...BASE_BD(), ...extraBd], [srcStep, resp]); const r = run(cs);
  if (bad(r)) return null;
  if (r.items[0].name !== 'Star-Crossed') return null;
  /* several items of the card (Akshan: Weaponmaster trigger and play trigger): the one with most instructions of this effect */
  const lc = eff.toLowerCase(); const scr = (i: any) => (i.instr || []).filter((x: any) => lc.includes(String(x.t || '').replace(/\.\s*$/, '').toLowerCase().slice(0, 40))).length;
  const rest = r.items.slice(1); const it = eff && rest.length > 1 ? rest.reduce((a: any, b: any) => (scr(b) > scr(a) ? b : a), rest[0]) : rest[0];
  if (!it || !it.instr.length) return null;
  const refs = new Set<string>(['340.1', '359.3.f.2']);
  /* "this battlefield" on a unit (Azir, Sovereign): the source is in the hand, the place is null, the move is Ignored (359.3.f.2 example,
     359.3.e.12; best reading 2026-12-12); the analyzer executes it. A delayed move (Iascylla) is not decided here */
  const TB = c.t === 'Unit' ? /\bthis battlefield\b/i : null;
  const tbIgn = !!TB && it.instr.some((x: any) => x.st === 'executed' && TB.test(x.t) && !/\bat the start of\b/i.test(x.t));
  if (tbIgn) refs.add('359.3.e.12');
  const lines = instrLines(it, refs, 'forras').map((l: string) => (tbIgn && TB!.test(l) && !/\bat the start of\b/i.test(l) && /: végrehajtódik\.$/.test(l) ? l.replace(/: végrehajtódik\.$/, ': Ignored: a "this battlefield" a forrás resolve-kori helye, a forrás a kezedben van, így a hely null (levezetés).') : l));
  /* ha a forrásra hivatkozó utasítás mégis végrehajtódna, az elemző ezt a helyzetet nem követi: nincs forgatókönyv */
  if (it.instr.some((x: any) => x.st === 'executed' && REF.test(x.t))) return null;
  const anyIgn = tbIgn || it.instr.some((x: any) => x.st === 'ignored');
  const f2 = flag2(r);
  /* modes the analyzer does not split (Udyr, Wildman): name them and what each does without the source */
  const md = srcModes(c.txt, it.instr.map((x: any) => x.t).join(' '));
  if (md) ['355.3', '359.3.e.6', '359.3.e.12'].forEach((v) => refs.add(v));
  return {
    id: '', c: c.n, kind: 'forras', f: f2 ? 2 : 1, cs, x: { items: r.items.map((i: any) => i.name), st: { [it.name]: it.instr.map((x: any) => x.st) } },
    q: label + ' Az ellenfél válaszként a Star-Crossed lappal visszaküldi ' + art(c.n) + ' lapot a kezedbe (és a saját ' + OWN[own] + ' unitját a kezébe). Mi fut le?',
    a: ['1. A Star-Crossed később került a chainre, ezért előbb resolve-ol (340.1); ' + c.n + ' a kezedbe kerül.', '2. ' + Art(it.name) + ' ettől még a chainen marad és resolve-ol: a forrás elvesztése nem törli. A forrásra vonatkozó adatot a végrehajtáskor nézi a játék (359.3.f.2).', ...lines.map((l: string) => '   ' + l), '3. ' + (md ? srcModesStep(md) : anyIgn ? 'Ami a forrásra hivatkozik, elmarad; ami nem, lefut.' : 'Egyik utasítás sem hivatkozik a forrásra, ezért minden lefut.'), ...(f2 ? ['Nyitott kérdés: ' + f2] : [])].join('\n'),
    r: sumRefs(refs), why: sid,
  };
}

/** Deathknell és "when I die": az ellenfél a saját körében Vengeance-szel megöli X-et. */
function dies(c: Card, lgA: string, label: string): Sc | null {
  if (/can't be chosen/i.test(c.txt || '')) return null;
  const cs = { ...mk(lgA, [...BASE_BD(), { n: c.n, pl: 'A', loc: 'bf0' }], [{ k: 'card', n: 'Vengeance', pl: 'B', from: 'hand', tg: [XID], ext: {} }]), t: 'B' };
  const r = run(cs);
  if (bad(r) || r.items[0]?.name !== 'Vengeance') return null;
  const it = r.items.find((i: any) => i.name !== 'Vengeance'); if (!it) return null;
  const refs = new Set<string>(['340.1']);
  const lines = instrLines(it, refs); const f2 = flag2(r);
  const dk = /Deathknell/.test(label);
  if (dk) refs.add('808'); refs.add('808.1.d.2');
  return {
    id: '', c: c.n, kind: 'halal', f: f2 ? 2 : 1, cs, x: { items: r.items.map((i: any) => i.name), st: { [it.name]: it.instr.map((x: any) => x.st) } },
    q: 'Az ellenfél a saját körében Vengeance-szel megöli ' + art(c.n) + ' lapot. Mi történik ' + label + ' hatással?',
    /* the death trigger is added to the chain before the card is moved to the trash (808.1.d.2) */
    a: ['1. A Vengeance resolve-ol, ' + c.n + ' meghal.', '2. A halála triggerel' + (dk ? ' (Deathknell, 808)' : '') + ': a trigger még azelőtt a chainre kerül, hogy a lap a trashbe kerülne (808.1.d.2); utána a lap a trashbe kerül, a trigger pedig resolve-ol (340.1).', ...lines.map((l: string) => '   ' + l), ...(f2 ? ['Nyitott kérdés: ' + f2] : [])].join('\n'),
    r: sumRefs(refs),
  };
}
/** Deflect: az ellenfél Vengeance-szel választaná X-et, ezért plusz Powert fizet. */
function deflect(c: Card, lgA: string): Sc | null {
  if (/can't be chosen/i.test(c.txt || '')) return null;
  const cs = { ...mk(lgA, [...BASE_BD(), { n: c.n, pl: 'A', loc: 'bf0' }], [{ k: 'card', n: 'Vengeance', pl: 'B', from: 'hand', tg: [XID], ext: {} }]), t: 'B' };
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
    q: label + ' Mi hajtódik végre, és hat rá, ha az ellenfél közben a forrás ellen próbál tenni?',
    a: ['1. A forrás ' + where + ', ezért ami rá hivatkozik ("me", "here"), a végrehajtáskor is elérhető (359.3.f.2).', '2. ' + Art(it.name) + ' resolve-ol (340.1), utasításonként:', ...lines.map((l: string) => '   ' + l), '3. A forrást az ellenfél nem tudja eltávolítani, csak azt változtathatja meg, kik vannak a végrehajtáskor ott, ahová a hatás néz.', ...(f2 ? ['Nyitott kérdés: ' + f2] : [])].join('\n'),
    r: sumRefs(refs), why: sid,
  };
}
/** What the killed card loses, from its own text: passive lines and keywords (365.1), triggers other than the death trigger, and
    buffs or Might changes it gives itself (124.1). Only the parts the card has (Buhru Captain has no passive ability). */
function afterKill(c: Card, refs: Set<string>): { main: string; self: string } {
  const ls = (c.txt || '').split('\n').map((l: string) => stripRem(l).trim()).filter(Boolean);
  const trig = ls.filter((l: string) => TRIG_LINE.test(l) || DK_LINE.test(l));
  const abs = abilitiesOf(c) as any[]; const abil = abs.length;
  const kw = ls.some((l: string) => KW_ONLY.test(l));
  /* an activated ability line starts with its own cost and a colon; other lines with a colon stay passive lines */
  const abLine = (l: string) => /^[^.]*\]\s*:/.test(l) || abs.some((a: any) => { const k = String(a.cost || '').trim(); return !!k && l.startsWith(k) && l.slice(k.length).trim().startsWith(':'); });
  /* lines that only count while the card is played ("You may pay [C] as an additional cost to play me", "I cost [1] less") are not
     continuous effects on the board (366.2.a) */
  const playOnly = (l: string) => /\bas an additional cost\b|\bas you play (?:me|this)\b|\bI cost\b|\benter ready\b|\bplay (?:me|this) from\b/i.test(l);
  const pas = ls.filter((l: string) => !KW_ONLY.test(l) && !TRIG_LINE.test(l) && !DK_LINE.test(l) && !abLine(l) && !playOnly(l) && !/^[-*\u2013\u2014]\s/.test(l)).length > 0; // modal option lines belong to their trigger
  const other = trig.filter((l: string) => !/Deathknell|\bwhen I die\b/i.test(l)).length > 0;
  const self = /\bbuff me\b|\bgive me\b|\bI get\b/i.test(c.txt || '');
  const out: string[] = [];
  if (pas) { out.push('a folyamatos hatása megszűnik'); refs.add('365.1'); }
  if (kw) { out.push('a keywordjei sem érvényesek tovább'); refs.add('365.1'); }
  if (other) out.push('a triggerei ezután nem triggerelnek');
  if (abil) out.push('az activated abilityje nem aktiválható');
  const sf = self ? 'Ha a saját hatása buffot vagy Might módosítást adott neki, az elvész, mert a trashbe került lap új objektum.' : '';
  if (self) refs.add('124.1');
  return { main: out.length ? out.join(', ') : self ? 'a saját magának adott módosítások elvesznek' : 'a lapnak nincs a boardhoz kötött hatása', self: out.length ? sf : '' };
}
/** Unit vagy gear, amelyre más archetípus nem illik: az ellenfél a saját körében megöli (Vengeance, illetve An Offer You Can't Refuse). */
function killed(c: Card, lgA: string): Sc | null {
  if (/can't be chosen/i.test(c.txt || '')) return null;
  const unit = c.t === 'Unit'; const k = unit ? 'Vengeance' : "An Offer You Can't Refuse";
  const loc = unit || /\[Deploy\]/.test(c.txt || '') ? 'bf0' : 'base';
  const cs = { ...mk(lgA, [...BASE_BD(), { n: c.n, pl: 'A', loc }], [{ k: 'card', n: k, pl: 'B', from: 'hand', tg: [XID], ext: {} }]), t: 'B' };
  const r = run(cs);
  if (bad(r) || r.items[0]?.name !== k) return null;
  const refs = new Set<string>(['340.1']);
  const lines = r.items.map((it: any, i: number) => [(i + 1) + '. ' + Art(it.name) + ': ' + (RES[it.res] || it.res) + '.', ...instrLines(it, refs).map((l: string) => '   ' + l)]).flat();
  const f2 = flag2(r); const ak = afterKill(c, refs);
  return {
    id: '', c: c.n, kind: 'kill', f: f2 ? 2 : 1, cs, x: { items: r.items.map((i: any) => i.name), res: Object.fromEntries(r.items.map((i: any) => [i.name, i.res])) },
    q: 'Az ellenfél a saját körében ' + art(k) + ' lappal megöli ' + art(c.n) + ' lapot. Mi marad meg a lap hatásaiból?',
    a: [...lines, (unit ? 'A unit' : 'A gear') + ' a trashbe kerül: ' + ak.main + '; ami már a chainen volt, az ettől még resolve-ol (359.3.f.2).' + (ak.self ? ' ' + ak.self : ''), ...(f2 ? ['Nyitott kérdés: ' + f2] : [])].join('\n'),
    r: sumRefs(new Set([...refs, '359.3.f.2'])),
  };
}

/** Erőforrást adó ability: az ellenfél Falling Starral lő két unitodra, te válaszként aktiválod az Add abilityt. No follow-up card is
    played with the resource: a fixed rescue card (Retreat) is often outside the deck's domains (103.2.b), and a "Spend this ... only"
    restriction (Diana, Scorn of the Moon) may forbid it. A [Legion] ability is only active after another card this turn (812.1.b.1),
    which this situation does not give, so it gets no scenario. */
function addAb(c: Card, lgA: string, ai: number, srcId: string, xBd: any[]): Sc | null {
  const abTxt = String(((abilitiesOf(c) as any[])[ai] || {}).cost || '') + ' ' + String(((abilitiesOf(c) as any[])[ai] || {}).eff || '');
  if (/\[Legion\]/.test(abTxt) || /\[Legion\]/.test(c.txt || '')) return null;
  const steps = [{ k: 'card', n: 'Falling Star', pl: 'B', from: 'hand', tg: ['b0', 'b6'], ext: {} }, { k: 'ab', src: srcId, ai, n: c.n, pl: 'A', tg: [] }];
  const cs = { ...mk(lgA, [...BASE_BD(), ...xBd], steps), t: 'B' }; const r = run(cs);
  if (bad(r) || !r.rows.some((x: any) => /Erőforrást ad/.test(x[1]))) return null;
  const fs = r.items.find((i: any) => i.name === 'Falling Star'); if (!fs) return null;
  const refs = new Set<string>(['430.2', '337.2']);
  const lines = instrLines(fs, refs, 'celpont');
  const lim = (c.txt || '').split('\n').map((l) => stripRem(l)).join(' ').match(/\b(?:Spend|Use) (?:this|these|it)\b[^.]*\bonly\b[^.]*\./i);
  return {
    id: '', c: c.n, kind: 'add', f: 0, cs, x: { items: r.items.map((i: any) => i.name), st: { 'Falling Star': fs.instr.map((x: any) => x.st) }, has: ['Erőforrást ad'] },
    q: 'Az ellenfél Falling Starral lő két unitodra (Shipyard Skulker és Recruit). Válaszként aktiválod ' + art(c.n) + ' erőforrást adó abilityjét. Reagálhat az ellenfél az abilityre?',
    a: ['1. Nem: az erőforrást adó ability a chainre kerül, de a finalizálás után azonnal resolve-ol, ezért rá nem lehet reagálni (430.2, 337.2).', '2. A Falling Star ezután resolve-ol, utasításonként:', ...lines.map((l: string) => '   ' + l),
      ...(lim ? ['3. A kapott erőforrást csak a lap korlátozása szerint költheted el: "' + lim[0].trim() + '"'] : [])].join('\n'),
    r: sumRefs(refs),
  };
}

/* ---------- szöveges forgatókönyvek (az elemző nem futtatja) ---------- */
const NOTRUN = 'az elemző ezt a helyzetet nem futtatja';
const TEXT: Record<string, { q: string; a: string; r: string; f: number; why: string }> = {
  'Crescent Strike': { f: 1, r: '340.1, 359.3.e.5, 359.3.e.6, 355.10.d', why: 'a "there" a választott battlefieldre mutat, ezt az elemző a forrás helyeként kezeli',
    q: 'Kijátszod a Crescent Strike lapot: battlefieldet és ott egy enemy unitot választasz. Az ellenfél válaszként a Retreat lappal visszaveszi a választott unitot. Mi marad a hatásból?',
    a: '1. A Retreat később került a chainre, ezért előbb resolve-ol (340.1); a választott unit a kezébe kerül.\n2. "Deal 4 to that unit": Ignored, mert a célpontja már nem legális (359.3.e.5, 359.3.e.6).\n3. "1 to each other enemy unit there": végrehajtódik, mert a battlefield célpont legális maradt, az "each" pedig nem célpontos, a resolve-kor ott állókra hat (355.10.d).' },
  'Heedless Resurrection': { f: 0, r: '340.1, 426.1.a, 426.1.c, 426.1.c.1', why: 'a kiegészítő költségként megölt unitot a lépés nem tudja megadni',
    q: 'Kijátszod a Heedless Resurrection lapot, kiegészítő költségként megölsz egy friendly unitot. Az ellenfél válaszként a Wind Wall lappal countereli. Visszakapod a megölt unitot?',
    a: '1. A Wind Wall később került a chainre, ezért előbb resolve-ol (340.1).\n2. A Heedless Resurrection counterelve: semmit nem csinál, unit nem jön vissza a trashből (426.1.a).\n3. A kiegészítő költség sem jár vissza: a megölt unit a trashben marad (426.1.c, 426.1.c.1).' },
  Sacrifice: { f: 0, r: '340.1, 426.1.a, 426.1.c, 426.1.c.1', why: 'a kiegészítő költségként megölt unitot a lépés nem tudja megadni',
    q: 'Kijátszod a Sacrifice lapot, kiegészítő költségként megölöd egy [Mighty] friendly unitodat. Az ellenfél válaszként a Wind Wall lappal countereli. Húzol?',
    a: '1. A Wind Wall később került a chainre, ezért előbb resolve-ol (340.1).\n2. A Sacrifice counterelve: nem húzol, és nem channelölsz (426.1.a).\n3. A megölt unit a trashben marad, mert a kiegészítő költség countereléskor sem jár vissza (426.1.c, 426.1.c.1).' },
  'Rocket Barrage': { f: 1, r: '820.2.a, 340.1, 359.3.e.6', why: 'a base-ben álló enemy unit nincs az alap-pályán',
    q: 'Kifizeted a Rocket Barrage Repeat költségét: először "Deal 4 to a unit in a base", másodszor "Kill a gear" módot választasz. Az ellenfél válaszként a Retreat lappal visszaveszi a base-ében álló unitot. Mi marad?',
    a: '1. A második végrehajtáshoz másik mód is választható (820.2.a).\n2. A Retreat előbb resolve-ol (340.1), a unit a kezébe kerül.\n3. "Deal 4 to a unit in a base": Ignored, mert a célpontja már nem legális (359.3.e.6).\n4. "Kill a gear": végrehajtódik, mert annak a célpontja legális maradt.' },
  'Strike Down': { f: 1, r: '340.1, 359.3.e.6, 359.3.e.12, 359.3.e.14.a', why: 'felszerelt unit nincs az alap-pályán',
    q: 'Kijátszod a Strike Down lapot a felszerelt, 3 Mightú unitodra. Az ellenfél válaszként a Gust lappal visszaküldi azt a kezedbe. Mi történik?',
    a: '1. A Gust előbb resolve-ol (340.1), a unit a kezedbe kerül.\n2. "It deals damage equal to its Might to an enemy unit": Ignored, mert a forrásként választott unit már nem legális célpont, a Mightja null (359.3.e.6, 359.3.e.12).\n3. "Then detach an Equipment from it": Ignored, mert a hozzá kapcsolt korábbi utasítás Ignored lett (359.3.e.14.a).' },
  'Vi, Piltover Enforcer': { f: 2, r: '467.2.c.4, 467.2.c.5', why: 'az "excess damage" feltételt az elemző nem dönti el, a Core Rules nem definiálja',
    q: 'Combatban 4 damage-et osztasz egy 3 Mightú enemy unitra, amelyen már 2 damage van, és conquerelsz. Triggerel Vi legendje?',
    a: 'Nyitott kérdés: mennyi az "excess damage".\n1. értelmezés: a lethalhoz szükséges damage fölötti rész. A unitnak 1 kellett, így 3 a többlet. Eredmény: Vi triggerel, és readyzhetsz egy unitot.\n2. értelmezés: a Might fölötti rész. 4 - 3 = 1. Eredmény: nem triggerel.' },
  'Akali, Silent': { f: 0, r: '355.9.b', why: 'a választhatósági tiltást az alap-pályás helyzet nem modellezi',
    q: 'Az ellenfél a Vengeance lappal választaná Akalit, amikor nincs combatban. Megteheti?',
    a: '1. Nem: Akali, Silent nem választható enemy spellel vagy abilityvel, amíg nincs combatban, ezért nem érvényes célpont (355.9.b).\n2. Combat közben már választható, így a Vengeance csak ekkor célozhatja.' },
  Hush: { f: 0, r: '340.1, 426.1.a, 426.1.c', why: NOTRUN,
    q: 'Az ellenfél kijátssza a Vengeance lapot (Power költsége [A][A]), te válaszként a Hush lappal counterelnéd. Sikerül?',
    a: '1. A Hush később került a chainre, ezért előbb resolve-ol (340.1).\n2. A feltétele teljesül, mert a Vengeance Power költsége legalább [A][A]; a Vengeance counterelve, semmit nem csinál (426.1.a).\n3. Egy 0 Power költségű spell, például a Gust ellen a Hush nem használható.\n4. Az ellenfél kifizetett költsége nem jár vissza (426.1.c).' },
  'Crumbling Sands': { f: 1, r: '340.1, 426.1.a', why: NOTRUN,
    q: 'Az ellenfél ebben a körben már kijátszott egy Gustot, most a Vengeance lapot játssza ki. Counterelheted a Crumbling Sands lappal?',
    a: '1. Igen: a feltétel az, hogy az ellenfél ebben a körben már kijátszott egy másik spellt, és a Gust ilyen.\n2. A Crumbling Sands előbb resolve-ol (340.1), a Vengeance counterelve (426.1.a).\n3. Ha a Vengeance lett volna az ellenfél első spellje a körben, a feltétel nem teljesülne.' },
  'Jhin, Virtuoso': { f: 1, r: '108.6, 359.3.e.12', why: 'a vele banishelt spellek száma builderen kívüli előzmény',
    q: 'Kijátszol egy [4] költségű spellt, és Jhin triggerén banisheled. Az ellenfél ezután a Vengeance lappal megöli Jhint. Mi lesz a vele banishelt spellekkel?',
    a: '1. A "banished with me" kapcsolat Jhinhez mint objektumhoz kötődik (108.6).\n2. Ha Jhin elhagyja a boardot, az új objektum már nem ismeri a korábban vele banishelt lapokat, ezért egy később kijátszott Jhin nem számolja őket (359.3.e.12).\n3. A banishelt spellek a Banishmentben maradnak.' },
};
const PLAYER_ONLY = /\b(draw|channel|score|ready your legend|Gold gear token|\[Add\]|discard)\b/i;
function bfText(c: Card): Sc | null {
  const line = (c.txt || '').split('\n').map(stripRem).filter(Boolean)[0] || '';
  const trig = /^(When|At the start)\b/i.test(line);
  const units = /\b(unit|units)\b/i.test(line) && !PLAYER_ONLY.test(line);
  /* activated ability ("[A][A]: Draw 1", Black Market) vagy unitra nem ható folyamatos hatás (Aspirant's Climb): a unit kézbe vétele nem érinti, nincs forgatókönyv */
  if (!trig && (!units || /^[^.]*\]:/.test(line))) return null;
  /* "Bird, Cat, Dog, Poro, and Ivern units here have +1 [S]" (Brush): the effect needs a tag the probe unit (Shipyard Skulker) does not have */
  if (!trig && /\b(?!Units\b|Friendly\b|Enemy\b|Other\b|Your\b|All\b|Each\b)[A-Z][\w'-]*,? (?:(?:and|or) )?units?\b/.test(line)) return null;
  const qq = trig ? Art(c.n) + ' triggere (' + q(line.split(',')[0]) + ') a chainen van. Az ellenfél válaszként a Gust lappal visszaküldi a kezedbe az ott álló Shipyard Skulkeredet. Mi változik?'
    : 'A ' + q(line) + ' hatás érvényes ' + art(c.n) + ' battlefielden. Az ellenfél a Gust lappal visszaküldi a kezedbe az ott álló Shipyard Skulkeredet. Mi változik?';
  const a = trig ? (units
    ? ['1. A Gust később került a chainre, ezért előbb resolve-ol (340.1); a unit elhagyja a battlefieldet.', '2. A battlefield a board része marad, a trigger resolve-ol. A "here" a végrehajtáskor nézi, mi áll ott (359.3.f.2): a kézbe került unitra már nem hat.', '3. Ha a trigger épp ezt a unitot választotta, az arra szóló utasítás Ignored (359.3.e.6).']
    : ['1. A Gust előbb resolve-ol (340.1), a unit a kezedbe kerül.', '2. A trigger hatása játékosra szól (húzás, channel, pont, erőforrás), nem az ott álló unitra, ezért ettől még lefut (359.3.f.2).', '3. A Not So Fast sem counterelheti, mert a trigger nem választ ellenséges unitot vagy geart (426.1).'])
    : ['1. A folyamatos hatás mindig arra hat, ami éppen ott van: a kézbe került unitra már nem (359.3.f.2).', '2. Ha a unitot később újra kijátszod oda, a hatás ismét érvényes rá, mint új objektumra (359.3.e.4).'];
  return { id: '', c: c.n, kind: 'szoveg', f: 1, q: qq, a: a.join('\n'), r: trig ? (units ? '340.1, 359.3.f.2, 359.3.e.6' : '340.1, 359.3.f.2, 426.1') : '359.3.f.2, 359.3.e.4', why: trig ? 'a Chain építő battlefield triggert nem tesz a chainre' : 'a Chain építő a battlefield folyamatos hatását és replacementjét nem modellezi' };
}

/* ---------- egy lap forgatókönyvei ---------- */
function forCard(c: Card, lgA: string): { sc: Sc[]; text: Sc[] } {
  const sc: Sc[] = []; const text: Sc[] = [];
  const add = (s: Sc | null) => { if (s && /nyitott kérdés \(flag 2\)/.test(s.a)) s.f = 2; if (s && sc.length < 3 && !sc.some((o) => o.kind === s.kind && o.why === s.why)) sc.push(s); return !!s; };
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
      if (sc.length >= 3 || t.dk || /^when I die\b/i.test(t.why || '') || /\[Level/i.test((t.why || '') + (t.label || ''))) return; // a Level feltételt a kézi trigger-lépés nem ellenőrzi
      /* az eseményben szereplő másik objektumra (it, that) utaló trigger: a kiváltó objektum kézi trigger-lépésnél nem ismert */
      if (!/^when you play (?:or move )?(?:me|this)\b/i.test(t.why || '') && /\b(?:a|an|another|one or more|enemy|friendly)\b[^,]*\b(?:units?|cards?|spells?|gear|abilit(?:y|ies))\b/i.test(t.why || '') && /\b(?:it|its|them|they|that (?:unit|card|spell|gear))\b/i.test(t.eff)) return;
      const eff = t.eff + ' ' + (t.opts || []).join(' ');
      const isPlay = /^when you play (?:or move )?(?:me|this)\b/i.test(t.why || '');
      const modes = t.modal ? (t.opts || []).map((_: any, i: number) => i) : [undefined];
      for (const mode of modes) {
        const vars = tgVariants(mode === undefined ? eff : t.eff + ' ' + t.opts[mode]);
        const mk1 = (mtg: string[]) => {
        /* "You may pay [C][C] as an additional cost to play me" on any line (Akshan): paid, so an "if you paid" play trigger triggers */
        const addc = (c.txt || '').split('\n').some((l: string) => /^you may pay [^.]*as an additional cost/i.test(stripRem(l))) || /^as you play (?:me|this), you may pay/im.test(c.txt || '');
        const step: any = isPlay && !isLegend ? { k: 'card', n: c.n, pl: 'A', from: 'hand', loc: xloc, tg: mtg, ext: {}, ...(mode !== undefined ? { mode } : {}), ...(addc ? { addc: true } : {}) }
          : { k: 'tg', src: srcId, ti, pl: 'A', tg: mtg, ...(mode !== undefined ? { mode } : {}) };
        const bd = isPlay && !isLegend ? [] : xBd;
        const lab = isPlay && !isLegend ? 'Kijátszod ' + art(c.n) + ' lapot, a play triggere (' + q(t.why) + ') a chainre kerül' + (mode !== undefined ? ', a választott mód: ' + q(t.opts[mode]) : '') + '.'
          : Art(c.n) + ' triggere (' + q(t.why) + ') a chainre kerül' + (mode !== undefined ? ', a választott mód: ' + q(t.opts[mode]) : '') + '.';
        return { step, bd, lab }; };
        const sid = 't' + ti + 'm' + mode;
        if (isUnit && (REF.test(eff) || !sc.some((s) => s.kind === 'forras'))) add(firstOk(vars, (tg) => { const m = mk1(tg); return sourceGone(c, lgA, m.step, m.bd, isPlay ? 's0' : xid, m.lab, sid, eff); }));
        if (vars.length && vars[0].length) add(firstOk(vars, (tg) => { const m = mk1(tg); return targetGone(c, lgA, m.step, m.bd, m.lab.replace(/\.$/, ''), sid); }));
        else if ((isLegend || c.t === 'Battlefield') && !sc.length) { const m = mk1([]); add(stays(c, lgA, m.step, m.lab, sid)); }
      }
    });
    if (isUnit && trs.some((t) => t.dk || /^when I die\b/i.test(t.why || ''))) { const t = trs.find((t) => t.dk || /^when I die\b/i.test(t.why || '')); add(dies(c, lgA, t.dk ? 'a Deathknell' : 'a ' + q(t.why))); }
    if (isUnit && !sc.length && /\[Deflect/.test(c.txt || '')) add(deflect(c, lgA));
    (abilitiesOf(c) as any[]).forEach((a, ai) => {
      if (sc.length >= 3) return;
      if (a.add) { add(addAb(c, lgA, ai, srcId, xBd)); return; }
      const vars = tgVariants(a.eff);
      const st = (tg: string[]) => ({ k: 'ab', src: srcId, ai, n: c.n, pl: 'A', tg });
      const lab = 'Aktiválod ' + art(c.n) + ' abilityjét (' + q(a.label || a.cost) + ').';
      if (isUnit) add(firstOk(vars, (tg) => sourceGone(c, lgA, st(tg), xBd, xid, lab, 'a' + ai)));
      if (vars.length && vars[0].length) add(firstOk(vars, (tg) => targetGone(c, lgA, st(tg), xBd, lab.replace(/\.$/, ''), 'a' + ai)));
      else if ((isLegend || c.t === 'Battlefield') && !sc.length) add(stays(c, lgA, st([]), lab, 'a' + ai));
    });
    if (!sc.length && (isUnit || c.t === 'Gear')) add(killed(c, lgA));
  }
  if (!sc.length && !COVERED.has(c.n)) {
    const t = TEXT[c.n];
    if (t) text.push({ id: '', c: c.n, kind: 'szoveg', ...t });
    else if (c.t === 'Battlefield') { const b = bfText(c); if (b) text.push(b); }
    else MISSING.push(c.n);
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
  /* a 3. köteg részenként kerül a mainre: DOMS a már bevont domainek (első domain szerint; "-" a domain nélküli lapok) */
  const doms = (process.env.DOMS || 'Fury,Calm,Mind,Body,Chaos,Order,-').split(',');
  const sel = withCases.filter((c: Card) => (B === '1' ? b1.has(c.n) : B === '2' ? b2.has(c.n) : !b1.has(c.n) && !b2.has(c.n) && doms.includes((c.d && c.d[0]) || '-')));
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
  writeFileSync('src/domain/chain/scenarios/sc_' + B + '.json', JSON.stringify(out.map(({ x, kind, why, ...s }) => ({ ...s, q: s.q.replace(DASH, ': '), a: s.a.replace(DASH, ': '), ...(s.cs ? {} : { why: why || NOTRUN }) })), null, 0));
  writeFileSync('unit/gen/expect_' + B + '.json', JSON.stringify(Object.fromEntries(out.filter((s) => s.x).map((s) => [s.id, { k: s.kind, ...s.x }]))));
  writeFileSync(genOut('scgen_' + B + '.stat.json'), JSON.stringify({ ...stat, missing: MISSING }));
  writeFileSync(genOut('scgen_' + B + '.dbg.json'), JSON.stringify(DBG, null, 1));
});
