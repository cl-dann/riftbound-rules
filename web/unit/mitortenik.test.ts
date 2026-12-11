/* "Mi történik, ha..." táblázat (src/domain/chain/mitortenik/mt_*.json, generátor: unit/gen/mtgen.gen.ts): minden lapon minden
   abilitynél mind a 15 effekt rögzített sorrendben, minden cellában eredmény (hat, nem hat, nem fordulhat elő, nem számolt), létező
   szabályszám, kötőjel nélküli szöveg; a "nem fordulhat elő" okok a kártyakészletre igazak; a számolt cellák helyzetét az elemző újra
   lefuttatja, és ugyanazt az utasítás-állapotot adja, amit a generátor rögzített (unit/gen/mtexpect_*.json). */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { CARDS, RULES, findCard } from '../src/domain/data/store';
import { analyze } from '../src/render/html/chainReport';
import { genCs } from '../src/domain/chain/genScenarios';
import { MT_CHUNKS, MT_EFF, mtChunkOf, mtDecode } from '../src/domain/chain/mtTable';
import type { MtChunk, MtBlock } from '../src/domain/chain/mtTable';

const ids = new Set(RULES.map((r) => r[0]));
const DASH = new RegExp('[' + String.fromCharCode(0x2013, 0x2014) + ']');
const CH: MtChunk[] = Array.from({ length: MT_CHUNKS }, (_, n) => JSON.parse(readFileSync('src/domain/chain/mitortenik/mt_' + n + '.json', 'utf8')));
const NAMES = CH.flatMap((c) => Object.keys(c.C));
const T: Record<string, MtBlock[]> = Object.fromEntries(NAMES.map((n) => [n, mtDecode(CH[mtChunkOf(n)], n)!]));
const EXP: Record<string, { nm?: string; pk?: number; v: string[][] }[]> = Object.assign({}, ...[1, 2, 3, 4].map((b) => JSON.parse(readFileSync('unit/gen/mtexpect_' + b + '.json', 'utf8'))));
const sig = (it: any) => (it ? (it.res === 'countered' ? 'C' : it.instr.map((x: any) => x.st).join(',')) : '-');

/* a lap szövegének sorai (emlékeztető nélkül); "fast": a chainen kijátszható ([Reaction] spell vagy ability, [Hidden] spell facedownból) */
const lines = (c: { txt?: string | null }) => (c.txt || '').replace(/\([^)]*\)/g, '').split('\n').map((l) => l.trim()).filter(Boolean);
const ALL = CARDS.flatMap((c) => lines(c).map((l) => ({ n: c.n, l })));
const FAST = CARDS.flatMap((c) => { const L = lines(c); const t = L.join('\n');
  return (c.t === 'Spell' && /\[(Reaction|Hidden)\]/.test(t) ? L : L.filter((l) => /\[Reaction\]\[>\]/.test(l))).map((l) => ({ n: c.n, l, hid: /\[Hidden\]/.test(t) })); });
const names = (a: { n: string }[]) => [...new Set(a.map((x) => x.n))].sort();

/** a "nem fordulhat elő" okok és az ellenőrzésük a kártyakészleten (új ok csak ellenőrzéssel kerülhet be) */
const XCHECK: [RegExp, () => void][] = [
  [/geart kézbe visszavevő Reaction|geart megölő Reaction|geart végleg banishelő Reaction/, () => expect(FAST.filter((x) => /\b(kill|return|banish)\b[^.]*\bgears?\b/i.test(x.l) && !/from your trash/i.test(x.l))).toEqual([])],
  [/^végleg banishelő Reaction/, () => expect(names(FAST.filter((x) => /\bbanish\b/i.test(x.l) && !/\bplays? it\b|from your trash|from among/i.test(x.l)))).toEqual([])],
  [/copy hatású Reaction/, () => expect(FAST.filter((x) => /\bcop(y|ies)\b/i.test(x.l))).toEqual([])],
  [/legendet (readyző|exhaustoló) Reaction/, () => expect(FAST.filter((x) => /\b(ready|exhaust)\b[^.]*\blegends?\b/i.test(x.l))).toEqual([])],
  [/geart readyző Reaction/, () => expect(FAST.filter((x) => /\bready\b[^.]*\bgear/i.test(x.l) && !/\bplay\b[^.]*\bready\b[^.]*\btokens?\b/i.test(x.l))).toEqual([])],
  [/a chainen stun csak facedownból/, () => expect(FAST.filter((x) => /\bstun\b/i.test(x.l) && !x.hid)).toEqual([])],
  [/a chainen buff csak facedownból/, () => expect(FAST.filter((x) => /\bbuff (a|an|another|it|me|up|all|each|two|three|four)\b/i.test(x.l) && !x.hid)).toEqual([])],
  [/ellenfél unitját exhaustoló/, () => expect(ALL.filter((x) => /\bexhaust (?!me\b|this\b|it\b|them\b|that\b|all friendly|a legend|an? (?:exhausted )?friendly|a unit you control|your legend|\w+ or more friendly)/i.test(x.l))).toEqual([])],
  [/geart exhaustoló hatás nincs/, () => expect(ALL.filter((x) => /\bexhaust (?:a|an|target|up to \w+|all|each|another)\s+(?:\w+\s+)?gears?\b/i.test(x.l))).toEqual([])],
  [/saját unitod irányítását az ellenfélnek adó/, () => expect(ALL.filter((x) => /\b(?:gains?|takes?) control\b/i.test(x.l) && !/\benemy\b|\bspell\b|\bthis\b/i.test(x.l))).toEqual([])],
  [/saját geart az ellenfélnek átadó Reaction/, () => expect(FAST.filter((x) => /\bcontrol\b/i.test(x.l) && /\bgears?\b/i.test(x.l))).toEqual([])],
  [/saját gear irányítását az ellenfélnek adó/, () => expect(ALL.filter((x) => /\b(?:gains?|takes?) control\b|\byou control it\b/i.test(x.l) && /\bgears?\b|\bthis\b(?! turn)/i.test(x.l)).map((x) => x.n + ': ' + /\benemy gear\b|\bof this\b/i.test(x.l)).sort()).toEqual(['Akshan, Mischievous: true', 'Glowstone: true'])],
  [/legend irányítását átvevő/, () => expect(ALL.filter((x) => /\bcontrol of (?:a|an|your|their|target) legend/i.test(x.l))).toEqual([])],
  [/geart választó recall/, () => expect(names(ALL.filter((x) => /\brecall\b/i.test(x.l) && /\bgears?\b/i.test(x.l)))).toEqual([]) /* a Glowstone csak önmagát recall-olja */],
  [/^saját geart mozgató Reaction/, () => expect(FAST.filter((x) => /\bmove\b[^.]*\bgear/i.test(x.l))).toEqual([])],
  [/saját geart csak a Command: Attack|^saját, nem \[Deploy\] geart a chainen mozgató/, () => expect(ALL.filter((x) => /\bmove\b[^.]*\bgear/i.test(x.l) && !/\bplay (?:a|an) [^.]*\bgear token/i.test(x.l)).map((x) => x.n + ': ' + /\[Deploy\]|\benemy gear\b/.test(x.l))).toEqual(['Akshan, Mischievous: true', 'Command: Attack: true'])],
  [/a copy hatás unitot választ/, () => expect(ALL.filter((x) => /\bcop(y|ies)\b/i.test(x.l) && !/\bunits?\b|\btoken\b|\bme\b|\btext\b/i.test(x.l))).toEqual([])],
  [/abilityt csak a Not So Fast és a Repulse counterel/, () => expect(names(ALL.filter((x) => /\bcounter\b[^.]*\babilit/i.test(x.l)))).toEqual(['Not So Fast', 'Repulse'])],
  [/battlefieldet vagy spellt exhaustoló/, () => expect(ALL.filter((x) => /\b(?:ready|exhaust) (?:a|an|the|that|this|target|all|each)?\s*(?:enemy |friendly )?(?:battlefields?|spells?)\b/i.test(x.l))).toEqual([])],
  /* szabályból (típus, zóna, időzítés): a szabályszám a cellában */
  [/^(a spell nem permanent|a lap a kijátszás előtt|a legend nem unit|a battlefield nem unit|a trigger még a trashbe kerülés előtt|a lap hatására már nincs|counter csak a chainen|a passive ability nem kerül|a replacement effect passive|a lapnak nincs \[Hidden\]|a már kijátszott lap|legend és battlefield nem rejthető|a banish és visszajátszás|a stun csak unitra|a gearnek nincs Mightja|a buff csak unitra|spell irányítása csak a chainen|az erőforrást adó ability|a forrás a költség miatt már a trashben|a forrás a költség miatt meghalt, és tokenként megszűnt|a forrás a trigger költsége miatt|a play ágon a lap a kijátszás előtt a kezedben van; a másik ágon sem: (?:a banish és visszajátszás|a stun csak unitra|a gearnek nincs Mightja|a buff csak unitra))/, () => undefined],
];

describe('Mi történik, ha... táblázat', () => {
  it('minden lap, minden ability, mind a 15 effekt rögzített sorrendben, minden cellában eredmény', () => {
    const cnt = { h: 0, n: 0, x: 0, u: 0 }; const bad: string[] = [];
    expect(NAMES.length).toBe(1086); // minden szöveges lap, a 6 rune és a 9 szöveg nélküli unit kivételével
    Object.entries(T).forEach(([n, bl]) => {
      if (!findCard(n)) bad.push('nincs ilyen lap: ' + n);
      if (!bl.length) bad.push(n + ': nincs blokk');
      bl.forEach((b) => {
        const order = b.rows.map((r) => MT_EFF.findIndex((e) => r.e === e || r.e.startsWith(e + ' (')));
        if (order.some((x, i) => x < 0 || (i && x < order[i - 1])) || new Set(order).size !== MT_EFF.length) bad.push(n + ' / ' + b.ab + ': sorrend');
        b.rows.forEach((r) => { if (r.c.length !== (b.k === 'stat' ? 1 : 3)) bad.push(n + ' / ' + r.e + ': oszlopszám');
          r.c.forEach((c) => { cnt[c.k]++;
            if (!c.r || !c.w) bad.push(n + ' / ' + r.e + ': üres cella');
            if (c.k === 'u' && /nem hat/.test(c.r)) bad.push(n + ' / ' + r.e + ': nem számolt cella "nem hat" eredménnyel');
            if (c.k !== 'u' && !c.f) bad.push(n + ' / ' + r.e + ': szabályszám nélkül');
            c.f.split(/,\s*/).filter(Boolean).forEach((x) => { if (!ids.has(x)) bad.push(n + ': ' + x); });
            if (DASH.test(c.r + c.w + (c.l || ''))) bad.push(n + ': kötőjel'); }); });
      });
    });
    expect(bad.slice(0, 20)).toEqual([]);
    /* mind a négy cellafajta előfordul */
    expect(Math.min(cnt.h, cnt.n, cnt.x, cnt.u)).toBeGreaterThan(1000);
  });
  it('minden blokk fejlécében "Chainre kerül" sor a Core Rules szerint, létező szabályszámmal; az azonnal resolve-oló abilitynél nincs "A chainen" oszlop', () => {
    /* független orákulum: a blokk fajtája és a kulcsszó típusa a rules.json 8xx.1 mondatából */
    const kwType = (kw: string) => { const r = RULES.find((x) => new RegExp('^' + kw.replace(/[-]/g, '\\-') + ' is ', 'i').test(x[1]) && /^8\d\d\.1$/.test(x[0])); return r ? r[1] : ''; };
    const bad: string[] = []; const cnt: Record<string, number> = {};
    Object.entries(T).forEach(([n, bl]) => bl.forEach((b) => {
      const ch = b.ch || ''; const yes = /^igen/.test(ch); const key = b.ab.split(/[:(]/)[0].trim(); cnt[key + ' ' + (yes ? 'igen' : 'nem')] = (cnt[key + ' ' + (yes ? 'igen' : 'nem')] || 0) + 1;
      if (!/^(igen|nem|részben)/.test(ch)) { bad.push(n + ' / ' + b.ab + ': nincs "Chainre kerül" sor'); return; }
      (ch.match(/\(([\d., a-z]+)\)/g) || []).flatMap((x) => x.slice(1, -1).split(/,\s*/)).forEach((x) => { if (!ids.has(x)) bad.push(n + ': ' + x); });
      if (DASH.test(ch)) bad.push(n + ': kötőjel');
      if (/^(Spell|Trigger:|Ability:)/.test(b.ab) && !yes) bad.push(n + ' / ' + b.ab + ': spell, trigger és ability a chainre kerül');
      if (b.nc && !/430\.2/.test(ch)) bad.push(n + ' / ' + b.ab + ': azonnal resolve-ol, de nem erőforrást adó');
      if (b.nc) cnt.nc = (cnt.nc || 0) + 1;
      if (/^(Folyamatos hatás|Kijátszási költség|Kijátszáskor érvényes|Replacement):/.test(b.ab) && yes) bad.push(n + ' / ' + b.ab + ': passive ability nem kerül a chainre');
      const kw = /^Kulcsszó: \[([A-Za-z' -]+?)(?: \d+)?\]/.exec(b.ab);
      if (kw) { const t = kwType(kw[1]);
        const want = kw[1] === 'Hidden' ? 'nem' : /Passive Ability and a Triggered/i.test(t) ? 'részben' : /Triggered Ability|Activated Ability/i.test(t) ? 'igen' : 'nem';
        if (!ch.startsWith(want)) bad.push(n + ' / ' + b.ab + ': ' + want + ' kellene (' + t.slice(0, 60) + ')'); }
    }));
    expect(bad.slice(0, 20)).toEqual([]);
    expect(Object.keys(cnt).length).toBeGreaterThan(5);
    expect(cnt.nc).toBeGreaterThan(15); // az erőforrást adó abilityk (rune-ok nélkül: Gold, Seal gearek, legendek)
  });
  it('a "nem fordulhat elő" okok mind ellenőrzöttek, és a kártyakészletre igazak', () => {
    const why = new Set<string>();
    Object.values(T).forEach((bl) => bl.forEach((b) => b.rows.forEach((r) => r.c.forEach((c) => { if (c.k === 'x') why.add(c.w); }))));
    const unk = [...why].filter((w) => !XCHECK.some(([re]) => re.test(w)));
    expect(unk).toEqual([]);
    XCHECK.forEach(([re, f]) => { if ([...why].some((w) => re.test(w))) f(); });
  });
  it('a számolt cellák helyzete az elemzőben a rögzített eredményt adja', { timeout: 600000 }, () => {
    const bad: string[] = []; let n0 = 0;
    Object.entries(T).forEach(([n, bl]) => bl.forEach((b, i) => b.rows.forEach((r, k) => r.c.forEach((c, t) => {
      const e = EXP[n]?.[i]; const v = e?.v[k]?.[t]; if (!e || !v) { bad.push(n + ' / ' + r.e + ': nincs elvárt állapot'); return; }
      if (v.split(':')[0] !== c.k) { bad.push(n + ' / ' + r.e + ': fajta'); return; }
      if (!c.s || !v.includes(':')) return;
      if (t !== 1 && (n0++) % 3) return; // a chainen oszlop mind, a többi minden harmadik
      const res = analyze(JSON.parse(JSON.stringify(genCs(c.s)))) as any;
      const ill = res.rows.some((x: any) => /Nem szabályos|nem szabályos/.test(x[1]));
      const st = v.slice(2);
      if (st === 'ILL') { if (!ill) bad.push(n + ' / ' + r.e + ' / ' + t + ': szabályos lett'); return; }
      if (['GONE', 'KEEP', 'REV', 'DET', 'P', 'T', 'NT', 'LOC', 'RT', '-'].includes(st)) { if (ill && st !== 'GONE' && st !== 'P') bad.push(n + ' / ' + r.e + ' / ' + t + ': nem szabályos'); return; }
      const items = res.items.filter((x: any) => x.name === e.nm); const it = e.pk ? items[items.length - 1] : items[0];
      const want = st.replace(/^CTL:/, '').replace(/\|D$/, '');
      if (ill || sig(it) !== want) bad.push(n + ' / ' + r.e + ' / ' + t + ': ' + sig(it) + ' != ' + want);
    }))));
    expect(bad.slice(0, 20)).toEqual([]);
  });
});
