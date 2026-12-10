/* Independent checks for the fourth fix round (parser rxAt, howto reflexive step): a choice after "do this:" belongs to the reflexive trigger. */
import { describe, expect, it } from 'vitest';
import { findCard } from '../src/domain/data/store';
import { howItWorks } from '../src/domain/chain/howto';
import { phrasesTxt } from '../src/domain/chain/parser';

const steps = (n: string) => howItWorks(findCard(n)!).flatMap((b) => b.steps).map((s) => s.t);
const rxSteps = (n: string) => steps(n).filter((t) => /^Reflexív trigger \("do this"\):/.test(t));

describe('ct: "do this:" choices are not play-time targets', () => {
  it('phrasesTxt ignores targets after "do this:" and keeps the ones before it', () => {
    expect(phrasesTxt('Then do this: Give a friendly unit +1 [S] this turn.')).toHaveLength(0);
    expect(phrasesTxt('Then do this: [Buff] a friendly unit.')).toHaveLength(0);
    expect(phrasesTxt('Kill a unit. Then do this: Give a friendly unit +1 [S] this turn.')).toHaveLength(1);
    expect(phrasesTxt('Move an enemy unit. Then do this: Choose another enemy unit at its destination.')).toHaveLength(1);
  });
  it('the Dragon\'s Rage how-to has exactly one reflexive step and one play-time target', () => {
    const s = steps("Dragon's Rage, Lee Sin");
    expect(s.filter((t) => /^Reflexív trigger/.test(t))).toHaveLength(1);
    expect(s.some((t) => /A célpontokat \(1 enemy unit\)/.test(t))).toBe(true);
  });
  it('cards whose "do this:" body has a choice get one reflexive step, the others none', () => {
    for (const n of ['Forgotten Relic', 'Ivern, Nurturer']) expect(rxSteps(n), n).toHaveLength(1);
    for (const n of ['Alpha Strike', 'Wild Claw', 'Kharox']) {
      const c = findCard(n);
      if (c) expect(rxSteps(n), n).toHaveLength(0);
    }
  });
});
