/* Independent checks for the 0160-0259 fix round: "This can't be countered" (054.1), Bonus Damage following the Deal (715.4), the cost mask of the parser (355.10.c.1) and the [Level N] reference (824.1.b.1). */
import { describe, expect, it } from 'vitest';
import { CARDS } from '../src/domain/data/store';
import { phrasesTxt } from '../src/domain/chain/parser';
import { cs, run } from './util';

const txtOf = (n: string) => (CARDS.find((c) => c.n === n)?.txt || '').split('\n');

describe('ct: "This can\'t be countered" (054.1)', () => {
  it('Decree of Rage resolves although Wind Wall targets it; a plain spell is still countered', () => {
    const x = run(cs({ turn: 'A', bd: [{ n: 'Mournful Witness', pl: 'B', loc: 'bf0' }], steps: [
      { k: 'card', n: 'Decree of Rage', pl: 'A', tg: ['b0'] }, { k: 'card', n: 'Wind Wall', pl: 'B', tg: ['s0'] }] }));
    expect(x.zone('s0')).not.toBe('countered');
    expect(x.text).toMatch(/nem counterelhető/);
    const y = run(cs({ turn: 'A', bd: [{ n: 'Mournful Witness', pl: 'B', loc: 'bf0' }], steps: [
      { k: 'card', n: 'Void Seeker', pl: 'A', tg: ['b0'] }, { k: 'card', n: 'Wind Wall', pl: 'B', tg: ['s0'] }] }));
    expect(y.zone('s0')).toBe('countered');
  });
  it('only Decree of Rage carries the phrase, so the guard cannot hit another card', () => {
    const hit = CARDS.filter((c) => /\bthis can't be countered\b/i.test(c.txt || '')).map((c) => c.n);
    expect(hit).toEqual(['Decree of Rage']);
  });
});

describe('ct: parser cost mask ("you may kill another friendly unit or gear to draw 1")', () => {
  it('Detonation Amplifier: the cost part is no target, so the effect has none', () => {
    expect(phrasesTxt('you may kill another friendly unit or gear to draw 1.')).toHaveLength(0);
  });
  it('a real target after the cost is kept', () => {
    expect(phrasesTxt('you may pay [1] to kill an enemy unit.').length).toBeGreaterThan(0);
  });
  it('every card whose cost mask matches only masks friendly or self costs, never an enemy target', () => {
    const cst = /(?:^|\.\s+)(?:you may )((?:exhaust|recycle|kill|banish|discard|pay|spend) [^.]*?)(?<!\bup) to (?=[a-z])(?!(?:one|two|three|four|five|\d)\b)/i;
    const bad: string[] = [];
    CARDS.forEach((c) => (c.txt || '').split('\n').forEach((l) => [l, ...[...l.matchAll(/,\s+/g)].map((m) => l.slice((m.index || 0) + m[0].length))].forEach((p) => {
      const m = cst.exec(p); if (m && /\b(?:enemy|opponent|opponent's)\b/i.test(m[1])) bad.push(c.n + ': ' + m[0]);
    })));
    expect(bad).toEqual([]);
  });
});

describe('ct: [Level N] alternative reference (824.1.b.1, 824.1.d)', () => {
  it('Combat Experience: the skipped Level instruction cites 824.1.b.1, not the replacement rule', () => {
    const x = run(cs({ turn: 'A', bd: [{ n: 'Recruit', pl: 'A', loc: 'bf0' }], steps: [{ k: 'card', n: 'Combat Experience', pl: 'A', tg: ['b0'] }] }));
    expect(x.text).toContain('824.1.b.1, 824.1.d');
    expect(x.text).not.toMatch(/nem hajtódik végre \(369\.1\)/);
  });
});

describe('ct: Bonus Damage state', () => {
  it('Consuming Curse with a legal target: the Bonus Damage line stays executed (baseline for the 715.4 sharing)', () => {
    const x = run(cs({ turn: 'A', bd: [{ n: 'Mega-Mech', pl: 'B', loc: 'bf0' }], steps: [{ k: 'card', n: 'Consuming Curse', pl: 'A', tg: ['b0'] }] }));
    const it = x.item(/Consuming Curse/);
    expect(it.instr.map((i: any) => i.st)).toEqual(['executed', 'executed']);
  });
});
