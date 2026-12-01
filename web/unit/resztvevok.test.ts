/* Forgatókönyvek hozzárendelése (unit/resztvevok.ts): a kártya-ablak egy forgatókönyvet csak annál a lapnál mutat, amelynek a szövege
   részt vesz a helyzetben (a triggere vagy abilityje a chainre kerül vagy az elemzés kimondja, hogy nem triggerel, célpont, vagy a
   folyamatos hatása módosítja az eredményt). A Példák résztvevői a src/domain/chain/scenarios/part.json-ban, ezt itt újraszámoljuk. */
import { describe, expect, it } from 'vitest';
import { participants } from './resztvevok';
import { HARD_EXAMPLES } from '../src/domain/chain/hardExamples';
import { SCENARIOS } from '../src/domain/chain/scenarios';
import { genCs } from '../src/domain/chain/genScenarios';
import PART from '../src/domain/chain/scenarios/part.json';
import g1 from '../src/domain/chain/scenarios/sc_1.json';
import g2 from '../src/domain/chain/scenarios/sc_2.json';
import g3 from '../src/domain/chain/scenarios/sc_3.json';

describe('forgatókönyvek hozzárendelése', () => {
  it('Példák: a part.json a résztvevőket adja', () => {
    const P = PART as Record<string, string[]>;
    HARD_EXAMPLES.forEach((h) => expect(participants(h.cs()).sort(), h.id).toEqual(P[h.id]));
    expect(Object.keys(P).length).toBe(HARD_EXAMPLES.length);
  });
  it('generált forgatókönyvek: a lap, amelyhez készült, részt vesz', { timeout: 120000 }, () => {
    const bad: string[] = [];
    [...(g1 as any[]), ...(g2 as any[]), ...(g3 as any[])].forEach((x) => { if (x.cs && !participants(genCs(x.cs)).includes(x.c)) bad.push(x.id); });
    expect(bad).toEqual([]);
  });
  it('Orianna lapok: a The Ball forgatókönyvei nem a legendnél és nem az Orianna uniton; a legendnek saját forgatókönyve van', () => {
    const at = (n: string) => SCENARIOS.filter((s) => s.cards.includes(n)).map((s) => s.id);
    expect(at('Orianna, Lady of Clockwork')).toEqual(['orianna-unit-gear']);
    expect(at('Orianna, Exquisite')).toEqual([]);
    expect(at('Orianna, Mechanical Marvel')).toEqual([]);
    expect(at('The Ball')).toEqual(['ball-prefect-deal', 'ball-prefect-draw', 'orianna-unit-gear']);
    expect(at('Ravenbloom Prefect')).toEqual(['ball-prefect-deal', 'ball-prefect-draw']);
    /* a Példák között az Orianna legend csak ott, ahol az elemzés a lapra hivatkozik */
    Object.entries(PART as Record<string, string[]>).forEach(([id, p]) => { if (p.includes('Orianna, Lady of Clockwork')) expect(id).toMatch(/orianna/); });
  });
});
