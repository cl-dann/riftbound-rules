/* "Mi történik, ha..." táblázat (src/domain/chain/mitortenik/mt_*.json, generátor: unit/gen/mtgen.gen.ts): minden cella létező
   szabályszámmal, kötőjel nélkül; a "chainen" oszlop helyzetét az elemző újra lefuttatja, és ugyanazt az utasítás-állapotot adja,
   amit a generátor rögzített (unit/gen/mtexpect_*.json). */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { CARDS, RULES, findCard } from '../src/domain/data/store';
import { analyze } from '../src/render/html/chainReport';
import { genCs } from '../src/domain/chain/genScenarios';
import M1 from '../src/domain/chain/mitortenik/mt_1.json';
import M2 from '../src/domain/chain/mitortenik/mt_2.json';
import M3 from '../src/domain/chain/mitortenik/mt_3.json';
import M4 from '../src/domain/chain/mitortenik/mt_4.json';

const ids = new Set(RULES.map((r) => r[0]));
const DASH = new RegExp('[' + String.fromCharCode(0x2013, 0x2014) + ']');
const sig = (it: any) => (it.res === 'countered' ? 'C' : it.instr.map((x: any) => x.st).join(','));
const T: Record<string, any[]> = { ...(M1 as any), ...(M2 as any), ...(M3 as any), ...(M4 as any) };
const EXP: Record<string, any[][]> = Object.assign({}, ...[1, 2, 3, 4].map((b) => JSON.parse(readFileSync('unit/gen/mtexpect_' + b + '.json', 'utf8'))));

describe('Mi történik, ha... táblázat', () => {
  it('valós lap, létező szabályszám, kötőjel nélküli szöveg', () => {
    let cells = 0;
    Object.entries(T).forEach(([n, bl]) => { expect(findCard(n), n).toBeTruthy();
      bl.forEach((b: any) => b.rows.forEach((r: any) => r.c.forEach((c: any) => { if (!c) return; cells++;
        c.f.split(/,\s*/).filter(Boolean).forEach((x: string) => expect(ids.has(x), n + ': ' + x).toBe(true));
        expect(DASH.test(c.r + c.w + (c.l || '')), n).toBe(false); }))); });
    expect(Object.keys(T).length).toBe(1086); // minden szöveges lap, a 6 rune és a 9 szöveg nélküli unit kivételével
    expect(cells).toBeGreaterThan(6500);
  });
  it('a "nem fordulhat elő" cellák állítása a kártyakészletre igaz: Reaction sebességű stun és gear-eltávolítás nincs', () => {
    /* Reaction: a lap [Reaction] keywordje vagy [Hidden] spell (facedownból reakcióként), illetve [Reaction] ability */
    const fast = CARDS.flatMap((c) => { const t = (c.txt || '').replace(/\([^)]*\)/g, ''); const L = t.split('\n');
      if (c.t === 'Spell' && /\[(Reaction|Hidden)\]/.test(t)) return L; return L.filter((l) => /\[Reaction\]\[>\]/.test(l)); });
    /* stun a chainen csak facedownból (Hidden spell): a generátor a Back Offot használja */
    expect(fast.filter((l) => /\bstun\b/i.test(l) && !/\[Hidden\]/.test(CARDS.find((c) => (c.txt || '').includes(l.trim()))?.txt || ''))).toEqual([]);
    expect(fast.filter((l) => /\b(kill|return|banish)\b[^.]*\bgears?\b/i.test(l) && !/from your trash/i.test(l))).toEqual([]);
  });
  it('a "chainen" oszlop helyzete az elemzőben a rögzített eredményt adja', { timeout: 600000 }, () => {
    const bad: string[] = [];
    Object.entries(T).forEach(([n, bl]) => bl.forEach((b: any, i: number) => b.rows.forEach((r: any, k: number) => {
      const c = r.c[1]; const e = EXP[n][i][k]; if (!c || !c.s || e.s1 === 'NA') return;
      const res = analyze(JSON.parse(JSON.stringify(genCs(c.s)))) as any;
      const ill = res.rows.some((x: any) => /Nem szabályos|nem szabályos/.test(x[1]));
      if (e.s1 === 'ILL' ? !ill : ill || !res.items.some((it: any) => sig(it) === e.s1)) bad.push(n + ' / ' + r.e);
    })));
    expect(bad).toEqual([]);
  });
});
