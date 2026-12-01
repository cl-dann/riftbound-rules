/* Interakciók: a gépi esetek (domain/chain/interact.ts) minden lapra lefutnak, létező szabályszámmal, kötőjel nélkül, és csak a lapra
   érvényes esetek jelennek meg; a kézi forgatókönyvek (scenarios.ts) állított eredménye az elemzőben teljesül. */
import { describe, expect, it } from 'vitest';
import { CARDS, RULES, findCard } from '../src/domain/data/store';
import { interactions } from '../src/domain/chain/interact';
import { NOTES, SCENARIOS } from '../src/domain/chain/scenarios';
import { analyze } from '../src/render/html/chainReport';
import { participants } from './resztvevok';

const ids = new Set(RULES.map((r) => r[0]));
const DASH = new RegExp('[' + String.fromCharCode(0x2013, 0x2014) + ']');
const all = (n: string) => interactions(findCard(n)!).flatMap((b) => b.cases.map((c) => c.t)).join(' | ');

describe('gépi esetek', () => {
  it('minden lapra: létező szabályszám, kötőjel nélküli magyar szöveg', () => {
    let n = 0;
    CARDS.forEach((c) => interactions(c).forEach((b) => b.cases.forEach((x) => { n++;
      x.r.split(/,\s*/).forEach((r) => expect(ids.has(r), c.n + ': ' + r).toBe(true));
      expect(DASH.test(x.t.replace(/"[^"]*"/g, '')), c.n).toBe(false); })));
    expect(n).toBeGreaterThan(1500);
  });
  it('a The Ball: mód a chainre tételkor, a "here" utasítás Ignored, a Draw 1 lefut', () => {
    const s = all('The Ball');
    expect(s).toContain('A módot a chainre tételkor választod');
    expect(s).toContain('"Deal 2 to enemy units here" utasítás Ignored');
    expect(s).toContain('"Draw 1" ettől még lefut');
  });
  it('csak a lapra érvényes esetek: Add ability chain nélkül, spell counter, all/each nem célpontos', () => {
    expect(all("Kai'Sa, Daughter of the Void")).toContain('nem kerül a chainre');
    expect(all('Falling Star')).toContain('Counter esetén a költség nem jár vissza');
    expect(all('Tibbers, Annie')).toContain('nem célpontos');
    expect(all('Tibbers, Annie')).not.toContain('A célpontot');
    expect(all('Falling Star')).not.toContain('elhagyja a boardot');
    expect(all("Rek'Sai, Void Burrower")).toContain('A kezdő "you may" döntés a chainre tételkor');
    expect(all('Ornn, Blacksmith')).toContain('a resolve-kor dől el');
    expect(all('Gold')).toContain('nem counterelhető');
    expect(all('Orianna, Lady of Clockwork')).not.toContain('ellenséges unitot vagy geart'); // "until you choose another gear" nem célpont
  });
});

describe('kézi forgatókönyvek', () => {
  it.each(SCENARIOS.map((s) => [s.id, s] as const))('%s: az elemző a leírt eredményt adja', (_id, s) => {
    s.cards.forEach((n) => expect(findCard(n), n).toBeTruthy());
    s.refs.split(/,\s*/).forEach((r) => expect(ids.has(r), r).toBe(true));
    const r = analyze(JSON.parse(JSON.stringify(s.cs()))) as any;
    expect(r.items.map((i: any) => i.name)).toEqual(s.expect.items);
    Object.entries(s.expect.st || {}).forEach(([n, v]) => expect(r.items.find((i: any) => i.name === n)!.instr.map((x: any) => x.st), n).toEqual(v));
    Object.entries(s.expect.obj || {}).forEach(([id, o]) => Object.entries(o).forEach(([k, v]) => expect(r.objs[id][k], id + '.' + k).toEqual(v)));
    /* a forgatókönyv csak olyan lapnál jelenik meg, amelynek a szövege részt vesz a helyzetben */
    const p = participants(s.cs()); s.cards.forEach((n) => expect(p, s.id + ': ' + n).toContain(n));
  });
  it('az Orianna lapok kézi megjegyzései: létező lap és szabályszám, flag 2 alak', () => {
    Object.entries(NOTES).forEach(([n, L]) => { expect(findCard(n), n).toBeTruthy(); L.forEach(([t, r, f]) => {
      r.split(/,\s*/).forEach((x) => expect(ids.has(x), x).toBe(true)); expect(DASH.test(t)).toBe(false);
      if (f === 2) expect(t).toMatch(/^Nyitott kérdés: .* 1\. értelmezés: .* Eredmény: .* 2\. értelmezés: .* Eredmény: /); }); });
  });
});
