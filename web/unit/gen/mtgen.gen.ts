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
let BF = ''; let CUR = '';
const spec = (l: string, x: any[], s: Step[], t?: 'A' | 'B') => { const fd = s.find((y: any) => y && y.from === 'facedown'); return { l, ...(BF ? { f: BF } : {}), ...(fd ? { d: fd.n } : {}), ...(x.length ? { x } : {}), s, ...(t ? { t } : {}) }; };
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
    /* "with N [S] or less" (N < 3): a Recruit (1 Might) a célpont */
    const low = p.maxM != null ? +p.maxM < 3 : /\b[0-2] \[S\] or less\b/i.test(eff);
    const L = low && (k === 'ue' || k === 'uf') ? [k === 'ue' ? 'b7' : 'b6'] : CANDS[k];
    const i = used[k] || 0; used[k] = i + 1; out.push(L[Math.min(i, L.length - 1)]);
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

/* ---------- effektek ----------
   Egy effekt egy objektumra hat, amelytől a lap hatása függ: a forrásra vagy a lap egy célpontjára (a sor címe mondja meg, melyikre).
   Mindegyik valós lap, a pálya: b0 Shipyard Skulker (A, bf0), b1 Shipyard Skulker (B, bf0), b2 Doran's Ring (A), b3 Doran's Ring (B),
   b4 Vanguard Sergeant (A, base), b5 Vanguard Sergeant (B, bf0), b6 Recruit (A, bf0), b7 Recruit (B, bf0), b8 a vizsgált lap.
   must: a sor akkor is megjelenik, ha a lap hatása ugyanúgy fut (return, kill, banish a forrásra és a célpontra; a felhasználó kérése). */
type Eff = { e: string; on: 'src' | 'tg' | 'spell'; must?: boolean; step: (v: string, t: 0 | 1 | 2) => Step | null; ref: string; zone?: boolean };
const card = (n: string, pl: 'A' | 'B', tg: string[], o: any = {}) => ({ k: 'card', n, pl, from: 'hand', tg, ext: {}, ...o });
const CTRL: Record<string, 'A' | 'B'> = { s0: 'A', b0: 'A', b1: 'B', b2: 'A', b3: 'B', b4: 'A', b5: 'B', b6: 'A', b7: 'B', b8: 'A' };
const opp = (p: 'A' | 'B') => (p === 'A' ? 'B' : 'A');
/** egy másik friendly unit a Deathgrip második célpontjához */
const mate = (v: string) => (CTRL[v] === 'A' ? ['b0', 'b6', 'b4'] : ['b5', 'b7', 'b1']).find((x) => x !== v)!;
const AT_BF = new Set(['b0', 'b1', 'b5', 'b6', 'b7', 'b8', 's0']);
/* Időzítés (t): 0 = a chainre kerülés előtt, 2 = a resolve után. Ilyenkor nincs chain (Neutral Open), csak a soron lévő játékos
   (te, A) játszhat ki lapot (310.1.a), ezért a te lapod hat. 1 = a chainen: Reaction lappal bárki válaszolhat (309.1.a). */
function unitEffs(rel: string, on: 'src' | 'tg'): Eff[] {
  const own = (v: string) => CTRL[v] === 'A';
  return [
    { e: 'Return (' + rel + ')', on, must: true, zone: true, ref: '359.3.f.2',
      step: (v, t) => t === 1 ? (v === 'b8' ? card('Star-Crossed', 'B', ['b5', v]) : own(v) && AT_BF.has(v) ? card('Gust', 'B', [v]) : card('Retreat', CTRL[v], [v]))
        : own(v) ? card('Retreat', 'A', [v]) : card('Star-Crossed', 'A', ['b4', v]) },
    { e: 'Kill (' + rel + ')', on, must: true, zone: true, ref: '359.3.f.2',
      step: (v, t) => t === 1 || own(v) ? card('Deathgrip', CTRL[v], [v, mate(v)]) : card('Hidden Blade', 'A', [v]) },
    /* végleges banish sor nincs: az egyetlen ilyen lap, a Burn Away ("a unit with 3 [S] or less or a gear") Action sebességű, és az elemző a
       "unit ... or a gear" választást két kötelező célpontnak olvassa, így nem futtatható (lásd HANDOFF) */
    /* banish és visszajátszás új objektumként (359.3.e.4) */
    { e: 'Banish és visszajátszás (' + rel + ', Thrill of the Hunt vagy Temporal Breach)', on, must: true, zone: true, ref: '359.3.f.2',
      step: (v, t) => t === 1 || own(v) ? card('Thrill of the Hunt', CTRL[v], [v]) : card('Temporal Breach', 'A', [v]) },
    { e: 'Move (' + rel + ', a base-be)', on, ref: '359.3.f.2', step: (v, t) => (t !== 0 && own(v) && AT_BF.has(v) ? card('Flash', 'A', [v]) : null) },
    { e: 'Might csökkentés (' + rel + ')', on, ref: '359.3.f.2', step: (v, t) => t === 1 ? card('Mesmerize', opp(CTRL[v]), [v], { mode: 1 }) : own(v) ? null : card('Mesmerize', 'A', [v], { mode: 1 }) },
    /* a chainen: a Back Off facedownból (Hidden, 811.1.d.2: csak az ottani unitra) */
    { e: 'Stun (' + rel + ')', on, ref: '424', step: (v, t) => (t === 1 ? (AT_BF.has(v) ? card('Back Off', 'A', [v], { from: 'facedown', loc: 'bf0' }) : null) : card('Rune Prison', 'A', [v])) },
  ];
}
/** gearre ható effekt: Reaction sebességű gear-eltávolítás nincs a kártyakészletben (a teszt ellenőrzi), a chainen nem jöhet */
const gearEffs = (rel: string, on: 'src' | 'tg'): Eff[] => [{ e: 'Kill (' + rel + ')', on, must: true, zone: true, ref: '359.3.f.2', step: (v, t) => (t === 1 ? null : card("An Offer You Can't Refuse", 'A', [v])) },];
/** ki és mivel: a cella részletes magyarázatához */
const whoWhat = (e: Step) => (e.pl === 'A' ? 'Te' : 'Az ellenfél') + ' a ' + e.n + ' lappal' + (e.mode === 1 ? ' (-2 Might mód)' : '');
const NOCH_W: Record<string, string> = { Stun: 'a chainen stun csak facedownból jöhet (Back Off), és csak az ottani unitra', Kill: 'Reaction sebességű, geart eltávolító lap vagy ability nincs a kártyakészletben; a chainen csak egy másik lap triggere teheti meg (lásd a forgatókönyveket)', Banish: 'végleg banishelő Reaction vagy facedown lap nincs a kártyakészletben, a chainen nem jöhet', 'Might csökkentés': 'a saját unitodra -Might hatású saját lap nincs, és a chainen kívül az ellenfél nem játszhat ki lapot (310.1.a)', Move: 'a chainre kerülés előtt elmozdított forrás vagy célpont más helyzet, nem ugyanaz a hatás' };
const prevent: Eff = { e: 'Prevent', on: 'spell', step: (_v, t) => (t === 2 ? null : card('Unyielding Spirit', t === 1 ? 'B' : 'A', [])), ref: '438' };
const NOCH = (w: string, f = '309.1.a, 813.1.c.1'): Cell => ({ r: 'nem fordulhat elő', w, f });
/** A lap a választott geart unittá teszi (178.1.a.1): a gear egy korábbi választásból már unit gear (a pre lépések), így unitként
    választható effektek is hatnak rá. Orianna, Lady of Clockwork: "until you choose another gear with me", ugyanaz a gear újra választható. */
const UG: Record<string, Step[]> = { 'Orianna, Lady of Clockwork': [{ k: 'tg', src: 'LA', ti: 0, pl: 'A', tg: ['b2'] }, { k: 'res' }] };
const ROLE = ['az 1. célpontra', 'a 2. célpontra', 'a 3. célpontra', 'a 4. célpontra'];

/** Egy ability sorai. mkS(tg) a forrás-lépés; play: a play trigger (a lap a kezedből jön, a "mielőtt" oszlop nem értelmes). */
const UNTRACKED: string[] = [];
function rowsFor(lg: string, x: any[], mkS: (tg: string[]) => Step, eff: string, kind: 'trig' | 'play' | 'ab' | 'spell' | 'legend', isUnit: boolean, xid: string, pre: Step[] = [], death = false) {
  const tg = tgOf(eff); if (tg === null) return null;
  const S = mkS(tg);
  const base = run(spec(lg, x, [...pre, S])); if (illegal(base) || unsure(base)) return null;
  /* a lap saját eleme: az első (reflexív trigger és újrakijátszás később jön); a pre lépéseknél az utolsó */
  const pick = (a: any[]) => (pre.length ? a[a.length - 1] : a[0]);
  const bIt = pick(base.items.filter((i: any) => i.name.startsWith(CUR))); if (!bIt) return null;
  const rowsL: any[] = [];
  const effs: { E: Eff; v: string }[] = [];
  const isGear = !isUnit && kind !== 'legend' && kind !== 'spell' && kind !== 'play' && xid !== 'F0';
  if (isUnit && kind !== 'spell') unitEffs('a forrásra', 'src').forEach((E) => effs.push({ E, v: xid }));
  if (!isUnit && kind === 'play' && xid === 's0') gearEffs('a forrásra', 'src').forEach((E) => effs.push({ E, v: xid }));
  if (isGear) gearEffs('a forrásra', 'src').forEach((E) => effs.push({ E, v: xid }));
  tg.forEach((v, i) => {
    const rel = tg.length > 1 ? (ROLE[i] || 'a(z) ' + (i + 1) + '. célpontra') : 'a célpontra';
    if (/^b[014567]$/.test(v)) unitEffs(rel.replace('célpontra', 'célpont unitra'), 'tg').forEach((E) => effs.push({ E, v }));
    else if (/^b[23]$/.test(v) && UG[CUR]) unitEffs('a választott gearre (unit gear)', 'tg').forEach((E) => effs.push({ E, v }));
    else if (/^b[23]$/.test(v)) gearEffs(rel.replace('célpontra', 'választott gearre'), 'tg').forEach((E) => effs.push({ E, v }));
  });
  if (/\b(deal|damage)\b/i.test(eff) && S.n !== 'Unyielding Spirit') effs.push({ E: prevent, v: 'b8' });
  const rows: any[] = []; const exp: any[] = [];
  const name = (r: any) => pick(r.items.filter((i: any) => i.name === bIt.name));
  const lefutW = (on: string) => (on === 'src' ? 'nem hivatkozik a forrásra, ezért lefut' : on === 'tg' ? 'a célpont a resolve-kor is legális' : 'a hatás nem érinti');
  const lefutF = (on: string, ref: string) => (on === 'tg' ? '359.3.e.5, 359.3.e.6' : ref);
  const det = (e: Step, c: any) => ({ ...c, l: whoWhat(e) + '. ' + (c.l || '') });
  for (const { E, v } of effs) {
    const key = E.e.split(' (')[0];
    const e0 = E.step(v, 0), e1 = E.step(v, 1), e2 = E.step(v, 2);
    if (!e0 && !e1 && !e2) continue;
    if ([e0, e1, e2].some((y) => y && y.n === CUR)) continue; // önmagára válaszoló azonos nevű lap: a két elem nem különíthető el
    let c0: Cell = null; let c1: Cell = null; let c2: Cell = null; let r0: any = null; let r1: any = null;
    const srcOff = E.on === 'src' && kind === 'spell';
    if (srcOff) continue;
    if (death && E.on === 'src' && !E.zone) continue;
    if (death && E.on === 'src') {
      /* halálra triggerelő ability: a kiváltó esemény maga a halál; a chainen és utána a forrás már a trashben van (808.1.d.2) */
      if (!e0) continue; const s0 = spec(lg, x, [...pre, e0]); r0 = run(s0); if (!r0 || unsure(r0)) continue;
      const fired = r0.items.some((i: any) => i.name.startsWith(CUR));
      c0 = { r: fired ? 'triggerel' : 'nem triggerel', w: fired ? 'a forrás meghal, ez maga a kiváltó esemény' : 'a forrás nem hal meg, csak elhagyja a boardot', f: fired ? '808.1.d, 808.1.d.2' : E.e.startsWith('Banish') ? '808.1.d, 428.2.a' : '808.1.d', s: s0, l: whoWhat(e0) + '.' };
      const nc = NOCH('a trigger akkor kerül a chainre, amikor a forrás már a trashben van', '808.1.d.2');
      rows.push({ e: E.e, c: [c0, nc, nc] }); exp.push({ e: E.e, s1: 'NA', s0: null }); continue;
    }
    /* a chainen, resolve előtt */
    let s1: any = null;
    if (!e1) c1 = E.on === 'spell' ? null : NOCH(NOCH_W[key] || 'nincs ilyen Reaction lap');
    else {
      s1 = spec(lg, x, [...pre, S, e1]); r1 = run(s1);
      if (illegal(r1) || unsure(r1)) r1 = null;
      else {
        const it = name(r1); c1 = det(e1, { ...summ(it, lefutF(E.on, E.ref), lefutW(E.on)), s: s1 });
        if (E.on === 'spell') { if (r1.rows.some((y: any) => /megelőz/i.test(y[1]))) c1 = det(e1, { r: 'megelőzve', w: 'a damage-et az Unyielding Spirit megelőzi, a többi utasítás lefut', f: '438, 438.1', l: c1!.l, s: s1 }); else c1 = null; }
        /* a célpont elhagyta a boardot, de az elemző a hatást mégis végrehajtja: ezt a cellát nem írjuk (nem számolt) */
        if (E.on === 'tg' && E.zone && it && it.instr.every((y: any) => y.st === 'executed') && r1.objs[v] && r1.objs[v].zone !== 'board') { c1 = { r: 'nem számolt', w: 'az elemző ezt a választást nem követi célpontként', f: '355.7' }; UNTRACKED.push(CUR + ' / ' + E.e); }
      }
    }
    /* mielőtt a chainre kerül */
    /* play trigger: a lap a kezedben van, a forrásra a kijátszás előtt nem hathat effekt */
    if (e0 && !E.e.startsWith('Move') && !(kind === 'play' && E.on === 'src')) {
      const s0 = spec(lg, x, [...pre, e0, { k: 'res' }, S]); r0 = run(s0);
      const rp = run(spec(lg, x, [...pre, e0, { k: 'res' }])); /* az effekt után, a lap hatása előtt */
      const offB = (id: string) => !!rp && !!rp.objs && !!rp.objs[id] && rp.objs[id].zone !== 'board';
      if (r0 && rp && !unsure(r0)) {
        const gone = E.on === 'src' && kind !== 'legend' && offB(xid);
        const ill = illegal(r0); const why0 = ill ? (r0.rows.find((y: any) => /Nem szabályos/.test(y[1]))?.[1] || '') : '';
        if (E.on === 'tg' && offB(v)) c0 = { r: 'nem választható', w: 'a célpont már nincs a boardon, másikat kell választani', f: '355.8, 355.9.a', s: s0 };
        else if (gone) c0 = E.e.startsWith('Banish') ? { r: 'új objektum', w: 'a visszajátszott lap új objektum; ' + (kind === 'ab' ? 'az abilityje újra aktiválható, ha a költsége fizethető' : 'a triggere csak új kiváltó esemény után triggerel'), f: '124, 359.3.e.4', s: s0 }
          : { r: kind === 'ab' ? 'nem aktiválható' : 'nem triggerel', w: 'a forrás már nincs a boardon', f: kind === 'ab' ? '380' : '384.2', s: s0 };
        else if (ill && /Költség|költség|Energy|Power|rune/i.test(why0)) c0 = null; // a próba költsége miatt nem szabályos: nem számolt
        else if (ill) c0 = { r: kind === 'ab' ? 'nem aktiválható' : kind === 'spell' || kind === 'play' ? 'nem játszható ki így' : 'nem triggerel', w: why0.replace(/^.*?\? /, '').replace(/\. Kimarad\.?$/, '').slice(0, 140), f: '358', s: s0 };
        else if (E.on === 'spell' && r0.rows.some((y: any) => /megelőz/i.test(y[1]))) c0 = { r: 'megelőzve', w: 'az Unyielding Spirit az egész körre megelőzi a spell és ability damage-et', f: '438, 438.1', s: s0 };
        else if (E.on === 'spell') c0 = null;
        else c0 = { ...summ(name(r0), lefutF(E.on, E.ref), lefutW(E.on)), s: s0 };
        if (c0) c0 = det(e0, c0);
      }
    }
    /* resolve után */
    if (E.on !== 'spell') {
      if (!e2) c2 = NOCH(NOCH_W[key] || 'nincs ilyen lap', '310.1.a');
      else {
        const s2 = spec(lg, x, [...pre, S, { k: 'res' }, e2]); const r2 = run(s2);
        if (r2 && !illegal(r2) && !unsure(r2)) {
          /* a lap hatása nyomot hagyott-e az objektumon (Might módosítás, buff, stun, keyword, unit gear, csatolás; a célponton a ready állapot is) */
          const o = base.objs[v]; const touched = !!o && !!((o.mods || []).length || o.bu || o.st || (o.kws || []).length || o.ug || o.on || (v !== xid && o.ex) || Object.values(base.objs).some((g: any) => g.on === v && g.zone === 'board'));
          const eq = Object.keys(base.objs).find((k) => base.objs[k].on === v && base.objs[k].zone === 'board');
          if (E.zone && eq && r2.objs[eq] && r2.objs[eq].zone === 'board' && !r2.objs[eq].on) { c2 = det(e2, { r: 'leválik', w: 'a felszerelés leválik és a boardon marad, a Might bónusza megszűnik', f: '719.5, 436.4.b, 436.1.e', s: s2 }); }
          else c2 = det(e2, E.zone && touched ? { r: 'megszűnik', w: 'ami a lap hatásából rajta volt, elvész: a zónát váltó lap új objektum', f: '124', s: s2 }
            : { r: 'megmarad', w: 'a resolve lezárult, a végrehajtott utasítás nem vonódik vissza; az időtartamos hatás a saját időtartamáig tart', f: '340.1, 433.1.a', s: s2 });
        } else if (base.objs[v] && base.objs[v].zone !== 'board') c2 = { r: 'nem fordulhat elő', w: 'a lap hatására már nincs a boardon, így nem választható', f: '355.9.a' };
      }
    }
    if (!c0 && (!c1 || c1.r === 'nem fordulhat elő') && (!c2 || c2.r === 'nem fordulhat elő')) continue;
    /* eltér-e a szöveg nélküli laptól: a lap saját hatását érinti, vagy kötelező sor */
    const sig1 = r1 ? sig(name(r1)) : null;
    /* a lap saját hatását érinti: nem triggerel, nem választható, megszűnik, vagy az utasítások állapota eltér az alapfutástól */
    const sig0 = r0 && !illegal(r0) && c0 && !['nem választható', 'nem triggerel', 'nem aktiválható', 'új objektum'].includes(c0.r) ? sig(name(r0)) : null;
    const own0 = !!c0 && (sig0 === null ? c0.r !== 'lefut' : sig0 !== sig(bIt));
    const own1 = sig1 !== null && sig1 !== sig(bIt);
    if (!(E.must || own0 || own1 || (c2 && c2.r === 'megszűnik'))) continue;
    rows.push({ e: E.e, c: [c0, c1, c2] });
    exp.push({ e: E.e, s1: sig1 ?? 'NA', s0: r0 && !illegal(r0) ? sig(name(r0)) : r0 ? 'ILL' : null });
  }
  return { rows: [...rowsL, ...rows], exp: [...rowsL.map((r) => ({ e: r.e, s1: 'ILL' })), ...exp] };
}

/** Legend: a unitot választó return, kill és banish nem választhatja (a próba: Star-Crossed a legendre, az elemző elutasítja). */
function legendRows(lg: string) {
  const s1 = spec(lg, [], [card('Star-Crossed', 'B', ['b1', 'LA'])]); const r1 = run(s1);
  if (!r1 || !illegal(r1)) return null;
  const cl = (t: string, f: string) => ({ r: 'nem hat', w: t, f, s: s1 });
  return { rows: [{ e: 'Return, kill, banish (a legendre)', c: [cl('a legend nem unit, a unitot választó hatás nem választhatja', '355.9.a.4, 355.9.b'), cl('a forrás a Legend Zone-ban marad, a rá vonatkozó adat a végrehajtáskor is elérhető', '355.9.b, 359.3.f.2'), cl('a legendet ezek a hatások később sem választhatják', '355.9.a.4, 355.9.b')] }], exp: [{ e: 'Return, kill, banish (a legendre)', s1: 'ILL' }] };
}

/* counter és kontrollváltás: a spellre (minden spellnél saját sor, mert a lap saját hatását érinti) */
function spellRows(lg: string, c: Card, tg: string[]) {
  const S = card(c.n, 'A', tg);
  const base = run(spec(lg, [], [S])); if (illegal(base) || unsure(base)) return { rows: [], exp: [] };
  const rows: any[] = []; const exp: any[] = [];
  const k = tg.some((t) => ['b1', 'b7', 'b5', 'b3'].includes(t)) ? 'Not So Fast' : 'Wind Wall';
  for (const [e, resp, why, ref] of [['Counter', card(k, 'B', ['s0']), 'az ellenfél a ' + k + ' lappal countereli', '426.1.a, 426.1.c'],
    ['Kontrollváltás', card('Mystic Reversal', 'B', ['s0']), 'az ellenfél a Mystic Reversal lappal átveszi az irányítást', '751, 753']] as const) {
    const s1 = spec(lg, [], [S, resp]); const r1 = run(s1); if (illegal(r1) || unsure(r1)) continue;
    const it = r1.items.find((i: any) => i.name === c.n);
    const cell = e === 'Counter' ? summ(it, ref, why) : { r: 'átkerül', w: 'az ellenfél irányítja, és minden választást újra megtehet', f: '751, 753', l: it ? long(it) : '' };
    rows.push({ e, c: [null, { ...cell, s: s1 }, null] }); exp.push({ e, s1: e === 'Counter' ? sig(it) : 'NA' });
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
  const det = 'Falling Star próba a két enemy unitra. A lap nélkül: ' + snap(r0) + '. A lappal: ' + snap(r1) + '.';
  const rows: any[] = [{ e: 'Nincs effekt (a lap a boardon)', c: [{ r: 'érvényes', w: 'a lap hatása módosítja az eredményt', f: '365.1', l: det, s: sp1 }, null] }];
  if (isUnit) {
    /* "A hatás közben": az effekt a próba chainjén történik; "A hatás megszűnése": a próba resolve-ja után, a lap már nem hat */
    const E: [string, Step, Step | null][] = [['Return (a forrásra)', card('Star-Crossed', 'B', ['b5', xid]), card('Retreat', 'A', [xid])],
      ['Kill (a forrásra)', card('Deathgrip', 'A', [xid, 'b0']), card('Deathgrip', 'A', [xid, 'b0'])],
      ['Banish és visszajátszás (a forrásra, Thrill of the Hunt)', card('Thrill of the Hunt', 'A', [xid]), card('Thrill of the Hunt', 'A', [xid])],
      ['Stun (a forrásra)', card('Back Off', 'A', [xid], { from: 'facedown', loc: 'bf0' }), null],
      ['Might csökkentés (a forrásra)', card('Mesmerize', 'B', [xid], { mode: 1 }), null]];
    for (const [e, during, after] of E) {
      const sp2 = spec(lg, x, [PROBE, during]); const r2 = run(sp2);
      if (!r2 || illegal(r2) || unsure(r2)) continue;
      const gone = snap(r2) === snap(r0); const same = snap(r2) === snap(r1);
      const c0 = { r: gone ? 'megszűnik' : same ? 'érvényes marad' : 'módosul', w: gone ? 'a lap a próba resolve-ja előtt elhagyta a boardot, a hatása már nem érvényes' : same ? (/^Banish/.test(e) ? 'a visszajátszott lap új objektumként a boardon van, a hatása érvényes' : 'a hatás a resolve-kor is érvényes') : 'a hatás a resolve-kor más eredményt ad', f: /^Banish/.test(e) && same ? '365.1, 124' : '365.1', l: whoWhat(during) + '. ' + det + ' Az effekttel: ' + snap(r2) + '.', s: sp2 };
      let c1: Cell = null;
      if (after) { const sp3 = spec(lg, x, [PROBE, { k: 'res' }, after]); const r3 = run(sp3); const rp = /^Banish/.test(e);
        if (r3 && !illegal(r3) && !unsure(r3)) c1 = { r: snap(r3) === snap(r1) ? 'megmarad' : 'módosul', w: rp ? 'a már kiosztott damage a unitokon marad; a visszajátszott lap új objektumként újra hat' : 'a már kiosztott damage a unitokon marad; a következő hatásra a lap már nem hat', f: rp ? '142.2, 142.3, 124' : '142.2, 142.3, 365.1', l: whoWhat(after) + '.', s: sp3 }; }
      rows.push({ e, c: [c0, c1] });
    }
  }
  return { rows, exp: rows.map((r) => ({ e: r.e, s1: 'NA' })) };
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
  const b1 = batch1(); const inB = (c: Card) => B === '1' ? b1.has(c.n) : b1.has(c.n) ? false : B === '2' ? c.t === 'Unit' : B === '3' ? c.t === 'Gear' : c.t === 'Spell' || c.t === 'Battlefield';
  const sel = CARDS.filter((c: Card) => c.txt && inB(c));
  const out: Record<string, any> = {}; const EXP: Record<string, any> = {}; const stat = { cards: 0, rows: 0, cells: 0, f2: 0 };
  sel.forEach((c: Card) => {
    BF = c.t === 'Battlefield' ? c.n : ''; CUR = c.n;
    const lg = c.t === 'Legend' ? c.n : GEN_LG_A;
    const isUnit = c.t === 'Unit'; const isLegend = c.t === 'Legend';
    const xBd = isLegend || c.t === 'Battlefield' ? [] : [{ n: c.n, pl: 'A', loc: isUnit || /\[Deploy\]/.test(c.txt) ? 'bf0' : 'base' }];
    const srcId = isLegend ? 'LA' : c.t === 'Battlefield' ? 'F0' : XID;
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
        const isPlay = /^when you play (?:or move )?(?:me|this)\b(?! or at\b)/i.test(t.why || '') && !isLegend; // "When you play me or at the start of ...": a boardon is triggerel
        const eff = t.eff + ' ' + (t.opts || []).join(' ');
        const a = rowsFor(lg, isPlay ? [] : xBd, (tg) => (isPlay ? card(c.n, 'A', tg, { loc: xBd[0]?.loc || 'base', ...(t.modal ? { mode: 0 } : {}) }) : { k: 'tg', src: srcId, ti, pl: 'A', tg, ...(t.modal ? { mode: 0 } : {}) }),
          t.modal ? t.eff + ' ' + t.opts[0] : eff, isPlay ? 'play' : isLegend ? 'legend' : 'trig', isUnit, isPlay ? 's0' : srcId === 'F0' ? 'F0' : XID, UG[c.n] || [], /^(?:Deathknell|When I die)\b/i.test(t.why || ''));
        if (a && a.rows.length) { blocks.push({ ab: 'Trigger: "' + clean(t.why || t.label) + '"', rows: a.rows }); exps.push(a.exp); }
      });
      (abilitiesOf(c) as any[]).forEach((ab, ai) => {
        if (ab.add) return;
        const a = rowsFor(lg, xBd, (tg) => ({ k: 'ab', src: srcId, ai, n: c.n, pl: 'A', tg }), ab.eff, isLegend ? 'legend' : 'ab', isUnit, srcId === 'F0' ? 'F0' : XID);
        if (a && a.rows.length) { blocks.push({ ab: 'Ability: "' + clean(ab.label || ab.cost) + '"', rows: a.rows }); exps.push(a.exp); }
      });
    }
    if (isLegend && blocks.length + (triggersOf(c) as any[]).length + (abilitiesOf(c) as any[]).length) { const L = legendRows(lg); if (L) { blocks.unshift({ ab: 'Legend', rows: L.rows }); exps.unshift(L.exp); } }
    if (c.t !== 'Spell' && !isLegend && c.t !== 'Battlefield') { const st = staticRows(lg, xBd, isUnit, XID); if (st) { blocks.push({ ab: 'Folyamatos hatás', k: 'stat', rows: st.rows }); exps.push(st.exp); } }
    stat.cards++;
    blocks.forEach((b) => b.rows.forEach((r: any) => { stat.rows++; r.c.forEach((x: any) => { if (x) stat.cells++; }); }));
    out[c.n] = blocks; EXP[c.n] = exps;
  });
  mkdirSync('src/domain/chain/mitortenik', { recursive: true });
  writeFileSync('src/domain/chain/mitortenik/mt_' + B + '.json', JSON.stringify(out));
  writeFileSync('unit/gen/mtexpect_' + B + '.json', JSON.stringify(EXP));
  writeFileSync('/tmp/syn/mt_' + B + '.stat.json', JSON.stringify({ ...stat, untracked: UNTRACKED }));
});
