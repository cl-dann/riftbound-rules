/* Independent checks for the 0120-0159 fix round (howto.ts COST_TO, parser USE_ONLY, text COST_LINE).
   The recorded expect_*.json files only replay the generator output, so these pin the behaviour by hand. */
import { describe, expect, it } from 'vitest';
import { findCard } from '../src/domain/data/store';
import { howItWorks } from '../src/domain/chain/howto';
import { splitInstr } from '../src/domain/chain/parser';
import { COST_LINE } from '../src/domain/chain/text';

const steps = (n: string) => howItWorks(findCard(n)!).flatMap((b) => b.steps);
const costOf = (n: string) => steps(n).filter((s) => s.r === '383.3.b').map((s) => s.t.replace(/^[^:]*: /, ''));

describe('ct: COST_TO (trigger cost before "to")', () => {
  it('the part before "to" is the trigger cost (383.3.b), pinned on cards with different cost verbs', () => {
    expect(costOf('Chemtech Cask')).toEqual(['"exhaust me".']);
    expect(costOf('Dockside Lock-Up')).toEqual(['"kill this".']);
    expect(costOf('Rumble, Hotheaded')).toEqual(['"recycle another friendly unit".']);
    expect(costOf("Kha'Zix, Evolving Hunter")).toEqual(['"spend 3 XP".']);
    expect(costOf('Irelia, Blade Dancer')).toContain('"exhaust me and pay [A]".');
  });
  it('the cost is paid to finalize the trigger to the chain (383.3.b.1): its step comes before the chain step, the effect step after it', () => {
    for (const n of ['Chemtech Cask', 'Rumble, Hotheaded', "Kha'Zix, Evolving Hunter"]) {
      const s = steps(n).map((x) => x.t);
      const i = s.findIndex((t) => /^Költség, a trigger/.test(t));
      const c = s.findIndex((t) => /^A triggered ability a chainre kerül/.test(t));
      expect(i, n).toBeGreaterThan(-1);
      expect(c, n).toBeGreaterThan(-1);
      expect(i, n).toBeLessThan(c);
    }
  });
  it('the effect after the cost is its own step, placed after the chain step, and keeps the effect text', () => {
    const s = steps('Chemtech Cask').map((x) => x.t);
    const c = s.findIndex((t) => /^A triggered ability a chainre kerül/.test(t));
    const e = s.findIndex((t) => /play a Gold gear token exhausted/i.test(t));
    expect(e).toBeGreaterThan(c);
    expect(s.filter((t) => /^Költség, a trigger/.test(t))).toHaveLength(1);
  });
});

describe('ct: parser and cost line', () => {
  it('"Use this ability only ..." is not an instruction (377.2.b)', () => {
    expect(splitInstr('Use this ability only while I am at a battlefield. Draw 1.')).toEqual(['Draw 1.']);
    expect(splitInstr('Use my abilities only while I am at a battlefield. Draw 1.')).toEqual(['Draw 1.']);
  });
  it('the optional "spend" additional cost is a cost line, the effect line is not', () => {
    expect(COST_LINE.test("As you play this, you may spend a buff as an additional cost. If you do, ignore this spell's cost.")).toBe(true);
    expect(COST_LINE.test('Give a unit +3 [S] this turn.')).toBe(false);
  });
});
