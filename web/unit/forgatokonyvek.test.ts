/* Generált forgatókönyvek (src/domain/chain/scenarios/sc_*.json, generátor: unit/gen/scgen.gen.ts): minden forgatókönyv valós,
   nem tiltott lapokkal épül, a szabályszámok léteznek, nincs kötőjel, és a futtatható helyzetekben az elemző a leírt eredményt
   adja (a resolve-ok sorrendje, az utasítások állapota, a kimenet; unit/gen/expect_*.json). */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { RULES, vsCard } from '../src/domain/data/store';
import { analyze } from '../src/render/html/chainReport';
import { genCs, type GenSpec } from '../src/domain/chain/genScenarios';
import S1 from '../src/domain/chain/scenarios/sc_1.json';
import S2 from '../src/domain/chain/scenarios/sc_2.json';
import S3 from '../src/domain/chain/scenarios/sc_3.json';

type G = { id: string; c: string; q: string; a: string; r: string; f: number; cs?: GenSpec; why?: string };
const ALL = [...S1, ...S2, ...S3] as G[];
const EXP: Record<string, any> = Object.assign({}, ...[1, 2, 3].map((b) => JSON.parse(readFileSync('unit/gen/expect_' + b + '.json', 'utf8'))));
const ids = new Set(RULES.map((r) => r[0]));
const DASH = new RegExp('[' + String.fromCharCode(0x2013, 0x2014) + ']');

describe('generált forgatókönyvek', () => {
  it('egyedi azonosító, valós lap, létező szabályszám, kötőjel nélkül, a szöveges forgatókönyvnek indoka van', () => {
    expect(new Set(ALL.map((s) => s.id)).size).toBe(ALL.length);
    expect(ALL.filter((s) => s.cs).length).toBeGreaterThan(100);
    ALL.forEach((s) => {
      expect(vsCard(s.c), s.c).toBeTruthy();
      s.r.split(/,\s*/).filter(Boolean).forEach((r) => expect(ids.has(r), s.id + ': ' + r).toBe(true));
      expect(DASH.test(s.q + s.a), s.id).toBe(false);
      if (!s.cs) expect(s.why, s.id).toBeTruthy();
      else expect(EXP[s.id], s.id).toBeTruthy();
    });
  });
  it('a futtatható forgatókönyvekben az elemző a leírt eredményt adja', () => {
    const bad: string[] = [];
    ALL.filter((s) => s.cs).forEach((s) => {
      const cs = genCs(s.cs!);
      [...cs.bd.map((b) => b.n), ...cs.steps.map((x) => x.n).filter(Boolean) as string[]].filter((n) => n !== s.c).forEach((n) => expect(vsCard(n)?.ban, n).not.toBe(1));
      const r = analyze(JSON.parse(JSON.stringify(cs))) as any; const e = EXP[s.id];
      const ok = !r.rows.some((x: any) => /nincs megadva|Nem szabályos/.test(x[1])) && JSON.stringify(r.items.map((i: any) => i.name)) === JSON.stringify(e.items)
        && Object.entries(e.st || {}).every(([n, v]) => JSON.stringify(r.items.find((i: any) => i.name === n)?.instr.map((x: any) => x.st)) === JSON.stringify(v))
        && Object.entries(e.res || {}).every(([n, v]) => r.items.find((i: any) => i.name === n)?.res === v)
        && (e.has || []).every((h: string) => r.rows.some((x: any) => new RegExp(h).test(x[1])));
      if (!ok) bad.push(s.id);
    });
    expect(bad).toEqual([]);
    /* runs the analyzer on every scenario: about 2 s alone and over 5 s next to the golden project */
  }, 30000);
});
