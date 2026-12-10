/* Lapok közötti kapcsolatok (Együtt működik): a build idejű gráf (domain/synergy/features.ts, synergy.json) és a felület
   kezelője (graph.ts). Rögzített, kézzel ellenőrzött kapcsolatok a meta legendek kulcslapjain, zajszűrés (enemy, non-X, csak
   magára vonatkozó igény), és a közös legend szűrő egyezése a deck-legalitással (checkDeck, legendsFor). */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { CARDS, RULES, findCard } from '../src/domain/data/store';
import type { Card } from '../src/domain/data/schema';
import { buildGraph, tokenDefs } from '../src/domain/synergy/features';
import { SynGraph } from '../src/domain/synergy/graph';
import { quoteOf } from '../src/domain/synergy/text';
import { legendsFor } from '../src/domain/deck/legends';
import { checkDeck, setDeck } from '../src/domain/deck/legality';
import { parseDeck } from '../src/domain/deck/parse';
import type { DeckSection } from '../src/domain/deck/types';
import { TOUR_DECKS } from './fixtures/versenydeckek';

const D = buildGraph(CARDS, RULES);
const G = new SynGraph(D, CARDS);
const ix = (n: string) => { const c = findCard(n); if (!c) throw new Error('nincs ilyen lap: ' + n); return CARDS.indexOf(c); };
const keys = (a: string, b: string) => G.links(ix(a), ix(b)).map((l) => G.feat(l.f).k);

describe('a gráf', () => {
  it('a generált synergy.json ugyanez a gráf (a build a mostani kártyaadatból készült)', () => {
    const file = JSON.parse(readFileSync(new URL('../src/generated/synergy.json', import.meta.url), 'utf8'));
    expect(file).toEqual(JSON.parse(JSON.stringify(D)));
  });
  it('determinisztikus, és minden jellemzőnek van adója és igénylője', () => {
    expect(JSON.stringify(buildGraph(CARDS, RULES))).toBe(JSON.stringify(D));
    D.f.forEach((_f, i) => {
      expect(D.g.some((h) => h.some((x) => x[0] === i)), D.f[i][0]).toBe(true);
      expect(D.d.some((h) => h.some((x) => x[0] === i)), D.f[i][0]).toBe(true);
    });
  });
  it('a token definíciók a Core Rules 187-ből jönnek (tagek szabályszámmal)', () => {
    const T = new Map(tokenDefs(RULES).map((t) => [t.n, t]));
    expect(T.get('Sand Soldier')).toMatchObject({ kind: 'unit', tags: ['Shurima'], rule: '187.3' });
    expect(T.get('Sprite')).toMatchObject({ tags: ['Fae'], kws: ['Temporary'] });
    expect(T.get('Gold')).toMatchObject({ kind: 'gear', rule: '187.5' });
    expect(T.get('Brush')).toMatchObject({ kind: 'battlefield' });
  });
  it('minden idézet a lap szövegének valódi mondata, és minden szabályszám létezik', () => {
    const ids = new Set(RULES.map((r) => r[0]));
    D.f.forEach((f) => f[5].split(/,\s*/).forEach((r) => expect(ids.has(r), f[0] + ': ' + r).toBe(true)));
    [D.g, D.d].forEach((side) => side.forEach((hs, i) => hs.forEach((h) => {
      const q = quoteOf(CARDS[i].txt, h[1]);
      expect(q.length, CARDS[i].n).toBeGreaterThan(0);
      /* the reminder text is removed as stripRem does it: no space is left before the punctuation after it */
      if (typeof h[1] === 'number') expect((CARDS[i].txt || '').replace(/\([^()]*\)/g, ' ').replace(/\s+/g, ' ').replace(/ ([.,;:])/g, '$1')).toContain(q.replace(/\s+/g, ' ').slice(0, 30));
    })));
  });
  it('kötőjel (U+2013, U+2014) a jellemzők szövegében nincs', () => {
    D.f.forEach((f) => expect(new RegExp('[' + String.fromCharCode(0x2013, 0x2014) + ']').test(f[3] + f[4]), f[0]).toBe(false));
  });
});

/* A mintavétel kézi ellenőrzésének rögzített eredménye: [lap, partner, várt jellemző] (a lapszövegből igazolva). */
const EXPECT: [string, string, string][] = [
  ['Azir, Emperor of the Sands', 'Arise!', 'tok:Sand Soldier'],
  ['Azir, Emperor of the Sands', 'B.F. Sword', 'equip'],
  ['Azir, Emperor of the Sands', 'Azir, Sovereign', 'tokunit'],
  ['Annie, Dark Child (Starter)', 'Tibbers, Annie', 'sig:Annie'],
  ['Annie, Dark Child (Starter)', 'Annie, Fiery', 'champ:Annie'],
  ['Annie, Dark Child (Starter)', 'Cosmic Vista', 'runes'],
  ['Annie, Fiery', 'Falling Star', 'dmgspell'],
  ["Rek'Sai, Void Burrower", "Rek'Sai, Breacher", 'offhandunit'],
  ["Rek'Sai, Void Burrower", 'Void Rush', "sig:Rek'Sai"],
  ["Rek'Sai, Swarm Queen", 'Drag Under', 'offhandspell'],
  ["Kai'Sa, Evolutionary", 'Drag Under', 'offhandspell'],
  ['Kennen, Storm of Shuriken', 'Drag Under', 'offhandspell'],
  ['Kennen, Heart of the Tempest', 'Bone Skewer', 'offhand'],
  ['Kennen, Heart of the Tempest', 'Lightning Rush', 'offhand'],
  ['Kennen, Keeper of Balance', 'Leona, Radiant Dawn', 'stun'],
  ["Kai'Sa, Daughter of the Void", 'Falling Star', 'spellpower'],
  ["Kai'Sa, Evolutionary", 'Ahri, Alluring', 'points'],
  ["Kai'Sa, Evolutionary", 'Chemtech Enforcer', 'trash'],
  ['Viktor, Herald of the Arcane', 'Atakhan', 'fodder'],
  ['Viktor, Leader', 'Atakhan', 'death'],
  ['Viktor, Innovator', 'Back to Back', 'oppturn'],
  ['Jayce, Brilliant Inventor', 'Energy Conduit', 'gearplay'],
  ['Lux, Illuminated', 'Final Spark, Lux', 'cost:Spell:costs [5] or more'],
  ['Evelynn, Agony\'s Embrace', 'Bone Skewer', 'hidden'],
  ['Draven, Showboat', 'Draven, Audacious', 'points'],
  ['Ezreal, Prodigal Explorer', 'Arcane Shift', 'sig:Ezreal'],
  ['Irelia, Blade Dancer', 'Defiant Dance', 'sig:Irelia'],
  ['Ivern, Green Father', 'Lonely Poro', 'tag:Poro'],
  ['Renata Glasc, Chem-Baroness', 'Trove Golem', 'tok:Gold'],
  ['Rumble, Hotheaded', 'Assembly Rig', 'tag:Mech'],
  ['Lucian, Gunslinger', 'Captain Farron', 'kw:Assault'],
  ['Sett, Brawler', 'Pit Rookie', 'buff'],
  ['Zed, Master of Shadows', 'Death Mark', 'banish'],
  ['Master Yi, Unstoppable', 'Herald of Spring', 'xp'],
];
describe('mintalapok: rögzített kapcsolatok', () => {
  it.each(EXPECT)('%s <-> %s: %s', (a, b, k) => {
    expect(keys(a, b)).toContain(k);
    expect(keys(b, a)).toContain(k); // kétirányú
  });
  it('zaj nincs: enemy, "non-X", "their facedown", ellenfél dobása, csak magára vonatkozó buff', () => {
    expect(D.d[ix('Ocean Drake')].map((h) => D.f[h[0]][0])).not.toContain('tag:Dragon'); // "a non-Dragon unit"
    expect(D.d[ix('Scuttle Crab')].map((h) => D.f[h[0]][0])).not.toContain('hidden'); // "their facedown cards"
    expect(D.g[ix('Bewitching Spirit')].map((h) => D.f[h[0]][0])).not.toContain('trash'); // "They discard 1"
    expect(keys('Sett, Brawler', 'Lee Sin, Ascetic')).not.toContain('buff'); // "buff me" és "spend my buff": egyik sem a másiké
    expect(keys('Lonely Poro', 'Falling Star')).toEqual([]);
    // a kijátszott lap típusa számít: Kai'Sa csak spellt játszik ki a trashből, Rek'Sai, Breacher unitra figyel
    expect(keys("Kai'Sa, Evolutionary", "Rek'Sai, Breacher")).not.toContain('offhandunit');
    // "I cost [2] less to play from anywhere other than your hand": csak a lap maga; egy másik [Flow] lap nem segít neki
    expect(keys('Lightning Rush', 'Drag Under')).toEqual([]);
    // "a Bird unit token with [Deflect]" létrehozás, nem igény
    expect(keys('Irelia, Fervent', 'Carrion Dredger')).not.toContain('kw:Deflect');
    // "[Buff] me" csak magára: Sett, Brawler saját buffját nem adja
    expect(keys('Sett, Brawler', 'Crowd Favorite')).not.toContain('buff');
    // "If your score is not within 3 points": nem a pontszerzésre épít
    expect(D.d[ix('Corrupted Dragon')].map((h) => D.f[h[0]][0])).not.toContain('points');
    expect(D.d[ix('Illaoi, Prophet of the Great Kraken')].map((h) => D.f[h[0]][0])).not.toContain('tag:Bilgewater'); // "token from Bilgewater"
  });
  it('a partnerlista súly szerint rendezett, a tiltott lapok a végén, token nincs benne', () => {
    CARDS.forEach((_c, i) => {
      if (i % 7) return;
      const ps = G.partners(i, false);
      ps.forEach((p, k) => {
        expect(p.c.st.includes('Token')).toBe(false);
        if (k) { const q = ps[k - 1]; expect(Number(q.banned) < Number(p.banned) || (q.banned === p.banned && q.w >= p.w)).toBe(true); }
      });
    });
  });
});

/** A deck-legalitás orákuluma: a lap a legend deckjébe tehető-e a domain és a Signature szabály szerint (a tiltást nem nézve). */
const legendRow = (L: Card) => ({ qty: 1, name: L.n, card: L, sug: [] });
const CD = new Map<string, boolean>();
function deckAllows(c: Card, L: Card): boolean {
  const k = c.n + '|' + L.n; const v = CD.get(k); if (v !== undefined) return v;
  const sec = c.t === 'Rune' ? 'Rune Pool' : c.t === 'Battlefield' ? 'Battlefields' : 'MainDeck';
  const secs: DeckSection[] = [{ name: 'Legend', rows: [legendRow(L)] }, { name: sec, rows: [{ qty: 1, name: c.n, card: c, sug: [] }] }];
  setDeck(secs);
  const bad = checkDeck().filter((x) => x[0] === false).map((x) => x[1]);
  const r = !bad.some((x) => ['103.2.b', '103.3.d.2', '103.4.a.1'].includes(x));
  CD.set(k, r); return r;
}
const LEGENDS = CARDS.filter((c) => c.t === 'Legend');
describe('a közös legend szűrő ugyanaz a döntés, mint a deck-legalitás', () => {
  it('minden lap és minden legend: fit = legendsFor (a tiltást nem nézve)', () => {
    CARDS.forEach((c, i) => {
      if (c.t === 'Legend' || c.st.includes('Token')) return;
      const lf = legendsFor({ ...c, ban: 0 }, CARDS)!.legends;
      expect([...G.fit(i)!].map((L) => L.n).sort(), c.n).toEqual(lf.map((L) => L.n).sort());
    });
  });
  it('mintavétel: fit = checkDeck (103.2.b, 103.3.d.2, 103.4.a.1)', () => {
    let n = 0;
    CARDS.forEach((c, i) => {
      if (i % 9 || c.t === 'Legend' || c.st.includes('Token') || c.ban === 1) return;
      LEGENDS.forEach((L) => { n++; expect(G.fit(i)!.has(L), c.n + ' / ' + L.n).toBe(deckAllows(c, L)); });
    });
    expect(n).toBeGreaterThan(5000);
  });
  it('mintavétel: pairLegal = van legend, amelynek deckjébe mindkét lap betehető (checkDeck)', () => {
    const idx = CARDS.map((_, i) => i).filter((i) => i % 37 === 3 && !CARDS[i].st.includes('Token') && CARDS[i].ban !== 1);
    idx.forEach((a) => idx.forEach((b) => {
      if (a >= b) return;
      const A = CARDS[a], B = CARDS[b];
      const want = A.t === 'Legend' ? B.t !== 'Legend' && deckAllows(B, A) : B.t === 'Legend' ? deckAllows(A, B) : LEGENDS.some((L) => deckAllows(A, L) && deckAllows(B, L));
      expect(G.pairLegal(a, b), A.n + ' + ' + B.n).toBe(want);
    }));
  });
  it('a deck ajánlásai a versenydeckekhez: mind legálisan hozzáadható (103.2.b, 103.3.d.2, 103.3.e)', () => {
    TOUR_DECKS.forEach((t) => {
      const secs = parseDeck(t.text); setDeck(secs);
      const L = findCard(t.legend)!;
      const deck = [...new Set(secs.flatMap((s) => (/side|rune|legend/i.test(s.name) ? [] : s.rows)).flatMap((r) => (r.card ? [CARDS.indexOf(r.card)] : [])))];
      const recs = G.recommend(deck, CARDS.indexOf(L));
      expect(recs.length, t.who).toBeGreaterThan(0);
      recs.slice(0, 40).forEach((r) => {
        expect(r.c.ban, r.c.n).not.toBe(1);
        expect(deck.includes(r.i)).toBe(false);
        expect(deckAllows(r.c, L), t.who + ': ' + r.c.n).toBe(true);
      });
    });
  });
});
