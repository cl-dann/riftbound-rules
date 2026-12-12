/* "Mi történik, ha..." táblázat generátora (nem része a tesztkörnek).
   Futtatás: BATCH=1 npx vitest run --config unit/gen/vitest.config.ts unit/gen/mtgen.gen.ts (BATCH=1..4), utána PACK=1 ugyanígy:
   a kötegek nyers kimenetéből (unit/gen/mtraw_<köteg>.json, nem verziókezelt) a lusta chunkok (src/domain/chain/mitortenik/mt_<n>.json).
   Minden lap minden abilityjéhez (trigger, activated ability, spell, folyamatos hatás és kulcsszó) a teljes táblázat, rögzített
   sorrendben (MT_EFF a domain/chain/mtTable.ts-ben): az effekt a forrásra és minden célpontra, amelyre hathat, három időpontban
   (a chainre kerülés előtt, a chainen, a resolve után) valós lapokkal. Minden cellában eredmény: hat (h), nem hat (n), nem fordulhat
   elő (x, a kártyakészletre igaz állítás, a teszt ellenőrzi), nem számolt (u, okkal; ilyenkor soha nem "nem hat").
   Elvárt állapotok: unit/gen/mtexpect_<köteg>.json (a számolt cellák helyzetének utasítás-állapota). */
import { it } from 'vitest';
import { genOut } from './out';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { CARDS } from '../../src/domain/data/store';
import { analyze } from '../../src/render/html/chainReport';
import { triggersOf, abilitiesOf, phrasesTxt } from '../../src/domain/chain/parser';
import { stripRem } from '../../src/domain/chain/text';
import { HARD_TIER } from '../../src/domain/chain/hardExamples';
import { genCs, GEN_LG_A } from '../../src/domain/chain/genScenarios';
import { mtSpec, mtChunkOf, MT_CHUNKS, MT_EFF, MT_PROBE } from '../../src/domain/chain/mtTable';
import type { MtKind, MtBase } from '../../src/domain/chain/mtTable';
import { D4_PLAY, D4_WHY, FLAG2, flag2Text } from './flag2';
import { TRIG_COST, trigCostNote, TRIG_COST_REFS } from './trigcost';
import { srcModes, srcModesCell } from './modes';

type Card = any; type Step = any; type R = any;
const XID = 'b8';
const DASH = new RegExp('\\s*[' + String.fromCharCode(0x2013, 0x2014) + ']\\s*', 'g');
const clean = (s: string) => s.replace(/\s+/g, ' ').replace(DASH, ': ').trim();
/** Shortening at a sentence or word boundary, never inside a rule number or an open parenthesis (Lapátnézés: no cut template text).
    A shortened text always ends in "...", also after a full sentence, so it cannot be read as complete; "1. battlefield" is no sentence end. */
const cut = (s0: string, n: number) => {
  const s = clean(s0); if (s.length <= n) return s;
  let t = s.slice(0, n); const se = Math.max(-1, ...[...t.matchAll(/\.(?= (?!battlefield\b))/g)].map((m) => m.index as number));
  t = se > n * 0.6 ? t.slice(0, se + 1) : t.replace(/\s+\S*$/, '');
  const op = t.lastIndexOf('('); if (op > t.lastIndexOf(')')) t = t.slice(0, op);
  const qs = (t.match(/"/g) || []).length; if (qs % 2) t = t.slice(0, t.lastIndexOf('"'));
  const u = t.replace(/[\s,;:(]+$/, ''); return u + (/[.]$/.test(u) ? ' ...' : '...');
};
let BF = ''; let CUR = ''; let CARD: Card = null;
const run = (sp: any): R => { try { return analyze(JSON.parse(JSON.stringify(genCs(sp)))) as any; } catch { return null; } };
const ILL = /Nem szabályos|nem szabályos/;
const illRows = (r: R) => (r ? r.rows.filter((x: any) => ILL.test(x[1])) : []);
const illegal = (r: R) => !r || r.empty || illRows(r).length > 0;
const unsure = (r: R) => r.rows.some((x: any) => /nincs megadva|nem követi|nem követett|feltételez/.test(x[1]));
const RES = { k: 'res' };
/** the analyzer found no valid Move destination (execute.ts, 355.4.a) */
const noDest = (r: R) => !!r && r.rows.some((x: any) => /nincs érvényes célhely a mozgatáshoz/.test(String(x[1])));
type DestExt = { c2?: 'A' | 'B'; add?: { n: string; pl: 'A' | 'B'; loc: string }; pb: string; lab: string };
/** a probe board with a valid destination for the restriction in the text; lab names the added card in the cell details */
function destExt(eff: string): DestExt | null {
  if (/\bbattlefields? you control\b/i.test(eff)) return { c2: 'A', pb: 'a 2. battlefieldet te kontrollálod (unit nélkül)', lab: '' };
  if (/\boccupied enemy battlefield/i.test(eff)) return { c2: 'B', add: { n: 'Recruit', pl: 'B', loc: 'bf1' }, pb: 'a 2. battlefieldet az ellenfél kontrollálja, és ott áll egy további Recruitja', lab: 'az ellenfél Recruitja a 2. battlefielden' };
  if (/\bwhere you have units\b/i.test(eff)) return { add: { n: 'Recruit', pl: 'A', loc: 'bf1' }, pb: 'a 2. battlefielden áll egy további saját Recruit', lab: 'a saját Recruit a 2. battlefielden' };
  return null;
}
let XLAB: Record<string, string> = {};

const CANDS: Record<string, string[]> = { uf: ['b0', 'b6'], ue: ['b1', 'b7'], ub: ['b4'], gf: ['b2'], ge: ['b3'], bf: ['F0'], sp: ['s0'] };
/** per target of the last tgOf call: the number of such targets is open ("up to N", "any number of", 355.13) */
let TGOPT: boolean[] = [];
function tgOf(eff: string): string[] | null {
  const ps = phrasesTxt(eff.replace(/\buntil\b[^.]*/gi, '')) as any[]; const out: string[] = []; TGOPT = []; const used: Record<string, number> = {}; let split = false;
  for (const p of ps) {
    if (p.split) { if (split) continue; split = true; }
    /* "an Equipment with the same controller" (Relentless Pursuit, Angle Shot): the gear of the controller of the unit chosen with it */
    const sc = p.sameCtrl && p.type === 'gear' ? (out.some((v) => CANDS.uf.includes(v) || CANDS.ub.includes(v)) ? 'gf' : 'ge') : null;
    const k = sc ? sc : p.type === 'unit' || p.type === 'perm' ? (p.rel === 'friendly' ? (p.base ? 'ub' : 'uf') : 'ue') : p.type === 'gear' ? (p.rel === 'friendly' ? 'gf' : 'ge') : p.type === 'battlefield' ? 'bf' : p.type === 'spell' || p.type === 'ability' ? 'sp' : null;
    if (!k) return null;
    /* "with N [S] or less" (N < 3): a Recruit (1 Might) a célpont */
    const low = p.maxM != null ? +p.maxM < 3 : /\b[0-2] \[S\] or less\b/i.test(eff);
    const L = low && (k === 'ue' || k === 'uf') ? [k === 'ue' ? 'b7' : 'b6'] : CANDS[k];
    const i = used[k] || 0; used[k] = i + 1;
    /* "any number of" (355.13): the same object cannot be chosen twice, so the probe takes only the distinct candidates (Corrupted Dragon) */
    if (p.any && i >= L.length) continue;
    out.push(L[Math.min(i, L.length - 1)]); TGOPT.push(!!p.opt);
  }
  return out;
}

/* ---------- cellák ---------- */
type Cell = { k: MtKind; r: string; w: string; f: string; l?: string; e?: Step[]; d?: string; s?: any; v?: string };
const X = (w: string, f: string): Cell => ({ k: 'x', r: 'nem fordulhat elő', w, f });
const U = (w: string): Cell => ({ k: 'u', r: 'nem számolt', w, f: '' });
const N = (w: string, f: string, o: Partial<Cell> = {}): Cell => ({ k: 'n', r: 'nem hat', w, f, ...o });
const H = (r: string, w: string, f: string, o: Partial<Cell> = {}): Cell => ({ k: 'h', r, w, f, ...o });
const ST: Record<string, string> = { executed: 'végrehajtódik', ignored: 'Ignored', negated: 'Negated', partial: 'csak a még legális célpontra hajtódik végre', skipped: 'kimarad, a feltétele nem teljesül' };
const long = (it: any) => it.instr.filter((x: any) => !/\bcosts?\b[^.]*\b(?:less|more|reduced|increased)\b/i.test(x.t))
  .map((x: any) => qi(x) + ': ' + (ST[x.st] || 'nem hajtódik végre') + (x.ref ? ' (' + x.ref + ')' : '')
    /* an executed instruction an open rule question (flag 2) is about: the result holds only under the first reading */
    + (x.st === 'executed' && FLAG2[CUR]?.exec && FLAG2[CUR].re.test(x.t) ? ' (az 1. értelmezés szerint; ' + flag2Text(FLAG2[CUR]) + ')' : '')
    /* a card played while the effect resolves (D4): the play happens, best reading with its derivation */
    + (x.st === 'executed' && D4_PLAY[CUR]?.test(x.t) ? ' (' + D4_WHY + ')' : '')
    /* an instruction left out under an open question the analyzer does not execute (Call to Battle): the state is the first reading */
    + (x.st === 'ignored' && FLAG2[CUR] && !FLAG2[CUR].exec && FLAG2[CUR].re.test(x.t) ? ' (az 1. értelmezés szerint; nyitott kérdés, flag 2)' : '')).join('; ');
const sig = (it: any) => it ? (it.res === 'countered' ? 'C' : it.instr.map((x: any) => x.st).join(',')) : '-';
/** az elem resolve sora a riportból (a példányszám nélkül), az eredmény összevetéséhez; the play trigger item "X (play trigger)" resolves as "X play triggere" in the report */
const resText = (r: R, it: any, keepNo = false) => { const rs = r.rows.map((x: any) => String(x[1]).replace(/<[^>]+>/g, '')).filter((x: string) => x.replace(/ #\d+/g, '').startsWith(it.name.replace(/ #\d+/g, '').replace(/ \(play trigger\)$/, ' play triggere') + ' resolve-ol')).map((x: string) => (keepNo ? x : x.replace(/ #\d+/g, '')));
  /* magyarázó mondat (a forrás már nincs a boardon, de lefut) és az utasítás-állapotok (a sig-ben) nem eredmény */
  return rs.join(' | ').replace(/\s*Utasítások:.*$/g, '').replace(/A forrás már nincs a boardon, de a trigger független objektum, ezért lefut \([^)]*\)\.\s*/g, '').replace(/A forrásra vonatkozó információ \("me", "here", "my"\) a végrehajtáskor nem elérhető, az erre épülő utasítás Ignored \([^)]*\)\.\s*/g, '').replace(/[^.|]*(?:forrása már nincs a boardon|ettől még)[^(|]*\([\d.a-z, ]*\)\.?/g, '').replace(/[^.|]*(?:forrása már nincs a boardon|ettől még)[^.|]*\./g, '')
    /* a célpont saját Mightja (amit az effekt módosított) nem a lap eredménye: a Might változás különbségként, a damage összesen */
    .replace(/\(Might -?\d+, (összesen \d+ damage)\)/g, '($1)').replace(/Mightja (-?\d+) → (-?\d+)/g, (_m, a, b) => 'Mightja ' + (+b - +a >= 0 ? '+' : '') + (+b - +a))
    .replace(/\s+/g, ' ').trim(); };
/** egy utasítás rövid idézete a cella összegzéséhez */
/* a trigger's cost is no instruction of the effect (383.3.b): the quote leaves it out */
const qi = (x: any) => { const t = clean(String(x.t)).replace(/\.$/, '').replace(CURKIND === 'trig' ? TRIG_COST : /$^/, ''); return '"' + (t.length > 95 ? t.slice(0, 92).replace(/\s+\S*$/, '') + '..."' : t + '"'); };
const ST_W: Record<string, string> = { executed: 'végrehajtódik', ignored: 'Ignored, elmarad', negated: 'Negated, elmarad', partial: 'csak a még legális célpontra hajtódik végre', skipped: 'kimarad, a feltétele nem teljesül' };
function summ(it0: any, bIt0: any = null): Cell {
  const c = summ1(it0, bIt0);
  const tc = CURKIND === 'trig' ? it0.instr.find((x: any) => TRIG_COST.test(clean(String(x.t))) && x.st !== 'executed') : null;
  if (!tc) return c;
  const m = TRIG_COST.exec(clean(String(tc.t)))!;
  return { ...c, w: c.w + '; ' + trigCostNote(m[1]), f: [...new Set([...(c.f ? c.f.split(/,\s*/) : []), ...TRIG_COST_REFS])].join(', ') };
}
function summ1(it0: any, bIt0: any = null): Cell {
  /* a cost modifier of the card itself ("I cost [2] less to play from ...", Drag Under) is no resolution instruction (366.2.a) */
  const noCost = (x: any) => !/\bcosts?\b[^.]*\b(?:less|more|reduced|increased)\b/i.test(x.t);
  const it = it0.instr.some(noCost) ? { ...it0, instr: it0.instr.filter(noCost) } : it0;
  const bIt = bIt0 && bIt0.instr.some(noCost) ? { ...bIt0, instr: bIt0.instr.filter(noCost) } : bIt0;
  if (it.res === 'countered') return H('counterelve', 'semmit nem csinál, a költség nem jár vissza', '426.1.a, 426.1.c');
  const st = it.instr.map((x: any) => x.st); const refs = [...new Set(it.instr.map((x: any) => x.ref).filter(Boolean).join(', ').split(/,\s*/).filter(Boolean))].join(', ');
  const not0 = it.instr.filter((x: any) => x.st !== 'executed');
  /* csak ami az alapesethez képest más (Battle Preparations: a "showed off" feltétel az alapesetben is kimarad) */
  const dn = bIt ? not0.filter((x: any) => { const i = it.instr.indexOf(x); return !bIt.instr[i] || bIt.instr[i].st !== x.st; }) : not0;
  const not = dn.length ? dn : not0;
  if (st.every((s: string) => s === 'ignored')) return H('Ignored', 'egyik utasítás sem hajtódik végre, mert a célpont vagy a forrás már nem legális; a lap semmit nem csinál', refs || '359.3.e.6');
  if (st.some((s: string) => s === 'ignored')) {
    /* "Choose a friendly unit and an enemy unit" with one target gone: the instruction executes on the legal target only (359.3.e.8), it is not skipped */
    const ign = not.filter((x: any) => x.st !== 'partial'); const part = it.instr.filter((x: any) => x.st === 'partial');
    /* a target choosing sentence ("choose an enemy unit at a battlefield") does nothing by itself */
    const eff = (x: any) => !/^(?:then,? )?choose\b/i.test(clean(x.t));
    const exE = it.instr.some((x: any) => x.st === 'executed' && eff(x));
    const exec = exE || part.some(eff);
    const w = 'elmarad: ' + ign.map((x: any) => qi(x) + (x.st === 'ignored' ? '' : ' (' + (ST_W[x.st] || x.st) + ')')).join(', ')
      + (part.length ? '; csak a még legális célpontra hajtódik végre (359.3.e.8): ' + part.map(qi).join(', ') : '')
      + (exE ? '; a többi utasítás végrehajtódik' : '');
    return H(exec ? 'részben Ignored' : 'nem fut le', w, refs || '359.3.e.6');
  }
  if (st.every((s: string) => s === 'executed')) {
    const was = bIt ? bIt.instr.filter((x: any) => x.st !== 'executed') : [];
    return H('teljesen lefut', was.length ? 'most minden utasítás végrehajtódik, az alapesetben elmaradt: ' + was.map(qi).join(', ') : 'most minden utasítás végrehajtódik, az alapesetben nem', refs || '359.3.e.6');
  }
  if (!st.includes('executed') && !st.includes('partial')) return H('nem fut le', 'egyik utasítás sem hajtódik végre: ' + not.map((x: any) => qi(x) + ' (' + (ST_W[x.st] || x.st) + ')').join(', '), refs || '359.3.e.6');
  /* ami most lefut, de az alapesetben nem (Blood Money kontrollváltás után: a "friendly" ág az "enemy" helyett) */
  const nw = bIt ? it.instr.filter((x: any, i: number) => x.st === 'executed' && bIt.instr[i] && bIt.instr[i].st !== 'executed') : [];
  return H('részben lefut', 'nem fut le teljesen: ' + not.map((x: any) => qi(x) + ' (' + (ST_W[x.st] || x.st) + ')').join(', ') + (nw.length ? '; helyette végrehajtódik: ' + nw.map(qi).join(', ') : ''), refs || '359.3.e.6');
}

/* ---------- a kártyakészletre igaz "nem fordulhat elő" okok (a teszt a kártyakészleten ellenőrzi) ---------- */
const XR = {
  spell: X('a spell nem permanent: előtte a kézben, a chainen, utána a trashben van; ez a hatás boardon lévő lapot választ', '355.9.a.1, 355.9.a.2'),
  hand: X('a lap a kijátszás előtt a kezedben van; ez a hatás boardon lévő lapot választ', '355.9.a.1'),
  legend: X('a legend nem unit és nem gear, a Legend Zone-ban marad; ez a hatás nem választhatja', '355.9.a.1, 355.9.a.4'),
  bf: X('a battlefield nem unit és nem gear; ez a hatás nem választhatja', '355.9.a.1'),
  dead: X('a trigger még a trashbe kerülés előtt a chainre kerül, de mire reagálni lehet, a forrás már a trashben van', '808.1.d.2, 808.1.d.3'),
  gone: X('a lap hatására már nincs a boardon, így nem választható', '355.9.a.1'),
  ctrOff: X('counter csak a chainen lévő spellre vagy abilityre hat', '426.3, 355.9.a.2'),
  ctrStat: X('a passive ability nem kerül a chainre, így nem counterelhető', '364, 426.3'),
  ctrAb: X('abilityt csak a Not So Fast és a Repulse counterel, és csak ha az ellenfél unitját vagy gearjét választja; ez nem ilyet választ', '426.3, 355.9.a.2'),
  noHidden: X('a lapnak nincs [Hidden] keywordje, nem rejthető el', '811.1, 422.1'),
  boardHide: X('a már kijátszott lap nem kerül vissza facedown; hide csak a kézből vagy a Champion Zone-ból', '811.1.b, 422.1'),
  lgHide: X('legend és battlefield nem rejthető el, a [Hidden] spellen, uniton és gearen van', '811.1.a, 422.1'),
  unitOnly: (what: string, f: string) => X(what + ' csak unitot választ, geart nem', f),
  fast: (what: string) => X(what + ' Reaction sebességű lap nincs a kártyakészletben, a chainen nem jöhet', '309.1.a, 813.1.c.1'),
  gearRecall: X('geart választó recall hatás nincs a kártyakészletben; a gear recallja csak a cleanupban történik', '323.6'),
  gearRecallDeploy: X('geart választó recall hatás nincs a kártyakészletben; a [Deploy] gear a cleanupban sem recallolódik', '830.1.b.3'),
  /* the opponent's Akshan, Mischievous moves "an enemy gear", that is your gear, to their base on their turn and takes it: the row can
     happen; on the chain it cannot (Akshan is a unit, the Command: Attack moves a [Deploy] gear only) */
  gearMove: U('saját geart az ellenfél a saját körében az Akshan, Mischievous play triggerével a base-ébe mozgathatja és átveheti; a Command: Attack csak [Deploy] geart mozgat; ezt a próbát az elemző nem futtatja'),
  oppExh: X('ellenfél unitját exhaustoló hatás nincs a kártyakészletben; az exhaust költség, csak saját unitra', '415.3.a'),
  gearExh: X('geart exhaustoló hatás nincs a kártyakészletben; a gear csak a saját [T] költségével exhaustolódik', '415.3.a, 415.5'),
  /* the opponent can take a unit at a battlefield with a card (Possession, Conscription, Hostile Takeover): on their own turn, in a
     showdown ([Action], 806.1.c.1) or with [Reaction] speed (a facedown Hostile Takeover, 811.6; Kai'Sa, Rebel gives their spells
     [Reaction] in a showdown), and a gear on their own turn (Akshan, Mischievous): the row can happen, the analyzer does not run it.
     The lists are examples, not every way */
  ownCtl: U("saját unitod irányítását az ellenfél lappal átveheti, például a saját körében (Possession, Conscription, Hostile Takeover), showdownban (Possession, [Action]) vagy [Reaction] sebességgel (facedown Hostile Takeover; Kai'Sa, Rebel mellett showdownban a spelljei); ezt a próbát az elemző nem futtatja"),
  ownCtlChain: U("saját unitod irányítását a chainen az ellenfél csak [Reaction] sebességű lappal venné át, például facedown Hostile Takeoverrel (csak az általa kontrollált battlefielden álló unitra, 811.1.b, 811.1.d.2) vagy showdownban Kai'Sa, Rebel mellett egy irányításváltó spellel; ezt a próbát az elemző nem futtatja"),
  ownCtlBase: U('a kártyakészlet irányításváltó lapjai (Possession, Conscription, Hostile Takeover) battlefielden álló unitot választanak, a base-ben álló saját unitodat nem; ha a unit közben battlefieldre kerül, átvehető; ezt az esetet az elemző nem bontja'),
  gearCtl: U('saját gear irányítását az ellenfél a saját körében átveheti (Akshan, Mischievous: "You control it until I leave the board"); ezt a próbát az elemző nem futtatja'),
  costGone: X('a forrás a költség miatt már a trashben van, így nem választható', '429.1.a.1, 355.9.a.1'),
  costGoneTok: X('a forrás a költség miatt meghalt, és tokenként megszűnt, így nem választható', '429.1.a.1, 186.1, 355.9.a.1'),
  lgCtl: X('legend irányítását átvevő hatás nincs a kártyakészletben', '355.9.a.4'),
  spellCtl: X('spell irányítása csak a chainen vehető át (Mystic Reversal, Rebuttal)', '355.9.a.2'),
  gearMight: X('a gearnek nincs Mightja, a Might a unit jellemzője', '143.2'),
  copyUnit: X('a copy hatás unitot választ (Mirror Image, Shady Spectacles, LeBlanc), geart, legendet, battlefieldet nem', '446.1'),
  buffUnit: X('a buff csak unitra kerülhet', '427.1'),
  stunUnit: X('a stun csak unitra hat', '424.1'),
  exrNo: X('battlefieldet vagy spellt exhaustoló, readyző hatás nincs; a spell nem objektum a boardon', '415.1, 416.1'),
};
/* the [Deploy] gear can be moved (830.1.b.2, Command: Attack); "here" is then the new battlefield */
const DEPLOY_MOVE = U('a [Deploy] gear mozgatható (Command: Attack, 830.1.b.2), utána a "here" az új battlefield; ezt a mozgatást az elemző nem futtatja');
const PRV_NO = N('a hatás nem oszt damage-et, a prevent csak damage-re vonatkozik', '438.1.a');
/** every "deal" of the text has a unit as its subject ("They deal", "We deal", "I deal"): the unit deals the damage, not the spell
    or ability (418.6.b.3), so "Prevent all spell and ability damage" (Unyielding Spirit) does not apply */
const unitDealt = (eff: string) => { const all = (eff.match(/\bdeals?\b/gi) || []).length;
  const u = (eff.match(/\b(?:I|we|they|it|he|she|(?:that|the|this|each|chosen|friendly|enemy|other) (?:\w+ )?units?)\s+deals?\b/gi) || []).length; return all > 0 && u === all; };
const PRV_UNIT = N('a damage-et a megnevezett unit osztja, nem a spell vagy az ability, így a spell és ability damage-et megelőző hatás (Unyielding Spirit) nem előzi meg', '418.6.b.3');
const PRV_AFTER = N('a damage már ki van osztva; a prevent csak a következő damage-re vonatkozik', '438.1.b.2');
const HID_BOARD = N('a [Hidden] csak a kijátszás módja; a boardon lévő lap abilityje ugyanúgy működik', '811.2');

/* ---------- objektumok ---------- */
type Obj = { id: string; kind: 'unit' | 'gear' | 'legend' | 'bf' | 'spell'; ctrl: 'A' | 'B'; base: boolean; o: string; src: boolean; ug?: boolean };
const CTRL: Record<string, 'A' | 'B'> = { b0: 'A', b1: 'B', b2: 'A', b3: 'B', b4: 'A', b5: 'B', b6: 'A', b7: 'B', b8: 'A' };
const TGO: Record<string, Omit<Obj, 'o' | 'src'>> = { b0: { id: 'b0', kind: 'unit', ctrl: 'A', base: false }, b1: { id: 'b1', kind: 'unit', ctrl: 'B', base: false },
  b2: { id: 'b2', kind: 'gear', ctrl: 'A', base: true }, b3: { id: 'b3', kind: 'gear', ctrl: 'B', base: true }, b4: { id: 'b4', kind: 'unit', ctrl: 'A', base: true },
  b5: { id: 'b5', kind: 'unit', ctrl: 'B', base: false }, b6: { id: 'b6', kind: 'unit', ctrl: 'A', base: false }, b7: { id: 'b7', kind: 'unit', ctrl: 'B', base: false } };
const card = (n: string, pl: 'A' | 'B', tg: string[], o: any = {}) => ({ k: 'card', n, pl, from: 'hand', tg, ext: {}, ...o });
/** egy másik friendly unit a Deathgrip második célpontjához */
/* a lap hatása után már nem a boardon lévő lap nem lehet a második célpont (Beast Below: a Shipyard Skulker #1 kézbe ment) */
let GONE = new Set<string>();
const mate = (o: Obj) => { const c = (o.ctrl === 'A' ? ['b0', 'b6', 'b4'] : ['b5', 'b7', 'b1']).filter((x) => x !== o.id); return c.find((x) => !GONE.has(x)) || c[0]; };
const opp = (p: 'A' | 'B') => (p === 'A' ? 'B' : 'A');
const art = (n: string) => (/^[AEIOUÁÉÍÓÖŐÚÜŰ]/i.test(n) ? 'az ' : 'a ');
const whoWhat = (e: Step) => (e.pl === 'A' ? 'Te ' : 'Az ellenfél ') + art(e.n) + e.n + ' lappal' + (e.from === 'facedown' ? ' (facedownból)' : '');
/** Effekt terv: a lépések (valós lapok), a facedown lap, vagy egy kész cella (nem fordulhat elő, nem számolt, nem hat). */
type Plan = { e: Step[]; d?: string; who?: string; note?: string; alt?: Plan };
type Ctx = { kind: 'trig' | 'play' | 'ab' | 'spell' | 'legend'; S: Step; tg: string[]; opt?: boolean[]; eff: string; item: string; death: boolean; exAt: (o: Obj, t: number) => boolean; buAt: (o: Obj, t: number) => boolean; mightOf: (o: Obj) => number | null; hidden: boolean; deploy: boolean };

/* Kai'Sa, Rebel: "While I'm in a showdown, your spells have [Reaction]" (813.1.b, 309.1.a). An item that can be on the chain during a
   showdown (attack, defend, combat or showdown trigger, an [Action] or [Reaction] spell, ability or unit) can get an answer from a spell
   that has no [Reaction] of its own; the probe does not run it. sp = false: no spell of the card pool can do it on any gear */
const SD_SPELL: Record<string, string> = { 'geart kézbe visszavevő': 'Factory Recall', 'geart megölő': "An Offer You Can't Refuse", 'geart végleg banishelő': 'Burn Away',
  'végleg banishelő': 'Burn Away', 'saját geart mozgató': 'Command: Attack, csak [Deploy] gearre', 'copy hatású': 'Mirror Image', 'geart readyző': 'Acceleration Gate' };
/* A trigger without a combat keyword is on the chain in a showdown too when its event can happen there (an [Action] or [Reaction]
   spell kills, moves, stuns; R7, 2026-12-11): not a phase or turn step, hold, score or conquer (after the showdown) */
const NOT_SD = /\b(?:holds?|scores?|conquers?|Beginning Phase|Ending Phase|end of (?:your |the |each |a )?turn|start of)\b/i;
/* "win a combat": the showdown closed before the combat damage (466, 467.2, 348.1), Kai'Sa, Rebel gives no [Reaction] (R6, best reading) */
const WIN_C = /\bwins? (?:a|the) combat\b/i;
const sdChain = (c: Ctx) => {
  const why = c.kind === 'trig' || (c.kind === 'legend' && !CURCOST) ? CURWHY : '';
  if (why) return /\b(?:attacks?|defends?|showdowns?|combat)\b/i.test(why) || !NOT_SD.test(why);
  if (c.kind === 'ab' || c.kind === 'legend') return /\[(?:Action|Reaction)\]/.test(CURCOST);
  if (c.kind === 'spell') return /\[(?:Action|Reaction|Hidden)\]/.test(CARD.txt || '');
  return c.kind === 'play' && /\[(?:Action|Reaction|Ambush|Hidden)\]/.test(CARD.txt || '');
};
const KEEP_U = /^showdownban Kai'Sa, Rebel mellett|^saját geart az ellenfél a saját körében/;
const fastAt = (c: Ctx, what: string, sp = true, o?: Obj): Cell => {
  if (!(SD_SPELL[what] && sp && sdChain(c))) return what === 'saját geart mozgató' && !sp ? X('saját, nem [Deploy] geart a chainen mozgató lap nincs: az Akshan, Mischievous unit, a Command: Attack csak [Deploy] geart mozgat', '309.1.a, 421.1') : XR.fast(what);
  /* Burn Away chooses a unit with 3 Might or less: a bigger unit only after a Might reduction */
  const m = o ? c.mightOf(o) ?? (o.src && CARD && CARD.m != null ? +CARD.m : null) : null;
  /* a Might-conditional trigger of the source (Renekton, Brute: "When my Might becomes 10 or more"): on the chain the Might is at least the
     threshold, not the printed value */
  const mt = c.kind === 'trig' && o && o.src ? /\bmy Might becomes (\d+) or more\b/i.exec(CURWHY) : null;
  const how = what === 'végleg banishelő' && (mt ? +mt[1] > 3 : m != null && m > 3) ? what + ' spell (Burn Away) csak 3 vagy kisebb Mightú unitot választ; ennek a unitnak a Mightja ' + (mt ? 'a trigger feltétele szerint legalább ' + mt[1] : m) + ', így csak előzetes Might-csökkentés után jöhet a chainen'
    : what + ' spell (' + SD_SPELL[what] + ') a chainen is jöhet';
  if (c.kind === 'trig' && WIN_C.test(CURWHY)) { const x = XR.fast(what);
    return { ...x, w: x.w + "; Kai'Sa, Rebel itt nem ad [Reaction]-t: a showdown a combat damage előtt lezárult (levezetés)", f: x.f + ', 466, 467.2, 348.1' }; }
  return U("showdownban Kai'Sa, Rebel mellett a spellek [Reaction]-t kapnak (813.1.b, 309.1.a), így " + how + '; ezt a próbát az elemző nem futtatja');
};
/** Az effekt (ei, a MT_EFF sorrendjében) terve az o objektumra a t időpontban. A választás a Core Rules időzítését követi:
    t = 0 és 2: nincs chain (Neutral Open), csak a soron lévő játékos (te, A) játszhat ki lapot (310.1.a); t = 1: Reaction lappal
    bárki válaszolhat (309.1.a), a facedown lap [Reaction]-ként jön (811), de csak az ottani unitot választhatja (811.1.d.2). */
function plan(ei: number, o: Obj, t: number, c: Ctx): Plan | Cell {
  const own = o.ctrl === 'A'; const v = o.id;
  const isU = o.kind === 'unit' || o.ug; const isG = o.kind === 'gear' && !o.ug;
  const notPerm = o.kind === 'spell' ? XR.spell : o.kind === 'legend' ? XR.legend : o.kind === 'bf' ? XR.bf : null;
  if (ei === 10) { // counter: a chain elemre
    if (t !== 1) return XR.ctrOff;
    /* "This can't be countered" (Decree of Rage): a counter may choose it, but the prohibition beats it (054.1) */
    if (c.kind === 'spell' && /\bthis can't be countered\b/i.test(CARD.txt || '')) return N('a lap nem counterelhető: a counter választhatja, de a tiltás erősebb az engedélynél, így nem hat rá, a spell lefut', '054.1');
    if (c.kind === 'spell') { const k = c.tg.some((x) => CTRL[x] === 'B') ? 'Not So Fast' : 'Wind Wall'; return { e: [card(k, 'B', [c.item])] }; }
    if (c.kind === 'play') return c.tg.some((x) => CTRL[x] === 'B') ? U('a Not So Fast counterelhetné (a trigger az ellenfél unitját vagy gearjét választja), de az elemző a play triggert nem tudja a célpontjául adni') : XR.ctrAb;
    return c.tg.some((x) => CTRL[x] === 'B') ? { e: [card('Not So Fast', 'B', [c.item])] } : XR.ctrAb;
  }
  if (ei === 11) { // prevent: a lap damage-ére
    if (!/\b(?:deal|deals)\b/i.test(c.eff)) return PRV_NO; // a "dealt damage" feltétel (Affectionate Poro) nem damage kiosztás
    /* "The next spell you play this turn deals 1 Bonus Damage" (Ravenborn Tome): the resolve deals no damage, it creates a delayed
       ability (391.4, 393); a prevent played after it applies to that spell's next damage, the Bonus Damage included */
    if (t === 2 && /\bnext spell\b[^.]*\bBonus Damage\b/i.test(c.eff)) return H('megelőzve', 'az ability resolve-ja nem oszt damage-et, csak a következő spelled damage-ét növeli; ha a resolve után az ellenfél az Unyielding Spirit lappal megelőzi a damage-et, a Bonus Damage-dzsel együtt elnyeli. A saját Unyielding Spiritod maga lenne a következő spelled: a bónusz rajta használódik el, damage nélkül', '438.1.a.1, 438.1.b.2, 715.4, 715.4.a');
    if (t === 2) return PRV_AFTER;
    if (unitDealt(c.eff)) return PRV_UNIT;
    return { e: [card('Unyielding Spirit', t === 1 ? 'B' : 'A', [])] };
  }
  if (ei === 13) { // Hidden és facedown: a forrás
    if (o.kind === 'legend' || o.kind === 'bf') return XR.lgHide;
    if (!c.hidden) return XR.noHidden;
    if (c.kind === 'spell' || c.kind === 'play') return t === 0 ? { e: [], note: 'facedown' } : XR.boardHide;
    return t === 0 ? HID_BOARD : XR.boardHide;
  }
  if (o.src && c.kind === 'play' && t === 0) {
    /* "When you play this or when you conquer here" (Concert Poster): the other branch needs the source on the board (384.2) */
    const alt = /^when you play (?:me|this) or (.+)$/i.exec(CURWHY || '');
    if (!alt) return XR.hand;
    /* an effect that cannot choose a gear on the board (stun, buff, copy, Might) cannot happen on the other branch either (Concert Poster) */
    const gx = isG && [1, 4, 5, 6, 9, 12, 14].includes(ei) ? gearX(ei, c.deploy) : isG && ei === 7 && !c.exAt(o, 0) ? XR.gearExh : null;
    if (gx && gx.k === 'x') return X('a play ágon a lap a kijátszás előtt a kezedben van; a másik ágon sem: ' + gx.w, '355.9.a.1, ' + gx.f);
    if (/\bleaves? the board\b/i.test(alt[1]) || ei === 4) return U('a play ágon a lap a kijátszás előtt a kezedben van; a másik ágat ("' + alt[1] + '") ennél a hatásnál az elemző nem futtatja');
    if (ZONE.has(ei)) return H('nem triggerel', 'a play ágon a lap a kijátszás előtt a kezedben van; a másik ágon ("' + alt[1] + '") a forrás már nincs a boardon, így nem triggerel', '355.9.a.1, 384.2');
    return U('a play ágon a lap a kijátszás előtt a kezedben van; a másik ág ("' + alt[1] + '") előtt a boardon lévő forrásra ható próbát az elemző nem futtatja');
  }
  /* "Kill this, [T]: ..." (Divining Shells): the source is killed as the cost on activation (429.1.a.1), it is in the trash from then on */
  if (o.src && c.kind === 'ab' && t >= 1 && /\b(?:kill|recycle|banish) (?:this|me)\b/i.test(CURCOST)) return /\bkill this\b/i.test(CURCOST) && /Token/.test(String(CARD.st || '')) ? XR.costGoneTok : XR.costGone;
  /* "When you hold here, kill this to play ..." (Dockside Lock-Up): the same with a trigger's cost (383.3.b, 383.3.b.1) */
  const tcv = o.src && c.kind === 'trig' && t >= 1 ? /\b(kill|recycle|banish) (?:this|me)\b/i.exec((TRIG_COST.exec(clean(c.eff)) || [])[1] || '') : null;
  if (tcv) { const v0 = tcv[1].toLowerCase();
    return X('a forrás a trigger költsége miatt (a költséget a chainre tételkor fizeted) már ' + (v0 === 'banish' ? 'banishelve van' : v0 === 'recycle' ? 'a deckben van' : 'a trashben van') + ', így nem választható', '383.3.b.1, ' + (v0 === 'kill' ? '429.1.a.1, ' : '') + '355.9.a.1'); }
  if (ei === 8 && o.kind === 'spell') return t === 1 ? { e: [card('Mystic Reversal', 'B', [c.item])] } : XR.spellCtl;
  if (ei === 7 && o.kind === 'legend') return t === 1 ? XR.fast(c.exAt(o, t) ? 'legendet readyző' : 'legendet exhaustoló')
    : U('a legendet választó ready vagy exhaust hatást (Royal Entourage, Heartening Soul) az elemző nem követi célpontként');
  if (ei === 7 && (o.kind === 'bf' || o.kind === 'spell')) return XR.exrNo;
  if (ei === 8 && o.kind === 'legend') return XR.lgCtl;
  if (ei === 8 && o.kind === 'bf') return U('a battlefield irányítása a unitok jelenlétén múlik (190.4); ezt a próbát az elemző nem futtatja');
  if (notPerm) return notPerm;
  const atBf = !o.base;
  switch (ei) {
    case 0: // return
      if (isG) return t === 1 ? fastAt(c, 'geart kézbe visszavevő') : { e: [card('Factory Recall', 'A', [v])] };
      if (t === 1) return o.src && own && atBf ? { e: [card('Star-Crossed', 'B', ['b5', v])] } : own ? { e: [card('Retreat', 'A', [v])] } : { e: [card('Retreat', 'B', [v])] };
      return own ? { e: [card('Retreat', 'A', [v])] } : { e: [card('Star-Crossed', 'A', ['b4', v])] };
    case 1: // recall: a halál helyett (Tactical Retreat és Deathgrip), az ellenfél unitjára a Possession
      if (isG) return c.deploy && o.src ? XR.gearRecallDeploy : XR.gearRecall;
      if (own || t === 1) return { e: [card('Deathgrip', o.ctrl, [v, mate(o)]), card('Tactical Retreat', o.ctrl, [v])], who: (own ? 'Te' : 'Az ellenfél') + ' a Deathgrip és a Tactical Retreat lappal (a halál helyett heal, exhaust, recall)' };
      return atBf ? { e: [card('Possession', 'A', [v])], who: 'Te a Possession lappal (irányítás átvétele és recall)' } : U('base-ben álló ellenfél unitot recall-oló próba nincs');
    case 2: // kill
      if (isG) return t === 1 ? fastAt(c, 'geart megölő') : { e: [card("An Offer You Can't Refuse", 'A', [v])] };
      return t === 1 || own ? { e: [card('Deathgrip', o.ctrl, [v, mate(o)])] } : { e: [card('Hidden Blade', 'A', [v])] };
    case 3: { // végleges banish
      if (t === 1) return fastAt(c, isG ? 'geart végleg banishelő' : 'végleg banishelő', true, o);
      if (isG) return { e: [card('Burn Away', 'A', [v])] };
      const m = c.mightOf(o);
      const dock: Plan | null = atBf ? { e: [card('Dockside Lock-Up', 'A', [v], { loc: 'bf0' })] } : null;
      /* a Burn Away csak 3 vagy kisebb Mightú unitot választ (a resolve után a Might nőhetett): különben a Dockside Lock-Up */
      if (m != null && m <= 3 && CUR !== 'Burn Away') return { e: [card('Burn Away', 'A', [v])], ...(dock ? { alt: dock } : {}) };
      return dock || U('a 3-nál nagyobb Mightú, base-ben álló unitot végleg banishelő próba nincs');
    }
    case 4: // banish és visszajátszás
      if (isG) return XR.unitOnly('a banish és visszajátszás (Thrill of the Hunt, Temporal Breach, Arcane Shift, Portal Rescue)', '428.1');
      return t === 1 || own ? { e: [card('Thrill of the Hunt', o.ctrl, [v])] } : { e: [card('Temporal Breach', 'A', [v])] };
    case 5: // stun
      if (isG) return XR.stunUnit;
      if (t === 1) return atBf ? { e: [card('Back Off', 'A', [v], { from: 'facedown', loc: 'bf0' })], d: 'Back Off' } : X('a chainen stun csak facedownból jöhet (Back Off), és csak az ottani unitra', '811.1.d.2, 813.1.c.1');
      return { e: [card('Rune Prison', 'A', [v])] };
    case 6: // move
      /* Command: Attack has no [Reaction]: on the chain the [Deploy] gear is not moved (309.1.a) */
      if (isG) return t === 1 ? fastAt(c, 'saját geart mozgató', c.deploy && o.src) : c.deploy && o.src ? DEPLOY_MOVE : XR.gearMove;
      if (own) return atBf ? { e: [card('Flash', 'A', [v])] } : t === 1 ? U('a base-ből battlefieldre Reaction sebességgel mozgató lap (Resonating Strike) próbáját az elemző nem futtatja') : { e: [card('Ride the Wind', 'A', [v], { dest: 'bf0' })] };
      return atBf ? (t === 1 ? { e: [card('Flash', 'B', [v])] } : { e: [card('Isolate', 'A', [v])] }) : U('base-ben álló ellenfél unitot mozgató próba nincs');
    case 7: { // exhaust és ready: az aktuális állapot megfordítása
      const ex = c.exAt(o, t);
      if (isG) return !ex ? XR.gearExh : t === 1 ? fastAt(c, 'geart readyző') : U('a gear readyzését (Acceleration Gate) az elemző nem követi célpontként');
      if (!ex) return own ? { e: [card('Life from Stone', 'A', [], { costTg: v })], who: 'Te a Life from Stone lappal (költségként exhausted lesz)' }
        : t === 1 ? { e: [card('Life from Stone', 'B', [], { costTg: v })], who: 'Az ellenfél a Life from Stone lappal (költségként exhausted lesz)' } : XR.oppExh;
      return own ? { e: [card('Hunker Down', 'A', [v])] } : t === 1 ? { e: [card('Hunker Down', 'B', [v])] } : { e: [card('Forbidden Technique', 'A', [v])] };
    }
    case 8: // kontrollváltás
      if (isG) return CUR === 'Glowstone' ? U('a Glowstone saját irányításváltását az elemző ebben a próbában nem futtatja') : t === 1 ? XR.fast('saját geart az ellenfélnek átadó') : XR.gearCtl;
      if (!own) return atBf ? { e: [card('Hostile Takeover', 'A', [v], { from: 'facedown', loc: 'bf0' })], d: 'Hostile Takeover' } : U('base-ben álló ellenfél unitot átvevő próba nincs');
      if (!atBf) return XR.ownCtlBase;
      /* "opponents can't play cards this turn" (Brynhir Thundersong): after the resolve the opponent plays no card this turn */
      if (t === 2 && /\bopponents can't play cards this turn\b/i.test(c.eff)) return U('ebben a körben az ellenfél nem játszhat ki lapot (a lap saját tiltása); egy későbbi körben saját unitod irányítását lappal átveheti (például Possession, Conscription, Hostile Takeover); ezt a próbát az elemző nem futtatja');
      return t === 1 ? XR.ownCtlChain : XR.ownCtl;
    case 9: // Might csökkentés
      if (isG) return XR.gearMight;
      return { e: [card('Frigid Touch', 'A', [v])] };
    case 12: // copy
      if (isG) return XR.copyUnit;
      return t === 1 ? fastAt(c, 'copy hatású') : { e: [card('Mirror Image', 'A', [v])] };
    case 14: { // buff és buff elvétele
      if (isG) return XR.buffUnit;
      if (c.buAt(o, t)) return U('a buff elköltését (Call to Glory, Wallop) az elemző nem követi');
      if (!own) return U('ellenfél unitját buffoló hatást (Navori Fighting Pit hold triggere) az elemző nem futtat');
      if (t === 1) return atBf ? { e: [card('Stand United', 'A', [v], { from: 'facedown', loc: 'bf0' })], d: 'Stand United' } : X('a chainen buff csak facedownból jöhet (Stand United), és csak az ottani unitra', '811.1.d.2, 813.1.c.1');
      return { e: [card('Stand United', 'A', [v])] };
    }
  }
  return U('nincs próba');
}
/** a célpont fajtája szerint hathat-e rá az effekt (külön sor a célpontra) */
const TG_EFF: Record<string, number[]> = { unit: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 14], gear: [0, 2, 3, 7] };
const ZONE = new Set([0, 2, 3, 4]);

/* ---------- egy ability blokk ---------- */
type Raw = { ab: string; k?: 'stat'; ch?: string; nc?: 1; pb?: string; b?: MtBase; rows: [number, string, Cell[]][]; nm?: string; pk?: number; bs?: string };
const UNTRACKED: string[] = [];
/** a lapnak saját [Hidden] keywordje van (a sor elején), nem csak említi ("play a card with [Hidden]", Ava Achiever) */
const ownHidden = (t: string | null | undefined) => (t || '').split('\n').some((l) => /^\s*(?:\[[A-Z][\w ]*\]\s*)*\[Hidden\]/.test(l) && !/\bwith \[Hidden\]/.test(l.split('[Hidden]')[0]));
/** a "nem számolt" ok tagmondata olvashatóan (Lapátnézés, Apprentice Smith): a feltétel egyszer, csonka idézet és zárójel nélkül */
function niceWhy(s0: string): string {
  const m = s0.match(/a feltétel \("([^"]+)"\) nem teljesül/);
  if (m) return 'a feltétel: "' + m[1] + '", alapból nem teljesültnek véve';
  let s = s0.replace(/"[^"]{40,}"\s*/g, '').replace(/(?:a hatás )?lefut, ezt az elemzés nem követi(?: részletesen)?\.?$/, 'a hatást az elemző nem követi részletesen').replace(/^ezt az elemzés nem követi\.?$/, 'a hatást az elemző nem követi');
  if ((s.match(/"/g) || []).length % 2) s = s.slice(0, s.indexOf('"')).replace(/[:\s]+$/, '') + ': a választás nincs megadva';
  let open = -1; let d = 0; for (let i = 0; i < s.length; i++) { if (s[i] === '(') { if (!d) open = i; d++; } else if (s[i] === ')') { if (d) d--; else { s = s.slice(0, i) + s.slice(i + 1); i--; } } }
  if (d) s = s.slice(0, open);
  return cut(s.replace(/[\s.,:]+$/, ''), 160).replace(/\s*\.\.\.$/, '');
}
function blockFor(lg: string, x: any[], mkS: (tg: string[]) => Step, eff: string, kind: Ctx['kind'], src: Obj, pre: Step[] = [], death = false): Raw {
  CURKIND = kind;
  /* modal spell with [Repeat] (Curtain Call, Rocket Barrage): several executions, each with its own mode and target condition (820.2,
     820.3, 355.8); the probe runs one fixed target list, so it would test targets that the chosen mode does not allow */
  if (kind === 'spell' && /\[Repeat\]/.test(CARD.txt || '') && /^\s*[-\u2013\u2014]\s/m.test(CARD.txt || '')) return fallback(eff, kind, src, [], death, 'a [Repeat] miatt több mód is végrehajtódhat, és a módok célpont-feltétele eltér (például battlefielden vagy base-ben álló unit); a próba a választott módokat nem követi, így a próbák nem futnak', true);
  /* a target condition the analyzer does not check: a domain (the Decree cycle) or a keyword ("a friendly gear with [Deploy]", Command:
     Attack); the fixed probe targets need not meet it (355.8, 355.9.b), so the probes are not run. The block text has no reminder text
     (stripRem): "an enemy Chaos unit", not "an enemy Chaos ([P]) unit"; the target parser does not read a domain word before the noun,
     so such a card has no target for the analyzer at all, even where a probe target would meet the domain (Decree of Unity).
     "a friendly unit that's in combat with an enemy Fury unit" (Decree of Focus) is a combat and choice condition the probe board lacks */
  const domRel = /\bthat's [^.]*?\b(?:Fury|Calm|Mind|Body|Chaos|Order) (?:units?|gears?|spells?)\b[^.]*/.exec(eff);
  const domTg = /\b(?:a|an|any number of|each)\s+(?:enemy |friendly )?(?:Fury|Calm|Mind|Body|Chaos|Order) (?:units?(?: or gear)?|gears?)\b/.exec(eff);
  /* the target rows stay in the table, with the cells derived from the rules and "nem számolt" for the probes */
  if (domRel && kind !== 'legend' && kind !== 'bf') return fallback(eff, kind, src, tgOf(eff) || [], death, 'a célpont feltétele ("' + domRel[0].trim() + '") combathoz, választáshoz és domainhez kötött; ezt az elemző a célpont választásakor nem nézi, és a próba-pályán nem áll fenn, így a próbák nem futnak', true, true);
  if (domTg && kind !== 'legend' && kind !== 'bf') return fallback(eff, kind, src, tgOf(eff.replace(/\b(?:Fury|Calm|Mind|Body|Chaos|Order) (?=units?\b|gears?\b)/g, '')) || [], death, 'a célpont feltétele ("' + domTg[0].trim() + '") domainhez kötött; az elemző a domaint a célpont választásakor nem nézi, és az ilyen célpontot nem bontja próbahelyzetre, így a próbák nem futnak', true, true);
  const tgCond = /\b(?:move|kill|choose|give|return|stun|banish|ready|exhaust|deal \d+ to) (?:a|an|up to \w+) (?:friendly |enemy )?(?:unit|gear)s? with \[(?!Equip\b)[A-Z][\w ]*\]/i.exec(eff);
  if (tgCond && kind !== 'legend' && kind !== 'bf') return fallback(eff, kind, src, tgOf(eff) || [], death, 'a célpont feltétele ("' + tgCond[0].trim() + '") olyan tulajdonság, amelyet az elemző a célpont választásakor nem néz, és a próba-pálya rögzített célpontjai nem feltétlenül teljesítik; így a próbák nem futnak', true, true);
  const tg0 = tgOf(eff); const tg = tg0 || []; const tgOpt = TGOPT.slice();
  const S = mkS(tg); TGIDS = tg;
  let B: MtBase = { l: lg, ...(BF ? { f: BF } : {}), ...(x.length ? { x } : {}), pre, S };
  let base = tg0 === null ? null : run(mtSpec(B, [], 1));
  /* the Move destination is chosen on play (355.4): when the common probe board has no valid destination, the block runs on a board
     that has one (Call to Battle, Cataclysm, Shadow Dash), and says so */
  XLAB = {}; let pb = '';
  const ext = base && noDest(base) ? destExt(eff) : null;
  if (ext) {
    const B2: MtBase = { ...B, ...(ext.add ? { x: [...(B.x || []), ext.add] } : {}), ...(ext.c2 ? { c2: ext.c2 } : {}) };
    const b2 = run(mtSpec(B2, [], 1));
    if (b2 && !noDest(b2) && !illegal(b2)) { if (ext.add) XLAB['b' + (8 + (B.x || []).length)] = ext.lab; B = B2; base = b2;
      pb = 'Eltérő próba-pálya: ' + ext.pb + ', mert a közös próba-pályán a Move-nak nincs érvényes célhelye (355.4, 355.4.a).'; }
  }
  GONE = new Set(base && base.objs ? Object.keys(base.objs).filter((k) => base.objs[k].zone !== 'board') : []);
  const pick = (a: any[]) => (pre.length ? a[a.length - 1] : a[0]);
  /* several items of the card on the chain (Akshan: Weaponmaster trigger and play trigger): the one whose instructions are this block's text */
  const own = (a: any[]) => { const c = a.filter((i: any) => i.name.startsWith(CUR)); const lc = eff.toLowerCase();
    const sc = (i: any) => (i.instr || []).filter((x: any) => lc.includes(String(x.t || '').replace(/\.\s*$/, '').toLowerCase().slice(0, 40))).length;
    const top = Math.max(0, ...c.map(sc)); const m = c.filter((i: any) => sc(i) === top);
    return top && m.length < c.length ? m : c; };
  const bIt = base && !illegal(base) && !unsure(base) ? pick(own(base.items)) : null;
  /* az alaphelyzet nem futtatható: a szabályból levezetett cellák maradnak, a többi "nem számolt" az okkal */
  const illWhy = base && illegal(base) ? cut(String(illRows(base)[0]?.[1] || '').replace(/^.*?\? /, '').replace(/\. Kimarad\.?$/, ''), 120) : '';
  const unsRow = base && !illegal(base) && unsure(base) ? clean(String((base.rows.find((x: any) => /nincs megadva|nem követi|nem követett|feltételez/.test(x[1])) || [])[1] || '').replace(/<[^>]+>/g, '')) : '';
  /* a feltételezést kimondó tagmondat (például "Te választása: nincs megadva") */
  const unsWhy = niceWhy((unsRow.split(/(?<=[^0-9]\.)\s+|;\s*/).find((x) => /nincs megadva|nem követi|nem követett|feltételez/.test(x)) || '').replace(/^"[^"]*":\s*/, ''));
  if (!bIt) return fallback(eff, kind, src, tg, death, tg0 === null ? 'az elemző a lap célpontjait nem bontja próbahelyzetre, így a próbák nem futnak'
    : !base ? 'az elemző hibával állt meg' : illegal(base) ? (src.kind === 'bf' && /nincs kiválasztva ability/.test(illWhy) ? 'a Chain építő a battlefield activated abilityjét a próba-pályán nem aktiválja, így a próbák nem futnak' : illWhy ? 'a próba-pályán a lap nem használható szabályosan (' + illWhy + '), így a próbák nem futnak'
      : src.kind === 'bf' ? 'a Chain építő a battlefield triggerét a próba-pályán nem teszi a chainre, így a próbák nem futnak' : 'a lap eleme a próba-pályán nem kerül a chainre, így a próbák nem futnak')
    : unsure(base) ? 'a lap hatása olyan adattól függ, amit a próba-pálya nem ad meg' + (unsWhy ? ' (' + unsWhy + ')' : '') + ', így a próbák nem futnak'
    : 'a trigger feltétele a próba-pályán nem teljesül, így a próbák nem futnak', tg0 !== null,
    /* only a choice made on resolution is missing (355.18, "each player chooses", Cataclysmic Duel): a countered spell makes no choice */
    !!base && !illegal(base) && unsure(base) && /választása: nincs megadva/.test(unsWhy));
  const init = run(mtSpec({ ...B, S: RES }, [], 1));
  const item = 's' + pre.length;
  const costEx = (S.k === 'ab' && /\[T\]|\[E\]/.test(abCost(S))) || (S.k === 'tg' && /\bexhaust (?:me|this)\b/i.test(eff));
  const ctx: Ctx = { kind, S, tg, opt: tgOpt, eff, item, death,
    exAt: (o, t) => { const ob0 = init && init.objs[o.id]; const ob2 = base.objs[o.id];
      if (t === 2) return !!(ob2 && ob2.ex); if (t === 1 && o.src && kind === 'play') return !!(ob2 && ob2.ex); if (t === 1 && o.src && costEx) return true; return !!(ob0 && ob0.ex); },
    buAt: (o, t) => { const ob = t === 2 ? base.objs[o.id] : init && init.objs[o.id]; return !!(ob && ob.bu); },
    mightOf: (o) => { const ob = base.objs[o.id] || (init && init.objs[o.id]); const cd = ob && ob.card; return cd && cd.m != null ? +cd.m : null; },
    hidden: ownHidden(CARD.txt), deploy: /\[Deploy\]/.test(CARD.txt || '') };
  const objs: Obj[] = [src];
  tg.forEach((v, i) => {
    const o0 = TGO[v]; if (!o0) return;
    const rel = tg.length > 1 ? ['az 1. célpont', 'a 2. célpont', 'a 3. célpont', 'a 4. célpont'][i] || 'a(z) ' + (i + 1) + '. célpont' : 'a célpont';
    const ug = o0.kind === 'gear' && !!UG[CUR];
    objs.push({ ...o0, src: false, ug, o: rel + (o0.kind === 'unit' ? ' unitra' : ug ? ' gearre (unit gear)' : ' gearre') });
  });
  const rows: [number, string, Cell[]][] = [];
  for (let ei = 0; ei < MT_EFF.length; ei++) {
    const single = ei === 10 || ei === 11;
    const os = single ? [src] : objs.filter((o) => o.src || TG_EFF[o.ug ? 'unit' : o.kind]?.includes(ei));
    for (const o of os) {
      const lab = ei === 10 ? (kind === 'spell' ? 'a spellre' : kind === 'ab' ? 'az abilityre' : 'a triggerre') : ei === 11 ? 'a lap damage-ére' : o.o;
      const cells = [0, 1, 2].map((t) => cellFor(ei, o, t, ctx, B, base, bIt, pick, init));
      rows.push([ei, lab, cells]);
    }
  }
  return { ab: '', b: B, ...(pb ? { pb } : {}), rows, nm: bIt.name, pk: pre.length ? 1 : 0, bs: sig(bIt) };
}
function fallback(eff: string, kind: Ctx['kind'], src: Obj, tg: string[], death: boolean, why: string, known = false, ctrSpell = false): Raw {
  const ctx: Ctx = { kind, S: {}, tg, eff, item: 's0', death, exAt: () => false, buAt: () => false, mightOf: () => null, hidden: ownHidden(CARD.txt), deploy: /\[Deploy\]/.test(CARD.txt || '') };
  /* "an enemy Chaos unit or gear" (Decree of Unity): the probe row stands for both kinds of target */
  const orG = /\b(?:Fury|Calm|Mind|Body|Chaos|Order) units? or gears?\b/.test(eff);
  const objs: Obj[] = [src, ...tg.filter((v) => TGO[v]).map((v, i) => ({ ...TGO[v], src: false, o: (tg.length > 1 ? ['az 1. célpont', 'a 2. célpont', 'a 3. célpont'][i] || 'a célpont' : 'a célpont') + (TGO[v].kind === 'unit' ? (orG ? ' unitra vagy gearre' : ' unitra') : ' gearre') }))];
  const rows: [number, string, Cell[]][] = [];
  for (let ei = 0; ei < MT_EFF.length; ei++) {
    const single = ei === 10 || ei === 11;
    for (const o of single ? [src] : objs.filter((q) => q.src || TG_EFF[q.kind]?.includes(ei))) {
      const cells = [0, 1, 2].map((t) => { if (death && o.src && t !== 0 && ei !== 10 && ei !== 11 && ei !== 13) return XR.dead;
        if ((ei === 7 && (o.kind === 'unit' || o.kind === 'gear')) || (ei === 14 && o.kind === 'unit')) return U(why); // az állapot (ready, buff) nem ismert
        if (ei === 10 && t === 1 && ctrSpell && kind === 'spell') { const P = plan(ei, o, t, ctx); // a spell is countered whatever its targets are (Wind Wall: "Counter a spell")
          return 'e' in P ? H('counterelve', 'a ' + P.e[0].n + ' counterelheti; ekkor a spell semmit nem csinál, a költség nem jár vissza', '426.1.a, 426.1.c') : P as Cell; }
        if (ei === 10 && t === 1) return known && kind !== 'spell' && !tg.some((x) => CTRL[x] === 'B') ? XR.ctrAb : U(why); // hogy a lap az ellenfél unitját vagy gearjét választja-e, a célpontok nélkül nem dönthető el
        /* a "nem számolt" cell that names a real card path (Kai'Sa, Rebel in a showdown; the opponent's Akshan) keeps its own reason */
        const P = plan(ei, o, t, ctx); return 'e' in P ? U(why) : (P as Cell).k === 'n' || (P as Cell).k === 'x' || KEEP_U.test((P as Cell).w) ? P as Cell : U(why); });
      rows.push([ei, ei === 10 ? (kind === 'spell' ? 'a spellre' : kind === 'ab' ? 'az abilityre' : 'a triggerre') : ei === 11 ? 'a lap damage-ére' : o.o, cells]);
    }
  }
  return { ab: '', rows };
}
const abCost = (S: Step) => { const c = CARDS.find((x: Card) => x.n === S.n); const ab = c ? (abilitiesOf(c) as any[])[S.ai] : null; return ab ? ab.cost || '' : ''; };

/** what happens to a target that is no longer legal on play: another one has to be chosen (403.4.b), unless the number of targets is
    open ("any number of", "up to", 355.13) or the trigger itself is optional ("you may" first, 383.3.a); returns the text and extra refs */
const again = (c: Ctx, o: Obj, dflt = 'másik legális célpontot kell választani'): [string, string] => {
  const anyN = !!(c.opt || [])[c.tg.indexOf(o.id)];
  const may = (c.kind === 'trig' || c.kind === 'play') && /^you may\b/i.test(clean(c.eff));
  if (anyN) return ['másikat választhatsz, vagy kevesebbet, akár nullát', may ? ', 355.13, 383.3.a' : ', 355.13'];
  if (may) return ['másikat kell választani, vagy a "you may" miatt a triggert a finalizáláskor elhagyhatod', ', 383.3.a'];
  return [dflt, ''];
};
function cellFor(ei: number, o: Obj, t: number, c: Ctx, B: MtBase, base: R, bIt: any, pick: (a: any[]) => any, init: R): Cell {
  /* halálra triggerelő ability: a kiváltó esemény maga a halál; a chainen és utána a forrás már a trashben van (808.1.d.2) */
  if (c.death && o.src && (ZONE.has(ei) || ei === 1)) {
    if (t !== 0) return XR.dead;
    const P = plan(ei, o, 0, c); if (!('e' in P)) return P as Cell;
    const sp = { ...mtSpec({ ...B, S: RES }, P.e, 0, P.d), s: [...B.pre, ...P.e, ...P.e.map(() => RES)] }; const r0 = run(sp);
    if (!r0 || unsure(r0) || illegal(r0)) return U('a próba (' + P.e.map((y: Step) => y.n).join(', ') + ') itt nem futtatható');
    const fired = (ei === 1 || ei === 2) && r0.items.some((i: any) => i.name.startsWith(CUR));
    /* a death trigger with a further condition (Deathknell only while Empowered, "When I die in combat"): the probe does not meet it,
       so the trigger does not trigger at all (383.2.a.1) */
    const empC = /\[Empowered\]\[>\]\[>>\]\[Deathknell\]/.test(CARD.txt || '') && /Deathknell/i.test(CURWHY);
    const combC = /\bdie in combat\b/i.test(CURWHY);
    if (!fired && ei === 2 && (empC || r0.rows.some((y: any) => /csak Empowered állapotban halva/.test(String(y[1]))))) return H('triggerel, ha Empowered', 'a forrás meghal; a Deathknell csak akkor triggerel, ha Empowered állapotban halt meg (a próbában nem az, így nem triggerel)', '828, 808.1.d', { s: sp, l: who(P) + '.', v: 'NT' });
    if (!fired && ei === 2 && combC) return H('nem triggerel', 'a forrás meghal, de a próbában nem combatban, így a "When I die in combat" feltétele nem teljesül', '383.2.a, 740.2.c', { s: sp, l: who(P) + '.', v: 'NT' });
    if (!fired && ei === 1 && (empC || combC)) return H('nem triggerel', 'a halál helyett recall történik; a trigger feltétele (' + (empC ? 'Empowered állapotban halva' : 'combatban halva') + ') a próbában nem teljesül, így nem triggerel. Ha teljesülne, a kicserélt halálnál sem futna le; a Core Rules a mechanizmust kétféleképpen írja le: a 808.1.d.1 szerint chainre kerül és lekerül, a 383.2.c.3.a szerint nem is triggerel', empC ? '828, 808.1.d.1, 383.2.c.3.a' : '740.2.c, 808.1.d.1, 383.2.c.3.a', { s: sp, l: who(P) + '.', v: 'NT' });
    return fired ? H('triggerel', 'a forrás meghal, ez maga a kiváltó esemény', '808.1.d, 808.1.d.2', { s: sp, l: who(P) + '.', v: 'T' })
      /* the kill is replaced by a recall (Tactical Retreat): the trigger does not resolve. Two wordings, no game difference: it is removed from the chain
         (808.1.d.1, the Zhonya's Hourglass example) or it does not trigger at all (383.2.c.3.a); the game result is the same */
      : ei === 1 ? H('nem fut le', 'a halál helyett recall történik, a forrás nem kerül a trashbe; a trigger nem fut le. A Core Rules a mechanizmust kétféleképpen írja le: a 808.1.d.1 szerint chainre kerül és lekerül, a 383.2.c.3.a szerint nem is triggerel; a játékeredmény azonos', '808.1.d.1, 383.2.c.3.a', { s: sp, l: who(P) + '.', v: 'NT' })
      : ei === 2 ? H('nem triggerel', 'a forrás meghal, de a trigger feltétele a próbában nem teljesül', '383.2.a, 808.1.d', { s: sp, l: who(P) + '.', v: 'NT' })
      : H('nem triggerel', 'a forrás nem hal meg, csak elhagyja a boardot', ei === 3 || ei === 4 ? '808.1.d, 428.2.a' : '808.1.d', { s: sp, l: who(P) + '.', v: 'NT' });
  }
  if (c.death && o.src && t !== 0 && ei !== 10 && ei !== 11 && ei !== 13) return XR.dead;
  const P0 = plan(ei, o, t, c);
  /* the card's own resolve took the object off the board (Challenge: lethal damage to its own target): nothing can choose it after */
  if (!('e' in P0) && (P0 as Cell).k === 'u' && t === 2 && (o.kind === 'unit' || o.kind === 'gear') && base && base.objs[o.id] && base.objs[o.id].zone !== 'board') return XR.gone;
  if (!('e' in P0)) return P0 as Cell;
  const strip = (x: Cell) => { const { ex: _e, ...rest } = x as any; return rest as Cell; };
  const r1 = strip(cellRun(ei, o, t, c, B, base, bIt, pick, init, P0));
  return r1.k === 'u' && P0.alt ? strip(cellRun(ei, o, t, c, B, base, bIt, pick, init, P0.alt)) : r1;
}
function cellRun(ei: number, o: Obj, t: number, c: Ctx, B: MtBase, base: R, bIt: any, pick: (a: any[]) => any, init: R, P: Plan): Cell {
  const name = (r: R) => pick(r.items.filter((i: any) => i.name === bIt.name));
  /* a forrás facedownból (Hidden spell vagy permanent) */
  if (P.note === 'facedown') {
    const S2 = { ...B.S, from: 'facedown', loc: 'bf0' }; const sp = mtSpec({ ...B, S: S2 }, [], 1, CUR); const r = run(sp);
    if (!r) return U('az elemző hibával állt meg');
    if (illegal(r)) return H('nem játszható ki így', cut((illRows(r)[0][1] || '').replace(/^.*?\? /, '').replace(/\. Kimarad\.?$/, ''), 160), '811.1.d, 811.1.d.2, 811.1.d.3', { s: sp, l: 'Te a lapot facedownból játszod ki (előtte elrejtve, 422.1).', v: 'ILL' });
    if (unsure(r)) return U('az elemző ebben a helyzetben feltételezéssel számol');
    const it = name(r); if (!it) return U('a lap eleme nem azonosítható');
    return cmp(r, it, base, bIt, 'facedownból kijátszva is ugyanígy lefut', '811.2', 'Te a lapot facedownból játszod ki (előtte elrejtve, 422.1).', { s: sp });
  }
  if (P.e.some((y: Step) => y.n === CUR)) return U('a próbához ugyanez a lap (' + CUR + ') kellene, a két példányt az elemző nem választja szét');
  const sp = mtSpec(B, P.e, t, P.d); const r = run(sp); const W = who(P);
  const names = P.e.map((y: Step) => y.n);
  const cellBase: any = { e: P.e, ...(P.d ? { d: P.d } : {}), ex: new Set<string>([o.id, ...P.e.flatMap((y: Step) => [...(y.tg || []), y.costTg].filter(Boolean))]) };
  if (!r) return U('az elemző hibával állt meg');
  if (t === 2 && base.objs[o.id] && base.objs[o.id].zone !== 'board') return XR.gone;
  const ill = illRows(r);
  const effIll = ill.find((x: any) => { const h = String(x[1]).split('?')[0]; return !h.includes(CUR) && names.some((n: string) => h.includes(n)); });
  /* after the resolve the chain is not empty only because the card played itself again (Dancing Grenade): the play during the resolve
     happens (D4, best reading), so the reason names the derivation */
  /* a reflexive trigger ("Then you may do this", Kharox) is on the chain after the resolve (388, 388.4) */
  const f2chain = t === 2 && D4_PLAY[CUR] && /amíg van valami a chainen/.test(String(effIll?.[1] || '')) ? (/\bdo this:/i.test(CARD.txt || '') ? ' (a lap reflexív triggere ekkor a chainen van, 388, 388.4)' : ' (a lap resolve közben kijátszható; ' + D4_WHY + ')') : '';
  if (effIll) return U('a próba lap (' + names.join(', ') + ') itt nem használható: ' + cut(String(effIll[1]).replace(/^.*?\? /, '').replace(/\. Kimarad\.?$/, ''), 160) + f2chain);
  if (unsure(r)) return U('az elemző ebben a helyzetben feltételezéssel számol');
  if (t === 2) { const { ex: _x, ...cb2 } = cellBase; return after(ei, o, r, base, init, W, cb2); }
  if (ei === 11 && !ill.length && r.rows.some((y: any) => /megelőz/i.test(String(y[1])))) { const { ex: _x, ...cb2 } = cellBase;
    return H('megelőzve', t === 1 ? 'a damage-et az Unyielding Spirit megelőzi, a többi utasítás lefut' : 'az Unyielding Spirit az egész körre megelőzi a spell és ability damage-et', '438, 438.1', { ...cb2, l: W + '.', v: sig(name(r)) }); }
  if (t === 0) {
    const rp = run(mtSpec({ ...B, S: RES }, P.e, 0, P.d));
    const offB = (id: string) => !!rp && !!rp.objs && !!rp.objs[id] && rp.objs[id].zone !== 'board';
    if (o.src && o.id[0] === 'b' && offB(o.id)) { // a b8 a pálya lapja; az s<n> azonosító a lépés sorszáma, nem a forrás
      if (ei === 4) return H('új objektum', 'a visszajátszott lap új objektum; ' + (c.kind === 'ab' ? 'az abilityje újra aktiválható, ha a költsége fizethető' : 'a triggere csak új kiváltó esemény után triggerel'), '124, 359.3.e.4', { ...cellBase, l: W + '.', v: 'GONE' });
      return H(c.kind === 'ab' ? 'nem aktiválható' : 'nem triggerel', 'a forrás már nincs a boardon', c.kind === 'ab' ? '380' : '384.2', { ...cellBase, l: W + '.', v: 'GONE' });
    }
    /* helyhez kötött trigger (conquer, hold, attack, defend, combat győzelem): a forrás a hatás után nincs ott, ahol az esemény történik */
    const lt = c.kind === 'trig' && o.src ? LOCT.find((x) => x[0].test(CURWHY)) : null; const l0 = init && init.objs[o.id] && init.objs[o.id].loc; const l1 = rp && rp.objs[o.id] && rp.objs[o.id].zone === 'board' ? rp.objs[o.id].loc : null;
    if (lt && l0 && l1 && l0 !== l1) return /base/.test(String(l1)) ? H('nem triggerel', 'a forrás a hatás után a base-ben áll, nem a battlefielden, így ' + lt[1] + ' vele nem történik meg', lt[2], { ...cellBase, l: W + '.', v: 'LOC' })
      : H('máshol triggerel', 'a forrás a hatás után egy másik battlefielden áll: ' + lt[1] + ' ott történhet meg vele, ezen a battlefielden nem', lt[2], { ...cellBase, l: W + '.', v: 'LOC' });
    if (!o.src && offB(o.id)) return H('nem választható', 'a célpont már nincs a boardon, ' + again(c, o, 'másikat kell választani')[0], '355.8, 355.9.a.1' + again(c, o)[1], { ...cellBase, l: W + '.', v: 'GONE' });
    /* a célpont a boardon maradt, de a hatás után nem legális (például base-be került): az elemző a 403.4.b szerint másikat választ, ami
       nem a lap eredménye (Armored Tusker, Possession után a saját unitot sebezte) */
    const reT = !o.src ? (r.rows as any[]).map((y) => clean(String(y[1]).replace(/<[^>]+>/g, ''))).find((y) => /nem legális: .*403\.4\.b/.test(y) && y.includes(String((init && init.objs[o.id] && init.objs[o.id].name) || '#'))) : '';
    if (reT) return H('nem választható', 'a célpont a hatás után nem legális (' + reT.replace(/^.*?nem legális: /, '').replace(/; de van legális választás.*$/, '').replace(/ #\d+/g, '').replace(/\. /g, '; ') + '); ' + again(c, o)[0], '403.4.b, 355.8' + again(c, o)[1], { ...cellBase, l: W + '.', v: 'RT' });
    const tgIll = !o.src ? ill.find((x: any) => /\d+\. célpont nem választható/.test(String(x[1]))) : null;
    if (tgIll) { const why = cut(String(tgIll[1]).replace(/^.*?\? /, '').replace(/\. Kimarad\.?$/, '').replace(/^.*?\d+\. célpont nem választható: /, '').replace(/ #\d+/g, ''), 140);
      return H('nem választható', 'a célpont a hatás után nem legális (' + why + '); ' + again(c, o)[0], '355.8' + again(c, o)[1], { ...cellBase, l: W + '.', v: 'ILL' }); } // the analyzer rejects the play
    if (ill.length) { const why = cut(String(ill[0][1]).replace(/^.*?\? /, '').replace(/\. Kimarad\.?$/, ''), 140);
      return H(c.kind === 'ab' || c.kind === 'legend' && B.S.k === 'ab' ? 'nem aktiválható' : c.kind === 'spell' ? 'nem játszható ki így' : 'nem triggerel', why, '358, 355.8', { ...cellBase, l: W + '.', v: 'ILL' }); }
    const it = name(r);
    if (!it) return H('nem triggerel', 'az effekt után a trigger feltétele nem teljesül', '383.2.a', { ...cellBase, l: W + '.', v: '-' });
    return cmp(r, it, base, bIt, o.src ? 'a forrásra ható effekt után is ugyanígy lefut' : 'a célpont a hatás után is legális, a lap ugyanígy lefut', o.src ? '359.3.f.2' : '355.8, 359.3.e.5', W, cellBase, ei, r.items.filter((i: any) => i.name === bIt.name).length - base.items.filter((i: any) => i.name === bIt.name).length);
  }
  /* t = 1: a chainen, resolve előtt */
  if (ill.length) return U('a helyzet nem szabályos: ' + cut(String(ill[0][1]).replace(/^.*?\? /, ''), 160));
  const it = name(r); if (!it) return U('a lap eleme nem azonosítható');
  if (ei === 8 && o.kind === 'spell') return H('átkerül', 'az ellenfél irányítja, és minden választást újra megtehet', '751, 753', { ...cellBase, l: W + '. ' + long(it), v: 'CTL:' + sig(it) });
  if (o.src === false && ZONE.has(ei) && it.instr.every((y: any) => y.st === 'executed') && r.objs[o.id] && r.objs[o.id].zone !== 'board') { UNTRACKED.push(CUR + ' / ' + MT_EFF[ei]); return U('az elemző ezt a választást nem követi célpontként'); }
  /* "this battlefield" on a unit (Azir, Sovereign): the source's location on resolution (359.3.f.2, the 359.3.f.2 example). A source no longer
     at a battlefield (hand, trash, Banishment, base) or a replayed new object (124) has no battlefield: the place is null, the move is
     Ignored (359.3.e.12); best reading 2026-12-12. A delayed move (Iascylla) is not decided here */
  const ob = r.objs && r.objs[o.id];
  if (o.src && CARD && CARD.t === 'Unit' && /\bthis battlefield\b/i.test(c.eff) && !/\bat the start of\b/i.test(c.eff) && (ZONE.has(ei) || ei === 1 || ei === 6) && sig(it) === sig(bIt)
    && (ei === 4 || !ob || ob.zone !== 'board' || ob.loc === 'base'))
    return H('Ignored', 'a "this battlefield" a forrás resolve-kori helye; a forrás már nem áll battlefielden, a hely null, a mozgatás elmarad (levezetés)', '359.3.f.2, 359.3.e.12', { ...cellBase, l: W + '. ' + long(it), v: sig(it) });
  /* a forrás elhagyja a boardot vagy helyet vált, és az ability a forrására hivatkozik ("my", "me", "I", "here"): ha az elemző ugyanazt adja,
     az nem bizonyíték (a hivatkozás a 359.3.e.12 szerint elmaradhat), ezért nem számolt */
  if (o.src && (ZONE.has(ei) || ei === 1 || ei === 6) && /\b(?:my|me|I|I'm|here|there)\b/.test(c.eff.replace(/\b(?:besides|other than|except|than) me\b/g, '')) && sig(it) === sig(bIt) && resText(r, it) === resText(base, bIt))
    return U('az ability a forrására hivatkozik ("my", "me", "here"); hogy a hivatkozás a forrás távozása vagy helyváltása után elmarad-e, azt az elemző itt nem bontja');
  /* a chainen visszajátszott forrás play triggere újra triggerel (Bilgewater Tracker, Blastcone Fae): a különbség az új trigger, nem ez az elem */
  /* the same states but another result line of an effect that refers to its source (Buhru Captain: the original trigger's "buff me"
     branch has no source any more) go to cmp; other effects differ only because the new trigger resolved first */
  const selfRef = /\b(?:me|my|I)\b/.test(c.eff.replace(/\b(?:besides|other than|except|than) me\b/g, ''));
  if (ei === 4 && o.src && c.kind === 'play' && sig(it) === sig(bIt) && (!selfRef || resText(r, it) === resText(base, bIt))) { const { ex: _x, ...cb2 } = cellBase;
    return H('új trigger', 'ez az elem ugyanúgy lefut; ' + NEWTRIG(c), '359.3.e.4, 383.4.a.2', { ...cb2, l: W + '. ' + long(it), v: sig(it) }); }
  if (ei === 4 && o.src && c.kind === 'play') { const cl = cmp(r, it, base, bIt, 'nem hivatkozik a forrásra, ezért ugyanígy lefut', '359.3.f.2', W, cellBase, ei, 0);
    return cl.k === 'h' || cl.k === 'n' ? { ...cl, k: 'h', r: cl.k === 'n' ? 'új trigger' : cl.r, w: (cl.k === 'n' ? 'ez az elem ugyanúgy lefut' : cl.w) + '; ' + NEWTRIG(c), f: [...new Set((cl.f + ', 383.4.a.2').split(/,\s*/).filter(Boolean))].join(', ') } : cl; }
  /* modes the analyzer does not split (Udyr, Wildman): the result depends on the mode chosen on activation */
  const md = o.src && ZONE.has(ei) && sig(it) === sig(bIt) ? srcModes(CARD && CARD.txt, c.eff) : null;
  if (md) return H('a módtól függ', srcModesCell(md), '355.3, 359.3.e.6, 359.3.e.12', { ...cellBase, l: W + '. ' + long(it), v: sig(it) });
  return cmp(r, it, base, bIt, o.src ? 'nem hivatkozik a forrásra, ezért ugyanígy lefut' : o.kind === 'spell' ? 'a hatás ugyanígy lefut' : 'a célpont a resolve-kor is legális, ugyanígy lefut', o.src ? '359.3.f.2' : '359.3.e.5, 359.3.e.6', W, cellBase, ei, 0);
}
/** the replayed card is a new object and its play trigger triggers again (383.4.a.2); a target is chosen again only if it has one,
    an intervening "if" has to be true again (Clockwork Keeper) */
const NEWTRIG = (c: Ctx) => 'a visszajátszott lap új objektum, a play triggere ' + (/^\s*if\b/i.test(c.eff) ? 'újra triggerel, ha a feltétele újra teljesül' : 'újra triggerel')
  + (c.tg.length ? ', a célpontját újra választod' : '');
const who = (P: Plan) => P.who || P.e.map(whoWhat).join(', utána ');

/** a lap eleme az effekttel és az alapesetben: ugyanaz az utasítás-állapot és ugyanaz a resolve sor = nem hat */
/** a pálya lapjainak állapota (zóna, damage, stun, buff, irányító, hely, ready) az alapesethez képest, az effekt saját lapjai nélkül */
const SKEYS = ['zone', 'dmg', 'st', 'bu', 'ctrl', 'loc', 'ex'];
/** a próba-pálya lapjai a szerepükkel (genScenarios GEN_BASE; b8 a vizsgált lap) */
const PNM = MT_PROBE;
const ZN: Record<string, string> = { board: 'a boardon', hand: 'a kézben', trash: 'a trashben', banish: 'banishelve', banished: 'banishelve', deck: 'a deckben', chain: 'a chainen' };
const locHu = (l: any) => (!l ? '?' : /base/.test(String(l)) ? 'a base-ben' : 'a battlefielden');
let TGIDS: string[] = [];
const roleOf = (id: string, nm: string) => { const i = TGIDS.indexOf(id); const p = XLAB[id] || PNM[id] || nm;
  return i < 0 ? p : (TGIDS.length > 1 ? (i === 0 ? 'az 1. célpont' : 'a(z) ' + (i + 1) + '. célpont') : 'a célpont') + ' (' + p.replace(/^(?:a|az) /, '') + ')'; };
function stateDiff(base: R, r: R, excl: Set<string>): string[] {
  const out: string[] = [];
  for (const id of Object.keys(base.objs)) {
    if (!/^(?:b\d|L[AB])$/.test(id) || excl.has(id)) continue;
    const a = base.objs[id]; const b = r.objs[id]; if (!b) continue; const who = roleOf(id, a.name);
    for (const k of SKEYS) {
      const x = a[k] ?? null; const y = b[k] ?? null; if (JSON.stringify(x) === JSON.stringify(y)) continue;
      out.push(k === 'zone' ? who + ' ' + (ZN[y] || y) + ' van (alapesetben ' + (ZN[x] || x) + ')' : k === 'dmg' ? who + ' ' + (y || 0) + ' damage-en áll (alapesetben ' + (x || 0) + ')'
        : k === 'st' ? who + (y ? ' stunned' : ' nem stunned') + ' (alapesetben ' + (x ? 'stunned' : 'nem') + ')' : k === 'bu' ? who + (y ? ' buffolt' : ' nem buffolt') + ' (alapesetben ' + (x ? 'buffolt' : 'nem') + ')'
        : k === 'ctrl' ? who + ' irányítója ' + (y === 'A' ? 'te vagy' : 'az ellenfél') + ' (alapesetben ' + (x === 'A' ? 'te' : 'az ellenfél') + ')' : k === 'loc' ? who + ' ' + locHu(y) + ' áll (alapesetben ' + locHu(x) + ')'
        : who + ' ' + (y ? 'exhausted' : 'ready') + ' (alapesetben ' + (x ? 'exhausted' : 'ready') + ')');
    }
    if ((a.mods || []).length !== (b.mods || []).length) out.push(who + ' Might módosítóinak száma ' + (b.mods || []).length + ' (alapesetben ' + (a.mods || []).length + ')');
  }
  return out;
}
/** a resolve sor eltérése mondatonként: mi marad el, mi jön helyette */
function textDiff(a: string, b: string): string {
  const sp = (s: string) => clean(s).replace(/\s*\((?:\d{3}[\d.a-z]*(?:, )?)+\)/g, '').split(/(?<=\.)\s+(?!battlefield\b)|\s*\|\s*/).map((x) => x.trim()).filter((x) => x && !/resolve-ol\.?$/.test(x));
  const A = sp(a); const B = sp(b);
  /* multihalmaz: az ismétlődő mondat (Bellows Breath: még egy "Lethal damage") is különbség */
  const minus = (X: string[], Y: string[]) => { const y = Y.slice(); return X.filter((x) => { const i = y.indexOf(x); if (i < 0) return true; y.splice(i, 1); return false; }); };
  const rem = minus(A, B); const add = minus(B, A);
  const cj = (L: string[]) => cut(L.join(' '), 200);
  if (rem.length && add.length) return 'az alapeset helyett: ' + cj(add) + ' (alapesetben: ' + cj(rem) + ')';
  if (rem.length) return 'elmarad: ' + cj(rem);
  if (add.length) return 'pluszban: ' + cj(add);
  return 'ugyanazok az utasítások, de a resolve sor eltér az alapesettől';
}
function cmp(r: R, it: any, base: R, bIt: any, nw: string, nf: string, W: string, cb0: any, ei = -1, extra = 0): Cell {
  const { ex: excl, ...cb } = cb0 || {};
  const L = W + (W.endsWith('.') ? ' ' : '. ');
  const sg = sig(it);
  if (it.res === 'countered') return { ...summ(it), ...cb, l: L + 'A lap eleme counterelve.', v: 'C' };
  const f2 = FLAG2[CUR];
  if (f2 && !f2.exec && sg !== sig(bIt) && it.instr.some((x: any, i: number) => f2.re.test(x.t) && bIt.instr[i] && x.st !== bIt.instr[i].st)) return { ...U(flag2Text(f2)), ...cb, l: L + long(it), v: sg };
  if (sg !== sig(bIt)) return { ...summ(it, bIt), ...cb, l: L + long(it), v: sg };
  /* two probe objects with the same name in the texts (Challenge: Shipyard Skulker #1 and #2): the summary keeps the numbers */
  const aK = resText(base, bIt, true); const bK = resText(r, it, true); const nums = new Map<string, Set<string>>();
  for (const m of (aK + ' ' + bK).matchAll(/([A-Z][A-Za-z'.-]*(?: [A-Z][A-Za-z'.-]*)*) #(\d+)/g)) nums.set(m[1], (nums.get(m[1]) || new Set()).add(m[2]));
  const keep = [...nums.values()].some((v) => v.size > 1);
  const a = keep ? aK : resText(base, bIt); const b = keep ? bK : resText(r, it);
  /* the result differs because the information is read on execution (359.3.f.2); the look back rule (359.3.e.13) is not the reason here.
     An instruction rule that only this run cites (an already buffed unit, 427.1.c) is added */
  const rf = [...new Set(['359.3.f.2', ...it.instr.flatMap((x: any, i: number) => x.ref && (!bIt.instr[i] || x.ref !== bIt.instr[i].ref) ? String(x.ref).split(/,\s*/) : [])])].join(', ');
  if (a !== b) return H('lefut, más eredménnyel', textDiff(a, b), rf, { ...cb, l: L + 'Alapeset: ' + cut(resText(base, bIt, true), 400) + ' Most: ' + cut(resText(r, it, true), 400), v: sg + '|D' });
  const dif = excl ? stateDiff(base, r, excl) : [];
  if (dif.length && ei !== 12) return H('lefut, más eredménnyel', 'az utasítások ugyanazok, de a végén ' + dif.slice(0, 3).join('; ') + (dif.length > 3 ? '; és még ' + (dif.length - 3) + ' eltérés' : ''), rf, { ...cb, l: L + 'Eltérés az alapesethez képest: ' + dif.slice(0, 6).join('; ') + '.', v: sg + '|D' });
  if (ei === 12 && extra > 0) return H('a másolat is', 'a Reflection token a lap szövegét is megkapja, így a hatás a másolattal is létrejön', '446.1', { ...cb, l: L, v: sg + '|D' });
  if (ei === 12) return N('a másolat külön objektum a saját abilityjével; ezt az elemet nem érinti', '446.1, 124', { ...cb, l: L, v: sg });
  return N(nw, nf, { ...cb, l: L, v: sg });
}

/** resolve után: a lap hatása nyomot hagyott-e az objektumon, és az effekt elviszi vagy visszafordítja-e */
function after(ei: number, o: Obj, r2: R, base: R, init: R, W: string, cb: any): Cell {
  const v = o.id; const ob = base.objs[v];
  /* the card played the target back (Arcane Shift): a new object is on the board (124, 359.3.e.4); an effect can choose it, the closed resolve does not change */
  if (ob && ob.zone !== 'board' && base.objs[v + 'r'] && base.objs[v + 'r'].zone === 'board') return N('a lap visszajátszotta: új objektumként a boardon van, rá ható effekt választható, de a lezárt resolve-ot nem változtatja', '340.1, 124, 359.3.e.4', { ...cb, l: W + '.', v: 'NEW' });
  if (ob && ob.zone !== 'board') return XR.gone;
  const ob0 = init && init.objs[v];
  const touched = !!ob && !!((ob.mods || []).length || ob.bu || ob.st || ob.emp || (ob.kws || []).length || ob.ug || ob.on || (!o.src && ob.ex) || Object.values(base.objs).some((g: any) => g.on === v && g.zone === 'board'));
  const eq = Object.keys(base.objs).find((k) => base.objs[k].on === v && base.objs[k].zone === 'board');
  const o2 = r2.objs[v];
  if (ZONE.has(ei) && eq && r2.objs[eq] && r2.objs[eq].zone === 'board' && !r2.objs[eq].on) {
    /* what the unit loses with the detach: the Effect Text of the Equipment (436.1.d) and its Might Bonus (436.1.e), only the parts it has */
    const gc = CARDS.find((x: Card) => x.n === base.objs[eq].name) || base.objs[eq].card || {}; const et = String(gc.eff || '').replace(/\s*\([^()]*\)/g, '').trim(); const mb = +(gc.m || 0);
    const lost = [et ? 'az Effect Textje (' + et + ')' : '', mb ? 'a Might bónusza' : ''].filter(Boolean);
    return H('leválik', 'a felszerelés leválik és a boardon marad' + (lost.length ? ', ' + lost.join(' és ') + ' megszűnik' : ''), '719.5, 436.4.b' + (et ? ', 436.1.d' : '') + (mb ? ', 436.1.e' : ''), { ...cb, l: W + '.', v: 'DET' }); }
  /* "Empower me" (Dame the Despoiler): the Empowered status is a temporary modification, cleared by the zone change (124.1, 124.1 EX) */
  if (ZONE.has(ei) && ob && ob.emp && o2 && o2.zone !== 'board') return H('megszűnik', 'az Empowered státusz elvész, a zónát váltó lap új objektum', '124, 124.1', { ...cb, l: W + '.', v: 'GONE' });
  if (ZONE.has(ei) && touched && o2 && o2.zone !== 'board') return H('megszűnik', 'ami a lap hatásából rajta volt, elvész: a zónát váltó lap új objektum', '124', { ...cb, l: W + '.', v: 'GONE' });
  /* a lap által beállított állapot (ready vagy exhausted, buff, irányító, hely) visszafordul */
  if (ob0 && o2) for (const [a, lab, f] of [['ex', 'a ready vagy exhausted állapot', '415.2, 416.2'], ['bu', 'a buff', '427.1'], ['ctrl', 'az irányító', '190.5'], ['loc', 'a hely', '421.1']] as const) {
    if (a === 'ex' && o.src) continue; // a forrás exhaustja a költségből jön, nem a hatásból
    if (ob[a] !== ob0[a] && o2[a] === ob0[a]) return H('visszafordul', lab + ', amit a lap hatása beállított, visszaáll', f, { ...cb, l: W + '.', v: 'REV' });
  }
  return N('a resolve lezárult, a végrehajtott utasítás nem vonódik vissza; az időtartamos hatás a saját időtartamáig tart', '340.1, 433.1.a', { ...cb, l: W + '.', v: 'KEEP' });
}

/** A lap a választott geart unittá teszi (178.1.a.1): a gear egy korábbi választásból már unit gear (a pre lépések), így unitként
    választható effektek is hatnak rá. Orianna, Lady of Clockwork: "until you choose another gear with me", ugyanaz a gear újra választható. */
const UG: Record<string, Step[]> = { 'Orianna, Lady of Clockwork': [{ k: 'tg', src: 'LA', ti: 0, pl: 'A', tg: ['b2'] }, { k: 'res' }] };

/* ---------- folyamatos hatás és kulcsszó: a hatás a lap jelenlétéhez kötött (365.1); egy oszlop ---------- */
const KW_RULE: Record<string, string> = { Accelerate: '805.1', Hidden: '811.1', Legion: '812.1', Repeat: '820.1', Weaponmaster: '821.1', Ambush: '822.1', Unique: '825.1', 'Show Off': '832.1', 'Quick-Draw': '819.1',
  Assault: '807.1', Deflect: '809.1', Ganking: '810.1', Shield: '814.1', Tank: '815.1', Temporary: '816.1', Vision: '817.1', Hunt: '823.1', Backline: '826.1', Deploy: '830.1', Disarm: '831.1', Empower: '827.1', Level: '824.1', Equip: '818.1' };
const PLAYKW = new Set(['Accelerate', 'Hidden', 'Legion', 'Repeat', 'Weaponmaster', 'Ambush', 'Unique', 'Show Off', 'Quick-Draw']);
function staticBlock(c: Card, line: string, kw: string | null): Raw {
  const T = c.t as string; const lc = line.toLowerCase(); DEP = /\[Deploy\]/.test(c.txt || '');
  const isU = T === 'Unit'; const isG = T === 'Gear';
  const kind = T === 'Legend' ? 'legend' : T === 'Battlefield' ? 'bf' : isG ? 'gear' : 'unit';
  const unparsed = !kw && /\b(when|whenever|would|instead|at the (?:start|end)|the first time)\b|:/i.test(line);
  /* replacement (would, instead; nincs "when"), nem a saját lapjára: passive ability (368.1), a lap jelenlétéhez kötött (365.1) */
  const repl = unparsed && /\b(would|instead)\b/i.test(line) && !/\b(when|whenever|at the (?:start|end)|the first time)\b|:/i.test(line) && !/\b(I|me|my|this)\b/.test(line.replace(/\bkill this instead\b/i, ''));
  /* költség, belépés vagy kijátszás módja: a kijátszáskor számít (366.2.a, 369.3), nem a boardon */
  const addc = !kw && /\bas an additional cost\b/i.test(line);
  /* csak a saját kijátszására ható sor ("I cost", "I enter ready", "play me"); a más lapokra ható költség- vagy belépés-módosítás
     ("Your spells cost less", "Other units enter ready", "This ability costs less") a boardon érvényes folyamatos hatás (365.1) */
  const playLine = !kw && (addc || (/\bas you play (?:me|this)\b|\breduce my cost\b|\bcosts? \[?[^.]*\b(?:less|more)\b|\benters? ready\b|\byou may play (?:me|this)\b|\bplay (?:me|this) from\b/i.test(line)
    && /\bas you play (?:me|this)\b|\breduce my cost\b|\bI (?:cost|enter)|\b(?:I|me)\b[^.]*\benter ready\b|\bthis (?!ability)(?:\w+ )?costs?\b|\byou may play (?:me|this)\b|\bplay (?:me|this) from\b/i.test(line)));
  const rule = kw ? KW_RULE[kw] || '801' : playLine ? '366.2.a' : '365.1';
  const rows: [number, string, Cell[]][] = [];
  const kwN = kw ? '[' + kw + ']' : 'a folyamatos hatás';
  for (let ei = 0; ei < MT_EFF.length; ei++) {
    let cell: Cell;
    /* [Disarm] chooses an enemy unit (831.1.d): for its controller that is a friendly unit, so Not So Fast and Repulse can counter it */
    if (ei === 10 && kw === 'Disarm') cell = H('counterelve', 'a Not So Fast vagy a Repulse counterelheti, mert a [Disarm] az ellenfél unitját választja; ekkor a -Might elmarad', '831.1.d, 426.1.a, 426.1.c');
    else if (ei === 10) cell = kw && (/Triggered/.test(KW_TRIG[kw] || '') || /^(?:igen|részben)/.test(kwChain(kw))) ? XR.ctrAb : repl ? X('a replacement effect passive ability, nem kerül a chainre, így nem counterelhető', '368.1, 426.3') : unparsed && !playLine ? U('az elemző ezt a sort nem bontja triggerre vagy replacementre') : XR.ctrStat;
    else if (ei === 13) cell = kind === 'legend' || kind === 'bf' ? XR.lgHide : ownHidden(c.txt) ? (kw === 'Hidden' ? N('a [Hidden] a kijátszás előtti elrejtést engedi; a boardon lévő lapra nincs hatása', '811.1.b, 811.2') : HID_BOARD) : XR.noHidden;
    else if (ei === 11 && !/\bdeals?\b/i.test(lc)) cell = PRV_NO; // damage-et nem oszt (a "would die", "dealt damage" nem kiosztás)
    else if (kind === 'legend' && ![7, 11].includes(ei)) cell = ei === 8 ? XR.lgCtl : XR.legend;
    else if (kind === 'bf' && ![8, 11].includes(ei)) cell = ei === 7 ? XR.exrNo : XR.bf;
    else if (isG && [1, 4, 5, 6, 9, 12, 14].includes(ei)) cell = gearX(ei, DEP);
    /* a gear is not exhausted or given away by an effect: the same cells in every block of the gear (Temporary, replacement, Equip) */
    else if (isG && ei === 7) cell = XR.gearExh;
    else if (isG && ei === 8 && CUR !== 'Glowstone') cell = XR.gearCtl;
    else if (playLine) cell = ei === 11 ? PRV_NO : N('a hatás a kijátszáskor számít, abban a zónában, ahonnan a lap kijátszható; a boardon lévő lapot érő hatás nem változtat rajta', /enters? ready/i.test(line) ? '369.3' : '366.2.a');
    else if (repl && kind !== 'legend' && kind !== 'bf' && (ZONE.has(ei) || ei === 12)) cell = ei === 4 ? H('újraindul', 'a lap új objektumként tér vissza: a replacement újra érvényes', '124, 365.1') : ei === 12 ? (isU ? H('a másolaton is', 'a Reflection token a lap szövegét is megkapja (Mirror Image), így a replacement a másolaton is érvényes', '446.1') : XR.copyUnit) : H('megszűnik', 'a replacement csak addig érvényes, amíg a lap a boardon van', '365.1, 368.1');
    else if (unparsed) cell = U('az elemző ezt a sort (feltételes trigger vagy replacement) próbahelyzetben nem futtatja');
    else if (kind === 'legend') cell = ei === 7 ? (/ready|exhaust/i.test(lc) ? U('a hatás a ready vagy exhausted állapotra hivatkozik') : N('a hatás nem függ attól, hogy a legend ready vagy exhausted', '415.2, 416.2')) : ei === 11 ? (/damage|\bdeal\b/i.test(lc) ? U('a hatás damage-re hivatkozik') : PRV_NO) : ei === 8 ? XR.lgCtl : XR.legend;
    else if (kind === 'bf') cell = ei === 8 ? (!/\b(?:you|your|friendly|enemy|control|controller|opponents?)\b/i.test(lc) ? N('a hatás nem a battlefield irányítójához kötött, minden játékosra ugyanúgy vonatkozik', '190.6') : U('a battlefield irányítója használja a hatást (190.6); ezt az elemző nem futtatja')) : ei === 11 ? (/damage|\bdeal\b/i.test(lc) ? U('a hatás damage-re hivatkozik') : PRV_NO) : ei === 7 ? XR.exrNo : XR.bf;
    /* a gear is not exhausted or given away by an effect (the same cells as in the Equip block); only a return to hand lets it be played again */
    /* [Weaponmaster] triggers on play, the trigger goes on the chain after the unit entered (383.4.a.2); if the unit leaves the board
       before it resolves, the Equipment stays where it is (821.1.c.5); on the board the keyword has no function (821.2) */
    /* banished and played back: the old trigger does not attach (821.1.c.5), the card played back is a new object whose play trigger
       triggers again (383.4.a.2, 821.1.c) */
    else if (kw === 'Weaponmaster' && ei === 4) cell = H('új trigger', 'a chainen lévő régi trigger nem csatol; a visszajátszott lap új objektum, a [Weaponmaster] play triggere újra triggerel, és azzal csatolhat', '821.1.c.5, 383.4.a.2, 821.1.c, 124');
    else if (kw === 'Weaponmaster' && ZONE.has(ei)) cell = H('a chainen: nem csatol', 'a play trigger a lap belépése után kerül a chainre; ha a unit közben elhagyja a boardot, az Equipment ott marad, ahol volt. A boardon a kulcsszónak nincs további szerepe', '383.4.a.2, 821.1.c.5, 821.2');
    else if (kw === 'Weaponmaster' && ei !== 11) cell = N('a [Weaponmaster] a kijátszáskor triggerel; a boardon nincs funkciója, a boardon lévő lapot érő hatás nem változtat rajta', '821.1, 821.2');
    else if (kw && PLAYKW.has(kw)) cell = ei === 11 ? PRV_NO : isG && [1, 4, 5, 6, 9, 12, 14].includes(ei) ? gearX(ei, DEP) : isG && ei === 7 ? XR.gearExh : isG && ei === 8 ? XR.gearCtl
      : N(art(kw) + kwN + ' a kijátszáskor számít' + (kw === 'Quick-Draw' && ei === 0 ? ', kézből újra kijátszva ismét érvényes' : '') + '; a boardon lévő lapot érő hatás nem változtat rajta', kw === 'Quick-Draw' ? '819.1.b, 819.1.c' : rule);
    else if (isG && [1, 4, 5, 6, 9, 12, 14].includes(ei)) cell = gearX(ei, DEP);
    else if (ZONE.has(ei) && ei !== 4) cell = H('megszűnik', kwN + ' csak a boardon érvényes; a lap elhagyja a boardot', kw ? rule + ', 365.1' : '365.1');
    else if (ei === 4) cell = H('újraindul', 'a lap új objektumként tér vissza: ' + kwN + ' újra érvényes, a korábbi állapot nélkül', '124, 365.1');
    /* "I can't move to base." (Determined Sentry): an unconditional prohibition, valid wherever the unit is (365.1); a recall is no
       Move (457, 458.3); an effect that moves it to base is negated there (359.3.e.6 EX) */
    else if ((ei === 1 || ei === 6) && !kw && /^I can't move\b/i.test(line.trim()) && !/\bwhile\b|\bhere\b/i.test(lc)) cell = ei === 1 ? N('a tiltás feltétel nélküli, a lap helyétől függetlenül érvényes; a recall nem Move, ezért a tiltás nem akadályozza, és utána is érvényes', '365.1, 457, 458.3')
      : N('a tiltás feltétel nélküli, másik battlefieldre mozgatva is érvényes; a base-be mozgató hatás mozgatása Negated', '365.1, 359.3.e.6');
    else if (ei === 1 || ei === 6) cell = !kw && /\bhere\b|\bthere\b|battlefield|\bbase\b|attack|defend|showdown|combat|move/i.test(lc) ? H('módosulhat', 'a hatás feltétele a lap helyéhez vagy a combathoz kötött; recall vagy move után a feltételt az új helyen kell nézni, így a hatás megszűnhet vagy másra vonatkozik', '365.1, 421.1')
      : kw === 'Ganking' ? U('a [Ganking] mozgáshoz kötött; ezt az elemző nem futtatja') : N(kwN + ' a lap sajátja, recall és move után is érvényes', kw ? rule + ', 365.1' : '365.1');
    else if (ei === 5) cell = /stun/i.test(lc) ? U('a hatás a stunra hivatkozik') : N('a stun ' + (kw ? 'a kulcsszót' : 'a hatást') + ' nem veszi el; a stunned unit csak combat damage-et nem oszt', '424.1.b' + (kw ? ', ' + rule : ''));
    else if (ei === 7) cell = /ready|exhaust/i.test(lc) ? U('a hatás a ready vagy exhausted állapotra hivatkozik') : N('a hatás nem függ attól, hogy a lap ready vagy exhausted', '415.2, 416.2');
    else if (ei === 8) cell = !kw && /\b(you|your|friendly|enemy|enemies|opponents?|ally|allies)\b/i.test(lc) ? H('az új irányítónak dolgozik', 'a "you", "friendly" és "enemy" ezután az új irányítóhoz igazodik', '740.1.a, 192')
      : kw ? N(kwN + ' a lap sajátja, az új irányítónál is megvan', rule) : U('a hatás és az irányító kapcsolatát az elemző nem futtatja');
    else if (ei === 9) cell = /might|\[s\]|mighty/i.test(lc) && !kw ? U('a hatás a Mightra hivatkozik') : kw ? N('a Might csökkentés ' + kwN + ' kulcsszót nem veszi el', rule) : N('a hatás nem függ a lap Mightjától', '143.2');
    else if (ei === 11) cell = /damage|\bdeal\b/i.test(lc) ? U('a hatás damage-re hivatkozik') : kw ? N('a prevent a kiosztott damage-et csökkenti, ' + kwN + ' kulcsszót nem veszi el', '438.1, ' + rule) : PRV_NO;
    else if (ei === 12) cell = isU ? H('a másolaton is', 'a Reflection token a lap szövegét is megkapja (Mirror Image), így ' + kwN + ' a másolaton is érvényes', '446.1') : XR.copyUnit;
    else if (ei === 14) cell = isU ? (/buff|might|\[s\]/i.test(lc) && !kw ? U('a hatás buffra vagy Mightra hivatkozik') : N('a buff +1 Might, ' + (kw ? 'a kulcsszót' : 'a hatást') + ' nem érinti', '427.1' + (kw ? ', ' + rule : ''))) : XR.buffUnit;
    else cell = U('nincs próba');
    rows.push([ei, ei === 10 ? (kw ? 'a kulcsszóra' : 'a folyamatos hatásra') : ei === 11 ? 'a lap damage-ére' : kind === 'legend' ? 'a legendre' : kind === 'bf' ? 'a battlefieldre' : 'a forrásra', [cell]]);
  }
  const trigLike = unparsed && !repl && !playLine && /\b(when|whenever|at the (?:start|end)|the first time)\b/i.test(line);
  const replLike = !kw && !addc && !playLine && (repl || (/\bwould\b/i.test(line) && !trigLike));
  const ch = kw ? kwChain(kw) : addc ? CH.addc : playLine ? CH.playLine : replLike ? CH.repl : trigLike ? CH.trigUnparsed : kind === 'bf' ? CH.passive.replace('amíg a lap a boardon van', 'amíg a battlefield játékban van') : kind === 'legend' ? CH.passive.replace('amíg a lap a boardon van', 'amíg a legend a Legend Zone-ban van') : CH.passive;
  return { ab: kw ? 'Kulcsszó: ' + line.replace(/\s+/g, ' ').trim() : (addc ? 'Kijátszási költség: "' : playLine ? (/\benters? ready\b/i.test(line) && !/\bcosts?\b/i.test(line) ? 'Belépéskor érvényes: "' : 'Kijátszáskor érvényes: "') : trigLike ? 'Trigger (az elemző nem bontja): "' : replLike ? 'Replacement: "' : 'Folyamatos hatás: "') + clean(line) + '"', k: 'stat', ch, rows };
}
const gearX = (ei: number, dep = false) => ei === 1 ? (dep ? XR.gearRecallDeploy : XR.gearRecall) : dep && ei === 6 ? DEPLOY_MOVE : ei === 4 ? XR.unitOnly('a banish és visszajátszás (Thrill of the Hunt, Temporal Breach, Arcane Shift, Portal Rescue)', '428.1') : ei === 5 ? XR.stunUnit : ei === 6 ? XR.gearMove : ei === 9 ? XR.gearMight : ei === 12 ? XR.copyUnit : XR.buffUnit;
let DEP = false;
const KW_TRIG: Record<string, string> = { Temporary: 'Triggered', Vision: 'Triggered', Hunt: 'Triggered', Disarm: 'Triggered', 'Quick-Draw': 'Triggered', Weaponmaster: 'Triggered', Deploy: 'Triggered' };

/* folyamatos hatás próba (Falling Star a két enemy unitra): a lap nélkül, a lappal, és a forrásra ható effekttel; ahol az eredmény
   eltér, a számolt cella felülírja a szabályból levezetettet */
const PROBE = card('Falling Star', 'A', ['b1', 'b7']);
const snap = (r: R) => r.rows.map((x: any) => String(x[1])).join(' ').match(/\d+ damage-et kap|Might \d+|\+\d+ Bonus Damage/g)?.join(', ') || '';
function probe(lg: string, x: any[], blk: Raw) {
  const r0 = run({ l: lg, s: [PROBE] }); const sp1 = { l: lg, ...(x.length ? { x } : {}), s: [PROBE] }; const r1 = run(sp1);
  if (!r0 || !r1 || illegal(r0) || illegal(r1) || unsure(r1) || snap(r0) === snap(r1)) return;
  const det = 'Falling Star próba a két enemy unitra. A lap nélkül: ' + snap(r0) + '. A lappal: ' + snap(r1) + '.';
  const E: [number, Step][] = [[0, card('Star-Crossed', 'B', ['b5', XID])], [2, card('Deathgrip', 'A', [XID, 'b0'])], [4, card('Thrill of the Hunt', 'A', [XID])], [5, card('Back Off', 'A', [XID], { from: 'facedown', loc: 'bf0' })], [9, card('Frigid Touch', 'B', [XID])]];
  for (const [ei, during] of E) {
    const sp2 = { ...sp1, ...(during.from === 'facedown' ? { d: during.n } : {}), s: [PROBE, during] }; const r2 = run(sp2);
    if (!r2 || illegal(r2) || unsure(r2)) continue;
    const gone = snap(r2) === snap(r0); const same = snap(r2) === snap(r1);
    const row = blk.rows.find((y) => y[0] === ei); if (!row) continue;
    row[2] = [same ? N(ei === 4 ? 'a visszajátszott lap új objektumként a boardon van, a hatás érvényes' : 'a hatás a próba resolve-jakor is érvényes', ei === 4 ? '365.1, 124' : '365.1', { s: sp2, l: whoWhat(during) + ' a próba chainjén. ' + det + ' Az effekttel: ' + snap(r2) + '.', v: 'P' })
      : H(gone ? 'megszűnik' : 'módosul', gone ? 'a lap a próba resolve-ja előtt elhagyta a boardot, a hatása már nem érvényes' : 'a hatás a resolve-kor más eredményt ad', '365.1', { s: sp2, l: whoWhat(during) + ' a próba chainjén. ' + det + ' Az effekttel: ' + snap(r2) + '.', v: 'P' })];
  }
}

/** a lap sorai, amelyek nem triggerek és nem activated abilityk: folyamatos hatások és kulcsszavak */
function staticLines(c: Card): [string, string | null][] {
  if (c.t === 'Spell') return [];
  const trs = triggersOf(c) as any[]; const abs = abilitiesOf(c) as any[];
  const out: [string, string | null][] = [];
  (c.txt || '').split('\n').map(stripRem).map((l: string) => l.trim()).filter(Boolean).forEach((l: string) => {
    if (trs.some((t) => t.why && l.toLowerCase().includes(String(t.why).toLowerCase().replace(/^\[|\]$/g, '')))) return;
    /* "- Each player discards 1." under "When I move to a battlefield, choose one:" (Minah Swiftfoot): a mode of that trigger (355.3), no passive ability */
    if (/^[-*\u2013\u2014]\s+\S/.test(l) && (trs.some((t) => (t.opts || []).length) || /\bchoose (?:one|two)\b/i.test(c.txt || ''))) return;
    if (abs.some((a) => (a.label && a.label !== 'Equip' && l.includes(String(a.label).slice(0, 24))) || (a.label === 'Equip' && /^\[Equip\]/.test(l)) || (a.eff && String(a.eff).length > 8 && l.includes(String(a.eff).replace(/"$/, '').slice(0, 24))))) return;
    const kws = [...l.matchAll(/\[([A-Z][A-Za-z' -]+?)(?: \d+)?\]/g)].map((m) => m[1]);
    const onlyKw = /^(?:\[[^\]]+\]\s*)+$/.test(l);
    /* "[Empower] [5]. This ability costs [3] less ..." (Baccai Sandspinner): a kulcsszó és a hozzá tartozó költségmódosító sor külön */
    const kc = /^\[(Empower|Equip)\]\s*((?:\[[^\]]+\]\s*)+)\.\s*(.+)$/.exec(l);
    if (kc) { out.push(['[' + kc[1] + ']', kc[1]]); out.push([kc[3], null]); return; }
    if (onlyKw && kws.length) { kws.filter((k) => !['Reaction', 'Action', 'A', 'C', 'T', 'E', 'S'].includes(k)).forEach((k) => out.push([l.match(new RegExp('\\[' + k + '(?: \\d+)?\\]'))![0], k])); return; }
    out.push([l, null]);
  });
  return out;
}

let CURWHY = ''; let CURCOST = ''; let CURKIND = '';
const LOCT: [RegExp, string, string][] = [[/\bWhen I conquer\b/i, 'a conquer', '383.4.c.2.a'], [/\bWhen I hold\b/i, 'a hold', '383.4.d'], [/\bWhen I (?:attack or defend|defend)\b/i, 'a támadás vagy a védekezés', '383.4.e, 383.4.f'],
  [/\bWhen I attack\b/i, 'a támadás', '383.4.e'], [/\b(?:When|The first time) I win a combat\b/i, 'a combat', '468.3.a, 468.3.c'],
  [/\bWhen I die in combat\b/i, 'a combatban halál', '740.2.c']];
/* "Chainre kerül" sor blokkonként (a felhasználó kérése, 2026-12-01): a Core Rules szerint, szabályszámmal; a kulcsszó fajtája a
   rules.json 8xx.1 mondatából ("X is a Passive Ability keyword"), így generált és a teszt ellenőrzi */
export const CH = {
  spell: 'igen: a spell kijátszáskor a chainre kerül, a resolve előtt lehet rá reagálni (328.1, 329)',
  trig: 'igen: a triggered ability a chainre kerül, a resolve előtt lehet rá reagálni (383.3)',
  playTrig: 'igen: a lap maga a finalizálás után azonnal resolve-ol, nincs rá reakció-ablak (337.2); a play trigger utána külön kerül a chainre, arra lehet reagálni (383.4.a.2)',
  ab: 'igen: az activated ability a chainre kerül, a resolve előtt lehet rá reagálni (377)',
  add: 'igen, de azonnal resolve-ol: az erőforrást adó ability a finalizálás után rögtön lefut, nem lehet rá reagálni (430.2, 337.2)',
  addc: 'nem: kiegészítő költség, a lap kijátszásának része, külön nem kerül a chainre (328.1)',
  playLine: 'nem: a kijátszásra vagy a belépésre ható passive ability, külön nem kerül a chainre (366.1, 328.1)',
  repl: 'nem: replacement effect, passive ability, a helyettesített esemény helyett történik, nem kerül a chainre (368.1, 328.1)',
  trigUnparsed: 'igen: triggered ability, amikor triggerel, a chainre kerül (383.3); az elemző ezt a sort nem bontja',
  passive: 'nem: passive ability, amíg a lap a boardon van, folyamatosan érvényes, nem kerül a chainre (365.1, 328.1)',
};
const RULES: [string, string][] = JSON.parse(readFileSync('src/generated/rules.json', 'utf8'));
export function kwChain(kw: string): string {
  const r = KW_RULE[kw] || ''; const t = (RULES.find((x) => x[0] === r) || [])[1] || ''; const k = '[' + kw + ']';
  if (kw === 'Hidden') return 'nem: az elrejtés nem nyit chaint (811.1.c.2); a facedownból kijátszott lap ezután rendesen a chainre kerül (328.1)';
  if (/Deck Constraint/i.test(t)) return 'nem: ' + art(kw) + k + ' decképítési szabály (' + r + ')';
  if (/Passive Ability and a Triggered Ability/i.test(t)) return 'részben: ' + art(kw) + k + ' passive és triggered ability kulcsszó (' + r + '); a triggered része a chainre kerül (383.3), a passive része nem (328.1)';
  if (/Triggered Ability keyword/i.test(t)) return 'igen: ' + art(kw) + k + ' triggered ability kulcsszó (' + r + '); amikor triggerel, a chainre kerül (383.3)';
  if (/Activated Ability keyword/i.test(t)) return 'igen: ' + art(kw) + k + ' activated ability kulcsszó (' + r + '); az aktiválása a chainre kerül (377)';
  if (/Passive Ability keyword/i.test(t)) return 'nem: ' + art(kw) + k + ' passive ability kulcsszó (' + r + '), folyamatosan érvényes, nem kerül a chainre (328.1)';
  if (/Optional Additional Cost keyword/i.test(t)) return 'nem: ' + art(kw) + k + ' kiegészítő költség (' + r + '), a lap kijátszásának része, külön nem kerül a chainre (328.1)';
  if (/Dependent Keyword/i.test(t)) return 'nem önállóan: ' + art(kw) + k + ' függő kulcsszó (' + r + '), a hozzá kapcsolt szöveg része';
  return 'nem: ' + art(kw) + k + ' kulcsszó (' + r + '), nem kerül a chainre (328.1)';
}
const SP_PRE: Step[] = [card('Rune Prison', 'A', ['b1']), card('Gust', 'B', ['b0'])];
/* ---------- kötegek ---------- */
function batch1(): Set<string> {
  const ws = Object.keys(JSON.parse(readFileSync('../src/data/steps/ws_01.json', 'utf8')));
  const LGS = CARDS.filter((c: Card) => c.t === 'Legend');
  const sa = LGS.filter((l: Card) => HARD_TIER[l.n]);
  const ch = (l: Card) => (l.ch || l.tg[0]) as string;
  return new Set([...LGS.map((l: Card) => l.n), ...ws, ...CARDS.filter((c: Card) => sa.some((l: Card) => c.tg.includes(ch(l))) && (c.st.includes('Champion') || c.st.includes('Signature'))).map((c: Card) => c.n)]);
}

function cardBlocks(c: Card): Raw[] {
  BF = c.t === 'Battlefield' ? c.n : ''; CUR = c.n; CARD = c; CURWHY = '';
  const lg = c.t === 'Legend' ? c.n : GEN_LG_A;
  const isUnit = c.t === 'Unit'; const isLegend = c.t === 'Legend';
  const loc = isUnit || /\[Deploy\]/.test(c.txt) ? 'bf0' : 'base';
  const xBd = isLegend || c.t === 'Battlefield' ? [] : [{ n: c.n, pl: 'A', loc }];
  const srcId = isLegend ? 'LA' : c.t === 'Battlefield' ? 'F0' : XID;
  const kind0: Obj['kind'] = isLegend ? 'legend' : c.t === 'Battlefield' ? 'bf' : isUnit ? 'unit' : c.t === 'Gear' ? 'gear' : 'spell';
  const srcObj = (id: string, k: Obj['kind'], base: boolean): Obj => ({ id, kind: k, ctrl: 'A', base, src: true, o: k === 'spell' ? 'a spellre' : k === 'legend' ? 'a legendre' : k === 'bf' ? 'a battlefieldre' : 'a forrásra' });
  const blocks: Raw[] = [];
  if (c.t === 'Spell') {
    const eff = (c.txt || '').split('\n').map(stripRem).filter(Boolean).join(' ');
    /* spellt választó lap (counter, Mystic Reversal): az ellenfél Gust spellje a chainen (te Rune Prisonnel kezdtél), erre választ */
    const spT = (tgOf(eff) || []).includes('s0'); const pre = spT ? SP_PRE : [];
    const a = blockFor(lg, [], (t) => card(c.n, 'A', t.map((x) => (x === 's0' && spT ? 's1' : x))), eff, 'spell', srcObj('s' + pre.length, 'spell', false), pre);
    if (a) blocks.push({ ...a, ab: 'Spell', ch: CH.spell });
  } else {
    (triggersOf(c) as any[]).forEach((t, ti) => {
      const isPlay = /^when you play (?:or move )?(?:me|this)\b(?! or at\b)/i.test(t.why || '') && !isLegend;
      const eff = t.modal ? t.eff + ' ' + t.opts[0] : t.eff + ' ' + (t.opts || []).join(' ');
      const pre = UG[c.n] || []; CURWHY = t.why || '';
      const a = blockFor(lg, isPlay ? [] : xBd, (tg) => (isPlay ? card(c.n, 'A', tg, { loc, ...(t.modal ? { mode: 0 } : {}), ...((c.txt || '').split('\n').some((l: string) => /^you may pay [^.]*as an additional cost/i.test(stripRem(l))) || /^as you play (?:me|this), you may pay/im.test(c.txt || '') ? { addc: true } : {}) }) : { k: 'tg', src: srcId, ti, pl: 'A', tg, ...(t.modal ? { mode: 0 } : {}) }),
        eff, isPlay ? 'play' : isLegend ? 'legend' : 'trig', isPlay ? srcObj('s' + pre.length, kind0, loc === 'base') : srcObj(srcId, kind0, loc === 'base'), pre, /^(?:Deathknell|When I die)\b/i.test(t.why || ''));
      if (a) blocks.push({ ...a, ab: 'Trigger: "' + clean(t.why || t.label) + '"', ch: isPlay && (c.t === 'Unit' || c.t === 'Gear') ? CH.playTrig : CH.trig });
    });
    (abilitiesOf(c) as any[]).forEach((ab, ai) => {
      if (ab.add) { /* az erőforrást adó ability a finalizálás után azonnal resolve-ol (430.2, 337.2): a chainen oszlop nem fordulhat elő, a felület elrejti (nc) */
        CURCOST = String(ab.cost || '');
        const f = fallback(ab.eff, isLegend ? 'legend' : 'ab', srcObj(srcId, kind0, loc === 'base'), [], false, 'az erőforrást adó ability próbáját az elemző nem futtatja');
        CURCOST = '';
        f.rows.forEach((r) => { if (r[0] === 10) r[1] = 'az abilityre'; r[2][1] = X('az erőforrást adó ability a finalizálás után azonnal resolve-ol, így a chainen nincs reakció-ablak', '430.2, 337.2'); });
        /* the header is the card's own line when exactly one line has this resource ability: the parsed label drops the timing keyword
           ("[T]: [Reaction], [Legion] - [Add] [1]", Darius, Hand of Noxus) */
        const al = (c.txt || '').split('\n').map(stripRem).filter((l: string) => /\[Add\]/.test(l) && (!ab.cost || l.includes(String(ab.cost).trim())));
        blocks.push({ ...f, ab: 'Ability: "' + clean(al.length === 1 ? al[0] : ab.label || ab.cost) + '"', ch: CH.add, nc: 1 }); return; }
      CURCOST = String(ab.cost || '');
      const a = blockFor(lg, xBd, (tg) => ({ k: 'ab', src: srcId, ai, n: c.n, pl: 'A', tg }), ab.eff, isLegend ? 'legend' : 'ab', srcObj(srcId, kind0, loc === 'base'));
      CURCOST = '';
      if (a) { a.rows.forEach((r) => { if (r[0] === 10) r[1] = 'az abilityre'; }); blocks.push({ ...a, ab: 'Ability: "' + clean(ab.label || ab.cost) + '"', ch: CH.ab }); }
    });
    let probed = false;
    if (!staticLines(c).length && !blocks.length) blocks.push(staticBlock(c, clean(c.txt || ''), null)); // csak emlékeztető szöveg (Reflection)
    staticLines(c).forEach(([l, kw]) => { const b = staticBlock(c, l, kw); if (!kw && !probed && (isUnit || c.t === 'Gear')) { probe(lg, xBd, b); probed = true; } blocks.push(b); });
  }
  return blocks;
}

const enc = (cl: Cell, D: Map<string, number>, DA: any[]) => {
  const key = JSON.stringify([cl.k, cl.r, cl.w, cl.f]); let i = D.get(key); if (i == null) { i = DA.length; DA.push([cl.k, cl.r, cl.w, cl.f]); D.set(key, i); }
  return { i, ...(cl.l ? { l: cl.l } : {}), ...(cl.e ? { e: cl.e } : {}), ...(cl.d ? { d: cl.d } : {}), ...(cl.s ? { s: cl.s } : {}) };
};

it('táblázat', () => {
  if (process.env.PACK) {
    const all: Record<string, Raw[]> = {};
    for (const b of ['1', '2', '3', '4']) { const p = 'unit/gen/mtraw_' + b + '.json'; if (existsSync(p)) Object.assign(all, JSON.parse(readFileSync(p, 'utf8'))); }
    mkdirSync('src/domain/chain/mitortenik', { recursive: true });
    for (let n = 0; n < MT_CHUNKS; n++) {
      const D = new Map<string, number>(); const DA: any[] = []; const C: Record<string, any> = {};
      Object.keys(all).filter((k) => mtChunkOf(k) === n).sort().forEach((k) => { C[k] = all[k].map((b) => ({ ab: b.ab, ...(b.k ? { k: b.k } : {}), ...(b.ch ? { ch: b.ch } : {}), ...(b.nc ? { nc: b.nc } : {}), ...(b.pb ? { pb: b.pb } : {}), ...(b.b ? { b: b.b } : {}), rows: b.rows.map(([e, o, cs]) => [e, o, cs.map((cl) => enc(cl, D, DA))]) })); });
      writeFileSync('src/domain/chain/mitortenik/mt_' + n + '.json', JSON.stringify({ D: DA, C }));
    }
    return;
  }
  const B = process.env.BATCH || '1';
  const b1 = batch1(); const inB = (c: Card) => B === '1' ? b1.has(c.n) : b1.has(c.n) ? false : B === '2' ? c.t === 'Unit' : B === '3' ? c.t === 'Gear' : c.t === 'Spell' || c.t === 'Battlefield';
  const only = process.env.ONLY ? process.env.ONLY.split('|') : null;
  const sel = CARDS.filter((c: Card) => c.txt && inB(c) && (!only || only.includes(c.n)));
  const out: Record<string, Raw[]> = {}; const EXP: Record<string, any> = {}; const stat: Record<string, number> = { cards: 0, blocks: 0, rows: 0, h: 0, n: 0, x: 0, u: 0 };
  sel.forEach((c: Card) => {
    const blocks = cardBlocks(c);
    stat.cards++; stat.blocks += blocks.length;
    blocks.forEach((b) => b.rows.forEach((r) => { stat.rows++; r[2].forEach((x) => { stat[x.k]++; }); }));
    out[c.n] = blocks.map((b) => ({ ab: b.ab, ...(b.k ? { k: b.k } : {}), ...(b.ch ? { ch: b.ch } : {}), ...(b.nc ? { nc: b.nc } : {}), ...(b.pb ? { pb: b.pb } : {}), ...(b.b ? { b: b.b } : {}), rows: b.rows.map(([e, o, cs]) => [e, o, cs.map(({ v: _v, ...rest }) => rest)] as [number, string, Cell[]]) }));
    EXP[c.n] = blocks.map((b) => ({ nm: b.nm, pk: b.pk, bs: b.bs, v: b.rows.map((r) => r[2].map((x) => (x.v ? x.k + ':' + x.v : x.k))) }));
  });
  const path = only ? genOut('only_') : 'unit/gen/mtraw_';
  writeFileSync(path + B + '.json', JSON.stringify(out));
  if (!only) writeFileSync('unit/gen/mtexpect_' + B + '.json', JSON.stringify(EXP));
  else writeFileSync(genOut('only_exp.json'), JSON.stringify(EXP));
  writeFileSync(genOut('mt_' + B + '.stat.json'), JSON.stringify({ ...stat, untracked: UNTRACKED }));
});
