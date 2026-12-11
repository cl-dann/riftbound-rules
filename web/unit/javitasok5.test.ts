/* Fixes of the 0160-0259 review round: how-to steps (Effect Text, cost modifiers, optional extra cost, Legion, Bonus Damage),
   the analyzer (Bonus Damage follows the damage instruction, the extra XP cost of a spell) and the synergy features. */
import { describe, expect, it } from 'vitest';
import { CARDS, RULES, findCard } from '../src/domain/data/store';
import { howItWorks } from '../src/domain/chain/howto';
import { COST_LINE } from '../src/domain/chain/text';
import { buildGraph } from '../src/domain/synergy/features';
import { SynGraph } from '../src/domain/synergy/graph';

const flat = (n: string) => howItWorks(findCard(n)!).map((b) => b.title + ': ' + b.steps.map((s) => s.t + ' (' + s.r + ')').join(' | '));

describe('Működés lépésenként, 0160-0259', () => {
  it('Equipment Effect Text: külön blokk, csatolás nélkül inaktív (136.2.b, 136.2.c)', () => {
    const b = flat('Cull').find((x) => x.startsWith('Effect Text'));
    expect(b).toMatch(/^Effect Text \(pótolt, nem ellenőrzött\), triggered ability: "When I conquer": Amíg a gear egy unitra van csatolva/); // community source (D5, 2026-12-11)
    expect(b).toContain('136.2.b, 136.2.c, 435.1.c');
    expect(flat('Brutalizer').find((x) => x.startsWith('Effect Text'))).toContain('A felszerelt unitra érvényes');
  });
  it('a lap saját költségmódosítása a kijátszás része, a célpont előtt (356.4, 366.2.a)', () => {
    const s = flat('Drag Under').join(' || ');
    expect(s.indexOf('Kijátszáskor, a költség kiszámításakor érvényes')).toBeGreaterThan(-1);
    expect(s.indexOf('Kijátszáskor, a költség kiszámításakor érvényes')).toBeLessThan(s.indexOf('A célpontokat'));
    expect(s).not.toContain('Költségmódosítás: "I cost');
  });
  it('opcionális kiegészítő költség és a tőle függő ready belépés (356.2.b.1)', () => {
    const s = flat('Crescent Guardian').join(' || ');
    expect(s).toContain('További költség, a kijátszáskor döntesz róla és fizeted');
    expect(s).toContain('204.2, 356.2.b.1');
  });
  it('[Legion] ability: a feltétel külön lépés, a címke a teljes ability (812.1.b.1)', () => {
    const b = flat('Darius, Hand of Noxus').find((x) => x.startsWith('Activated ability'))!;
    expect(b).toMatch(/^Activated ability: "\[T\]: \[Reaction\], \[Legion\]/);
    expect(b).toContain('812.1.b.1, 812.1.c');
  });
  it('Bonus Damage: nem külön damage, a Deal utasításhoz tartozik (715.4)', () => {
    expect(flat('Consuming Curse').join(' | ')).toContain('Ez nem külön damage');
    expect(flat('Dancing Grenade').join(' | ')).toContain('a lap "Deal" utasításának sebzését növeli');
  });
  it('Bonus Damage a következő spellre: delayed passive ability, nem a lap saját Deal-je (391.4, 392 EX)', () => {
    const b = flat('Ravenborn Tome').find((x) => x.startsWith('Activated ability'))!;
    expect(b).toContain('Késleltetett passive ability (Bonus Damage): "The next spell you play this turn deals 1 Bonus Damage."');
    expect(b).toContain('391.4, 392, 393, 713, 715.4');
    expect(b).not.toContain('a lap "Deal" utasításának');
  });
  it('a "lap Deal utasítása" lépés csak saját Deal utasítású lapon jelenik meg (715.4)', () => {
    const bad = CARDS.filter((c) => howItWorks(c).some((b) => b.steps.some((s) => s.t.includes('a lap "Deal" utasításának'))))
      .filter((c) => !/\bdeal \d/i.test(c.txt || '')).map((c) => c.n);
    expect(bad).toEqual([]);
  });
});

describe('COST_LINE: a spell "you may spend ... as an additional cost to play this" sora költség', () => {
  it('Conscription', () => {
    expect(COST_LINE.test('You may spend 5 XP as an additional cost to play this.')).toBe(true);
  });
});

describe('szinergia: a recycle és a banish alanya', () => {
  const G = new SynGraph(buildGraph(CARDS, RULES), CARDS);
  const ix = (n: string) => CARDS.indexOf(findCard(n)!);
  const keys = (a: string, b: string) => G.links(ix(a), ix(b)).map((l) => G.feat(l.f).k);
  it('"They recycle", "Their owners recycle": nem a lap controllere recycle-öl (417.1.c), a Karma nem partner', () => {
    expect(keys('Decree of Strength', 'Karma, Channeler')).not.toContain('recycle');
    expect(keys('Disposal Order', 'Karma, Channeler')).not.toContain('recycle');
  });
  it('az ellenfél deckjéből felfedett lapok: nem saját lapot banishel, nem a saját deckbe recycle-öl', () => {
    expect(keys('Drakehound Packmaster', 'Karma, Channeler')).not.toContain('recycle');
    expect(keys('Drakehound Packmaster', 'Zed, Master of Shadows')).not.toContain('banish');
  });
  it('"play the banished card" a "banish a unit" után: unitot játszik ki, spellt nem (Drag Under nem partner)', () => {
    expect(keys('Dockside Lock-Up', 'Drag Under')).not.toContain('offhandspell');
  });
  it('a saját lapját recycle-ölő lap partnere marad (Divine Judgment, Karma)', () => {
    expect(keys('Divine Judgment', 'Karma, Channeler')).toContain('recycle');
  });
});
