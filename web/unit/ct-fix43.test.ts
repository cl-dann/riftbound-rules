/* Independent checks for the fourth review round, follow-up 2: quoted ability grants (479.3.a) and "with the same controller" Equipment targets. */
import { describe, expect, it } from 'vitest';
import { CARDS } from '../src/domain/data/store';
import { actOf } from '../src/domain/chain/actions';
import { phrasesTxt, splitInstr } from '../src/domain/chain/parser';
import { stripRem } from '../src/domain/chain/text';

describe('ct: grantAb recognition over the whole card set', () => {
  it('only the cards that grant a quoted triggered or activated ability get a grantAb instruction', () => {
    const hit = new Set<string>();
    for (const c of CARDS as any[]) {
      for (const line of String(c.txt || '').split('\n').map(stripRem)) {
        for (const ins of splitInstr(line)) if (actOf(ins).k === 'grantAb') hit.add(c.n);
      }
    }
    expect([...hit].sort()).toEqual(['Dominus', 'Relentless Pursuit']);
  });
  it('a quoted non-ability ("Kill me at end of turn.") and a keyword grant are not grantAb', () => {
    expect(actOf('Give it "Kill me at end of turn."').k).not.toBe('grantAb');
    expect(actOf('give me [Assault 4] this turn.').k).not.toBe('grantAb');
    expect(actOf('This turn, that unit has "When I conquer, you may move me to my base."').k).toBe('grantAb');
    expect(actOf('give it "[A][A]: Ready me."').k).toBe('grantAb');
  });
});

describe('ct: sameCtrl on parsed targets', () => {
  it('only an Equipment target with "with the same controller" carries sameCtrl', () => {
    const p = phrasesTxt('Move a friendly unit. You may attach up to one Equipment with the same controller to it.') as any[];
    expect(p.filter((x) => x.sameCtrl).map((x) => x.type)).toEqual(['gear']);
    expect(p.filter((x) => x.type === 'unit' && x.sameCtrl)).toHaveLength(0);
    expect((phrasesTxt('Kill a unit.') as any[]).some((x) => x.sameCtrl)).toBe(false);
  });
  it('the cards with the phrase in their text are the expected five-variant set', () => {
    const names = new Set<string>();
    for (const c of CARDS as any[]) if (/with the same controller/i.test(String(c.txt || ''))) names.add(c.n);
    expect([...names].sort()).toEqual(['Angle Shot', 'Relentless Pursuit', 'Temptation', 'Tricksy Tentacles']);
  });
});
