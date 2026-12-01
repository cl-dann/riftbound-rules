/* "Mi történik, ha..." táblázat generátora (nem része a tesztkörnek).
   Futtatás: BATCH=1 npx vitest run --config unit/gen/vitest.config.ts unit/gen/mtgen.gen.ts
   Laponként és abilitynként minden effekttípusra három időpontban (a chainre kerülés előtt, a chainen, a resolve után) valós lapokkal
   épít helyzetet, lefuttatja az elemzőt, és a cellát az eredményből írja. Egy sor csak akkor marad, ha legalább egy cellája eltér
   attól, ahogy ugyanaz a hatás effekt nélkül futna (az alapfutástól); a többi effektről egy összesítő mondat szól.
   Kimenet: src/domain/chain/mitortenik/mt_<köteg>.json, elvárt állapotok: unit/gen/mtexpect_<köteg>.json. */
import { it } from 'vitest';
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { CARDS } from '../../src/domain/data/store';
import { analyze } from '../../src/render/html/chainReport';
import { triggersOf, abilitiesOf, phrasesTxt } from '../../src/domain/chain/parser';
import { stripRem } from '../../src/domain/chain/text';
import { HARD_TIER } from '../../src/domain/chain/hardExamples';
import { genCs, GEN_LG_A, GEN_LG_B } from '../../src/domain/chain/genScenarios';

type Card = any; type Step = any;
const XID = 'b8';
const DASH = new RegExp('\\s*[' + String.fromCharCode(0x2013, 0x2014) + ']\\s*', 'g');
const clean = (s: string) => s.replace(/\s+/g, ' ').replace(DASH, ': ').trim();
const REF = /\b(here|my|I|I'm)\b|(?<!\b(?:besides|other than|except|than) )\bme\b/;
let BF = '';
const spec = (l: string, x: any[], s: Step[], t?: 'A' | 'B') => ({ l, ...(BF ? { f: BF } : {}), ...(x.length ? { x } : {}), s, ...(t ? { t } : {}) });
const run = (sp: any) => { try { return analyze(JSON.parse(JSON.stringify(genCs(sp)))) as any; } catch { return null; } };
const illegal = (r: any) => !r || r.empty || r.rows.some((x: any) => /Nem szabályos|nem szabályos/.test(x[1]));
const unsure = (r: any) => r.rows.some((x: any) => /nincs megadva|nem követi|nem követett|feltételez/.test(x[1]));

const CANDS: Record<string, string[]> = { uf: ['b0', 'b6'], ue: ['b1', 'b7'], ub: ['b4'], gf: ['b2'], ge: ['b3'], bf: ['F0'], sp: ['s0'] };
function tgOf(eff: string): string[] | null {
  const ps = phrasesTxt(eff.replace(/\buntil\b[^.]*/gi, '')) as any[]; const out: string[] = []; const used: Record<string, number> = {}; let split = false;
  for (const p of ps) {
    if (p.split) { if (split) continue; split = true; }
    const k = p.type === 'unit' ? (p.rel === 'friendly' ? (p.base ? 'ub' : 'uf') : 'ue') : p.type === 'gear' ? (p.rel === 'friendly' ? 'gf' : 'ge') : p.type === 'perm' ? 'ue' : p.type === 'battlefield' ? 'bf' : p.type === 'spell' || p.type === 'ability' ? 'sp' : null;
    if (!k) return null;
    const i = used[k] || 0; used[k] = i + 1; out.push(CANDS[k][Math.min(i, CANDS[k].length - 1)]);
  }
  return out;
}

/* ---------- cella ---------- */
type Cell = { r: string; w: string; f: string; l?: string; s?: any; k?: number } | null;
const ST: Record<string, string> = { executed: 'végrehajtódik', ignored: 'Ignored', negated: 'Negated' };
const long = (it: any) => it.instr.filter((x: any) => !/\bcosts?\b[^.]*\b(?:less|more|reduced|increased)\b/i.test(x.t))
  .map((x: any) => '"' + clean(x.t).slice(0, 90) + '": ' + (ST[x.st] || 'nem hajtódik végre') + (x.ref ? ' (' + x.ref + ')' : '')).join('; ');
const sig = (it: any) => it ? (it.res === 'countered' ? 'C' : it.instr.map((x: any) => x.st).join(',')) : '-';
function summ(it: any, ctxRef: string, why: string): { r: string; w: string; f: string; l: string } {
  if (!it) return { r: 'nem triggerel', w: why, f: ctxRef, l: '' };
  if (it.res === 'countered') return { r: 'counterelve', w: 'semmit nem csinál, a költség nem jár vissza', f: '426.1.a, 426.1.c', l: '' };
  const st = it.instr.map((x: any) => x.st); const refs = [...new Set(it.instr.map((x: any) => x.ref).filter(Boolean).join(', ').split(/,\s*/).filter(Boolean))].join(', ');
  const l = long(it);
  if (st.every((s: string) => s === 'executed')) return { r: 'lefut', w: why, f: ctxRef, l };
  if (st.every((s: string) => s === 'ignored')) return { r: 'Ignored', w: 'egyik utasítás sem hajtható végre', f: refs || '359.3.e.6', l };
  if (st.some((s: string) => s === 'ignored')) return { r: 'részben Ignored', w: 'a forrásra vagy a célpontra épülő rész elmarad, a többi lefut', f: refs || '359.3.e.6', l };
  return { r: 'részben lefut', w: 'nem minden utasítás hajtódik végre', f: refs || '359.3.e.6', l };
}

/* ---------- effektek ---------- */
type Eff = { e: string; zone?: boolean; on: 'src' | 'tg' | 'spell'; step: (x: string, s: { own: string; tg: string[] }) => Step | null; why: string; ref: string };
const card = (n: string, pl: 'A' | 'B', tg: string[], o: any = {}) => ({ k: 'card', n, pl, from: 'hand', tg, ext: {}, ...o });
const SRC_EFF: Eff[] = [
  { e: 'return (kézbe)', zone: true, on: 'src', step: (x, s) => card('Star-Crossed', 'B', [s.own, x]), why: 'az ellenfél a Star-Crossed lappal a forrást a kezedbe küldi', ref: '359.3.f.2' },
  { e: 'move (base-be)', on: 'src', step: (x) => card('Flash', 'A', [x]), why: 'a Flash lappal a forrást a base-be mozgatod', ref: '359.3.f.2' },
  { e: 'kill', zone: true, on: 'src', step: (x) => card('Deathgrip', 'A', [x, 'b0']), why: 'a Deathgrip lappal megölöd a forrást', ref: '359.3.f.2' },
  { e: 'Might csökkentés', on: 'src', step: (x) => card('Mesmerize', 'B', [x], { mode: 1 }), why: 'az ellenfél a Mesmerize lappal -2 Mightot ad a forrásnak', ref: '359.3.f.2' },
];
const TG_EFF: Eff[] = [
  { e: 'return (a célpontra)', on: 'tg', step: (_x, s) => { const v = s.tg.find((t) => /^b[0-7]$/.test(t)); if (!v) return null; return ['b1', 'b7', 'b5'].includes(v) ? card('Retreat', 'B', [v]) : ['b0', 'b6'].includes(v) ? card('Gust', 'B', [v]) : null; }, why: 'a célpont kézbe kerül', ref: '359.3.e.6' },
  { e: 'Might csökkentés (a célpontra)', on: 'tg', step: (_x, s) => { const v = s.tg.find((t) => ['b0', 'b6'].includes(t)); return v ? card('Mesmerize', 'B', [v], { mode: 1 }) : null; }, why: 'az ellenfél -2 Mightot ad a célpontnak', ref: '359.3.f.2' },
];
const prevent: Eff = { e: 'prevent', on: 'spell', step: () => card('Unyielding Spirit', 'B', []), why: 'az ellenfél az Unyielding Spirit lappal megelőzi a spell és ability damage-et', ref: '438' };

/** Egy ability sorai. mkS(tg) a forrás-lépés; play: a play trigger (a lap a kezedből jön, a "mielőtt" oszlop nem értelmes). */
function rowsFor(lg: string, x: any[], mkS: (tg: string[]) => Step, eff: string, kind: 'trig' | 'play' | 'ab' | 'spell' | 'legend', isUnit: boolean, xid: string) {
  const tg = tgOf(eff); if (tg === null) return null;
  const S = mkS(tg);
  const base = run(spec(lg, x, [S])); if (illegal(base) || unsure(base)) return null;
  const bIt = base.items[0]; if (!bIt) return null;
  const rowsL: any[] = [];
  const effs: Eff[] = [];
  if (isUnit && kind !== 'spell') effs.push(...SRC_EFF);
  if (tg.length) effs.push(...TG_EFF);
  if (/\b(deal|damage)\b/i.test(eff) && S.n !== 'Unyielding Spirit') effs.push(prevent);
  if (kind === 'legend') {
    /* a legend nem unit: a unitra szóló return, kill és move nem választhatja */
    const s1 = spec(lg, x, [S, card('Star-Crossed', 'B', ['b1', 'LA'])]); const r1 = run(s1);
    if (r1 && illegal(r1)) {
      const cl = (t: string, f: string) => ({ r: 'nem hat', w: t, f, s: s1 });
      rowsL.push({ e: 'return, kill, move (a legendre)', c: [cl('a legend nem unit, a unitot választó hatás nem választhatja', '355.9.a.4, 355.9.b'), cl('a forrás a Legend Zone-ban marad, a rá vonatkozó adat a végrehajtáskor is elérhető', '355.9.b, 359.3.f.2'), cl('a legendet ezek a hatások később sem választhatják', '355.9.a.4, 355.9.b')] });
    }
  }
  const usedT = new Set(tg); const own = ['b1', 'b7', 'b5'].find((v) => !usedT.has(v))!;
  const rows: any[] = []; const exp: any[] = [];
  for (const E of effs) {
    const e = E.step(xid, { own, tg }); if (!e) continue;
    const name = (r: any) => r.items.find((i: any) => i.name === bIt.name);
    /* a chainen, resolve előtt */
    const s1 = spec(lg, x, [S, e]); const r1 = run(s1);
    if (illegal(r1) || unsure(r1)) continue;
    let c1 = summ(name(r1), E.ref, E.why);
    if (E.on === 'spell' && r1.rows.some((y: any) => /megelőz/i.test(y[1]))) c1 = { r: 'megelőzve', w: 'a damage-et az Unyielding Spirit megelőzi, a többi utasítás lefut', f: '438, 438.1', l: c1.l };
    else if (E.on === 'spell') continue;
    /* mielőtt a chainre kerül */
    let c0: Cell = null; let r0: any = null; let s0: any = null;
    if (kind !== 'play' && kind !== 'spell' && E.e !== 'move (base-be)') {
      s0 = spec(lg, x, [e, S]); r0 = run(s0);
      if (r0 && !unsure(r0)) {
        const gone = illegal(r0) || (kind !== 'legend' && r0.objs && r0.objs[xid] && r0.objs[xid].zone !== 'board');
        const prev0 = E.on === 'spell' && r0.rows.some((y: any) => /megelőz/i.test(y[1]));
        c0 = E.on === 'tg' && (illegal(r0) || (E.e.startsWith('return') && r0.items.some((i: any) => i.name === e.n && i.instr.length && i.instr.every((y: any) => y.st === 'executed')))) ? { r: 'nem választható', w: 'a célpont már nincs a boardon, másikat kell választani', f: '355.8, 355.9.a', s: s0 }
          : gone ? { r: kind === 'ab' || kind === 'legend' ? 'nem aktiválható' : 'nem triggerel', w: 'a forrás már nincs a boardon, a feltételét nem lehet vizsgálni', f: kind === 'ab' || kind === 'legend' ? '365.1' : '384.2', s: s0 }
          : prev0 ? { r: 'megelőzve', w: 'az Unyielding Spirit az egész körre megelőzi a spell és ability damage-et', f: '438, 438.1', s: s0 }
          : { ...summ(name(r0), E.ref, E.why), s: s0 };
        if (E.on === 'tg' && c0 && c0.r === 'lefut') c0 = null; // a kézbe került célpontot a trigger-lépés nem utasítja el: nem számolt cella
      }
    } else if (kind === 'spell' && E.on === 'tg') {
      c0 = { r: 'nem választható', w: 'a célpont már nincs a boardon, másikat kell választani', f: '355.8, 355.9.a' };
    }
    /* resolve után */
    let c2: Cell = null;
    if (E.on === 'src' || E.on === 'tg') {
      const s2 = spec(lg, x, [S, { k: 'res' }, e]); const r2 = run(s2);
      if (r2 && !illegal(r2) && !unsure(r2)) {
        const it = name(r2);
        const onSelf = E.on === 'src' && E.zone && it && it.instr.some((y: any) => y.st === 'executed' && REF.test(y.t) && /\bthis turn\b|\+\d|\[S\]|ready me|buff/i.test(y.t));
        c2 = onSelf ? { r: 'megszűnik', w: 'a forrásra adott hatás az új objektumra nem él tovább', f: '359.3.e.4', s: s2 }
          : { r: 'megmarad', w: 'ami már végrehajtódott, az nem változik', f: '340.1', s: s2 };
      }
    }
    /* eltér-e az alapfutástól */
    const differ = sig(name(r1)) !== sig(bIt) || (c2 && c2.r === 'megszűnik') || (c0 && c0.r !== 'nem triggerel' && c0.r !== 'nem aktiválható' && c0.r !== 'nem választható' && r0 && !illegal(r0) && sig(name(r0)) !== sig(bIt));
    if (!differ) continue;
    rows.push({ e: E.e, c: [c0, { ...c1, s: s1 }, c2] });
    exp.push({ e: E.e, s1: sig(name(r1)), s0: r0 && !illegal(r0) ? sig(name(r0)) : r0 ? 'ILL' : null });
  }
  return { rows: [...rowsL, ...rows], exp: [...rowsL.map((r) => ({ e: r.e, s1: 'ILL' })), ...exp] };
}

/* counter és kontrollváltás: a spellre vagy az abilityre */
function spellRows(lg: string, c: Card, tg: string[]) {
  const S = card(c.n, 'A', tg);
  const base = run(spec(lg, [], [S])); if (illegal(base) || unsure(base)) return { rows: [], exp: [] };
  const rows: any[] = []; const exp: any[] = [];
  const k = tg.some((t) => ['b1', 'b7', 'b3'].includes(t)) ? 'Not So Fast' : 'Wind Wall';
  for (const [e, resp, why, ref] of [['counter', card(k, 'B', ['s0']), 'az ellenfél a ' + k + ' lappal countereli', '426.1.a, 426.1.c'],
    ['kontrollváltás', card('Mystic Reversal', 'B', ['s0']), 'az ellenfél a Mystic Reversal lappal átveszi az irányítást', '751, 753']] as const) {
    const s1 = spec(lg, [], [S, resp]); const r1 = run(s1); if (illegal(r1) || unsure(r1)) continue;
    const it = r1.items.find((i: any) => i.name === c.n);
    const cell = e === 'counter' ? summ(it, ref, why) : { r: 'átkerül', w: 'az ellenfél irányítja, és minden választást újra megtehet', f: '751, 753', l: it ? long(it) : '' };
    if (e === 'kontrollváltás' || sig(it) === 'C') continue; // minden spellre ugyanígy hat: nem kap sort
    rows.push({ e, c: [null, { ...cell, s: s1 }, null] }); exp.push({ e, s1: sig(it) });
  }
  return { rows, exp };
}

/* ---------- folyamatos hatás és kulcsszó: próba-spell (Falling Star a két enemy unitra) a lap nélkül, a lappal, és úgy, hogy az ellenfél
   a Star-Crossed lappal a próba resolve-ja előtt kézbe küldi a lapot; a unitok Mightja és damage-e a végállapotban dönt ---------- */
const PROBE = card('Falling Star', 'A', ['b1', 'b7']);
/** az eredmény ujjlenyomata: a kiosztott damage-ek és a Might értékek a sorokból */
const snap = (r: any) => r.rows.map((x: any) => String(x[1])).join(' ').match(/\d+ damage-et kap|Might \d+|\+\d+ Bonus Damage/g)?.join(', ') || '';
function staticRows(lg: string, x: any[], isUnit: boolean, xid: string) {
  const r0 = run(spec(lg, [], [PROBE])); const sp1 = spec(lg, x, [PROBE]); const r1 = run(sp1);
  if (!r0 || !r1 || illegal(r0) || illegal(r1) || unsure(r1) || snap(r0) === snap(r1)) return null;
  const during = { r: 'érvényes', w: 'a lap a boardon van, a hatása módosítja az eredményt', f: '365.1', l: 'Falling Star próba a két enemy unitra. Nélküle: ' + snap(r0) + '. Vele: ' + snap(r1) + '.', s: sp1 };
  const rows: any[] = [];
  if (isUnit) {
    const sp2 = spec(lg, x, [PROBE, card('Star-Crossed', 'B', ['b5', xid])]); const r2 = run(sp2);
    if (r2 && !illegal(r2) && !unsure(r2)) {
      const gone = snap(r2) === snap(r0);
      rows.push({ e: 'return (kézbe)', c: [during, { r: gone ? 'megszűnik' : 'megmarad', w: gone ? 'a lap elhagyta a boardot, a hatása a resolve-kor már nem érvényes' : 'a hatás a resolve-kor is érvényes', f: '365.1', s: sp2 }, null] });
    }
  }
  return rows.length ? { rows, exp: rows.map((r) => ({ e: r.e, s1: 'SNAP' })) } : null;
}

/* ---------- kötegek ---------- */
function batch1(): Set<string> {
  const ws = Object.keys(JSON.parse(readFileSync('../src/data/steps/ws_01.json', 'utf8')));
  const LGS = CARDS.filter((c: Card) => c.t === 'Legend');
  const sa = LGS.filter((l: Card) => HARD_TIER[l.n]);
  const ch = (l: Card) => (l.ch || l.tg[0]) as string;
  return new Set([...LGS.map((l: Card) => l.n), ...ws, ...CARDS.filter((c: Card) => sa.some((l: Card) => c.tg.includes(ch(l))) && (c.st.includes('Champion') || c.st.includes('Signature'))).map((c: Card) => c.n)]);
}

it('táblázat', () => {
  const B = process.env.BATCH || '1';
  const sel = CARDS.filter((c: Card) => c.txt && (B === '1' ? batch1().has(c.n) : false));
  const out: Record<string, any> = {}; const EXP: Record<string, any> = {}; const stat = { cards: 0, rows: 0, cells: 0, f2: 0 };
  sel.forEach((c: Card) => {
    BF = '';
    const lg = c.t === 'Legend' ? c.n : GEN_LG_A;
    const isUnit = c.t === 'Unit'; const isLegend = c.t === 'Legend';
    const xBd = isLegend || c.t === 'Battlefield' ? [] : [{ n: c.n, pl: 'A', loc: isUnit || /\[Deploy\]/.test(c.txt) ? 'bf0' : 'base' }];
    const srcId = isLegend ? 'LA' : XID;
    const blocks: any[] = []; const exps: any[] = [];
    if (c.t === 'Spell') {
      const eff = (c.txt || '').split('\n').map(stripRem).filter(Boolean).join(' ');
      const tg = tgOf(eff) || [];
      const a = rowsFor(lg, [], (t) => card(c.n, 'A', t), eff, 'spell', false, XID);
      const b = spellRows(lg, c, tg);
      const rows = [...(a ? a.rows : []), ...b.rows];
      if (rows.length) { blocks.push({ ab: 'Spell', rows }); exps.push([...(a ? a.exp : []), ...b.exp]); }
    } else {
      (triggersOf(c) as any[]).forEach((t, ti) => {
        const isPlay = /^when you play (?:or move )?(?:me|this)\b/i.test(t.why || '') && !isLegend;
        const eff = t.eff + ' ' + (t.opts || []).join(' ');
        const a = rowsFor(lg, isPlay ? [] : xBd, (tg) => (isPlay ? card(c.n, 'A', tg, { loc: xBd[0]?.loc || 'base', ...(t.modal ? { mode: 0 } : {}) }) : { k: 'tg', src: srcId, ti, pl: 'A', tg, ...(t.modal ? { mode: 0 } : {}) }),
          t.modal ? t.eff + ' ' + t.opts[0] : eff, isPlay ? 'play' : isLegend ? 'legend' : 'trig', isUnit, isPlay ? 's0' : XID);
        if (a && a.rows.length) { blocks.push({ ab: 'Trigger: "' + clean(t.why || t.label) + '"', rows: a.rows }); exps.push(a.exp); }
      });
      (abilitiesOf(c) as any[]).forEach((ab, ai) => {
        if (ab.add) return;
        const a = rowsFor(lg, xBd, (tg) => ({ k: 'ab', src: srcId, ai, n: c.n, pl: 'A', tg }), ab.eff, isLegend ? 'legend' : 'ab', isUnit, XID);
        if (a && a.rows.length) { blocks.push({ ab: 'Ability: "' + clean(ab.label || ab.cost) + '"', rows: a.rows }); exps.push(a.exp); }
      });
    }
    if (c.t !== 'Spell' && !isLegend) { const st = staticRows(lg, xBd, isUnit, XID); if (st) { blocks.push({ ab: 'Folyamatos hatás', k: 'stat', rows: st.rows }); exps.push(st.exp); } }
    stat.cards++;
    blocks.forEach((b) => b.rows.forEach((r: any) => { stat.rows++; r.c.forEach((x: any) => { if (x) stat.cells++; }); }));
    out[c.n] = blocks; EXP[c.n] = exps;
  });
  mkdirSync('src/domain/chain/mitortenik', { recursive: true });
  writeFileSync('src/domain/chain/mitortenik/mt_' + B + '.json', JSON.stringify(out));
  writeFileSync('unit/gen/mtexpect_' + B + '.json', JSON.stringify(EXP));
  writeFileSync('/tmp/syn/mt_' + B + '.stat.json', JSON.stringify(stat));
});
