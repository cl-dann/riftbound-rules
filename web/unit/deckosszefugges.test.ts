/* A lapok közötti összefüggések a deckben (Core Rules 103), generált tesztként: minden legend és minden lap kombinációja.
   A várt eredményt egy független, a szabályszövegből írt orákulum adja (103.2.b.3 - 103.2.b.5, 103.3, 103.3.a.2, 103.3.d.2,
   103.3.e, 103.4.a.1, 185), és ugyanannak kell kijönnie a legalitásból (checkDeck), a "Melyik legenddel játszható" blokkból
   (legendsFor) és a builder "csak legális lapok" keresőjéből (searchCards). Utána a darabszám-szabályok, a szekciók, a
   névkezelés, a #d= link, az ár és a PDF, végül valódi versenydeckek. */
import { describe, expect, it } from 'vitest';
import { CARDS, findCard } from '../src/domain/data/store';
import type { Card } from '../src/domain/data/schema';
import { parseDeck } from '../src/domain/deck/parse';
import { anyCopies, checkDeck, DECK, setDeck } from '../src/domain/deck/legality';
import { legendsFor } from '../src/domain/deck/legends';
import { deckTotals, editDeck, fixName, legendOf, listName, priceOf, rowPrice, searchCards, setPrinting, targetSec } from '../src/domain/deck/edit';
import { secKind } from '../src/domain/deck/sections';
import { deckFromHash } from '../src/domain/deck/link';
import { b64e } from '../src/domain/text/b64';
import { cardHeadHTML } from '../src/render/html/card';
import { buildPDF } from '../src/features/deck/pdf';
import type { DeckSection } from '../src/domain/deck/types';
import type { Prices } from '../src/domain/deck/prices';
import { TOUR_DECKS } from './fixtures/versenydeckek';

const isTok = (c: Card) => (c.st || []).includes('Token');
const isSig = (c: Card) => (c.st || []).includes('Signature');
const isChamp = (c: Card) => c.t === 'Unit' && (c.st || []).includes('Champion');
const inId = (c: Card, L: Card) => (c.d || []).every((d) => L.d.includes(d));
const clean = (c: Card) => !isTok(c) && c.ban !== 1 && !c.banf;
const LEGENDS = CARDS.filter((c) => c.t === 'Legend');
const card = (n: string) => { const c = findCard(n); if (!c) throw new Error('nincs ilyen lap: ' + n); return c; };

/** Legális alapdeck a legendhez: Chosen Champion, 13 különböző lap 3-3 példányban, 3 Battlefield, 6 + 6 rune. A skip lap nem kerül bele. */
function baseDeck(L: Card, skip: Card | null = null) {
  const ch = CARDS.find((c) => isChamp(c) && c.tg.includes(L.ch!) && inId(c, L) && clean(c) && c !== skip)!;
  const fill = CARDS.filter((c) => ['Unit', 'Spell', 'Gear'].includes(c.t) && !(c.st || []).length && clean(c) && inId(c, L) && !/\[Unique\]/.test(c.txt || '') && c !== skip && c !== ch).slice(0, 13);
  const bfs = CARDS.filter((c) => c.t === 'Battlefield' && clean(c) && c !== skip).slice(0, 3);
  const runes = L.d.map((d) => CARDS.find((c) => c.t === 'Rune' && c.d[0] === d)!);
  return { ch, fill, bfs, runes };
}
const BASE = new Map<Card, ReturnType<typeof baseDeck>>();
/** Az alapdeck legendenként egyszer; ha a vizsgált lap benne van, nélküle újra. */
const baseFor = (L: Card, c: Card) => { let b = BASE.get(L); if (!b) BASE.set(L, (b = baseDeck(L))); return b.ch === c || b.fill.includes(c) || b.bfs.includes(c) ? baseDeck(L, c) : b; };
type Opt = { main?: [Card, number][]; ch?: Card | null; bf?: Card; rune?: Card; leg?: Card };
const row = (c: Card, qty: number) => ({ qty, name: c.n, card: c, sug: [] });
/** A deck szekciói közvetlenül (a parse-t a szöveges tesztek nézik): a lap a típusa szerinti helyre kerül, a darabszám 40 marad. */
function sections(L: Card, b: ReturnType<typeof baseDeck>, o: Opt = {}): DeckSection[] {
  const extra = (o.main || []).reduce((a, [, q]) => a + q, 0);
  let left = extra; const main = b.fill.map((c) => { const q = Math.max(0, 3 - Math.min(3, left)); left -= 3 - q; return row(c, q); }).filter((r) => r.qty);
  (o.main || []).forEach(([c, q]) => main.push(row(c, q)));
  return [
    { name: 'Legend', rows: [row(o.leg || L, 1)] },
    { name: 'Champion', rows: o.ch === null ? [] : [row(o.ch || b.ch, 1)] },
    { name: 'MainDeck', rows: main },
    { name: 'Battlefields', rows: b.bfs.map((c, i) => row(i === 0 && o.bf ? o.bf : c, 1)) },
    { name: 'Rune Pool', rows: o.rune ? [row(b.runes[0], 5), row(b.runes[1], 6), row(o.rune, 1)] : [row(b.runes[0], 6), row(b.runes[1], 6)] },
  ];
}
const fails = (secs: DeckSection[]) => { setDeck(secs); return checkDeck().filter((x) => x[0] === false).map((x) => x[1]).sort(); };

/** Független orákulum: a lap a legend deckjében a típusa szerinti helyén mely szabályokat sérti. */
function expected(c: Card, L: Card): string[] {
  const e = new Set<string>();
  if (c.ban === 1) e.add('103.3.e');
  if (c.t === 'Battlefield') { if (isTok(c)) e.add('487.4.a'); }
  else if (c.t === 'Rune') { if (!inId(c, L)) e.add('103.4.a.1'); }
  else {
    if (isTok(c)) e.add('103.3');
    if (!inId(c, L)) e.add('103.2.b');
    if (isSig(c) && !c.tg.includes(L.ch!)) e.add('103.3.d.2');
  }
  return [...e].sort();
}
const place = (c: Card): Opt => (c.t === 'Rune' ? { rune: c } : c.t === 'Battlefield' ? { bf: c } : { main: [[c, 1]] });

describe('minden legend: alapdeck', () => {
  it.each(LEGENDS.map((L) => [L.n, L] as const))('%s: legális alapdeck, van Chosen Champion jelölt', (_n, L) => {
    expect(L.ch, 'champion tag').toBeTruthy();
    expect(L.d.length).toBe(2);
    const b = baseDeck(L);
    expect(b.ch, 'Chosen Champion').toBeTruthy();
    expect(b.fill.length).toBe(13);
    expect(fails(sections(L, b))).toEqual([]);
  });
});

describe('minden lap minden legenddel: legalitás = "Melyik legenddel játszható" = builder (103)', () => {
  const nonLegend = CARDS.filter((c) => c.t !== 'Legend');
  it('1043 lap x 58 legend, a lap a típusa szerinti helyen', { timeout: 120000 }, () => {
    expect(nonLegend.length).toBe(1101 - LEGENDS.length);
    const bad: string[] = [];
    for (const c of nonLegend) {
      const fit = legendsFor(c, CARDS);
      if (isTok(c)) expect(fit, c.n + ': tokennél nincs blokk').toBeNull();
      for (const L of LEGENDS) {
        const exp = expected(c, L);
        const got = fails(sections(L, baseFor(L, c), place(c)));
        if (got.join() !== exp.join()) bad.push(c.n + ' / ' + L.n + ': legalitás ' + got.join(',') + ', várt ' + exp.join(','));
        if (fit && fit.legends.includes(L) !== !exp.length) bad.push(c.n + ' / ' + L.n + ': a blokk ' + fit.legends.includes(L) + ', várt ' + !exp.length);
      }
    }
    expect(bad.slice(0, 20)).toEqual([]);
  });
  it('Chosen Champion: minden Champion unit minden legenddel (103.3.a, 103.3.a.2), Signature unit soha (103.3.d.3)', () => {
    const bad: string[] = [];
    for (const c of CARDS.filter((x) => x.t === 'Unit' && (isChamp(x) || isSig(x)))) {
      const fit = legendsFor(c, CARDS)!;
      for (const L of LEGENDS) {
        const ok = isChamp(c) && c.tg.includes(L.ch!) && inId(c, L) && c.ban !== 1;
        const got = fails(sections(L, baseFor(L, c), { ch: c }));
        if ((got.length === 0) !== ok) bad.push(c.n + ' / ' + L.n + ': ' + got.join(','));
        if (fit.chosen.includes(L) !== ok) bad.push(c.n + ' / ' + L.n + ': a blokk Chosen Champion jelölése ' + fit.chosen.includes(L));
        if (!ok && isSig(c)) expect(got).toContain('103.3.a');
      }
    }
    expect(bad.slice(0, 20)).toEqual([]);
  });
  it('a builder "csak legális lapok" szűrője ugyanazt adja (Signature lapok és a tiltott lapok, minden legenddel)', () => {
    const bad: string[] = [];
    for (const c of CARDS.filter((x) => isSig(x) || x.ban === 1)) for (const L of LEGENDS) {
      const hit = searchCards(c.n, L, true, c.t).includes(c);
      if (hit !== !!legendsFor(c, CARDS)?.legends.includes(L)) bad.push(c.n + ' / ' + L.n);
    }
    expect(bad).toEqual([]);
  });
  it('tiltott lap: a legalitás, a blokk, a kártya-ablak és a builder egyezik (103.3.e)', () => {
    for (const c of CARDS) {
      const f = legendsFor(c, CARDS);
      const head = cardHeadHTML(c, 'h2');
      expect(head.includes('BANNED (Constructed)'), c.n).toBe(c.ban === 1);
      expect(head.includes('BANNED 2v2'), c.n).toBe(c.ban === 2);
      if (f) expect(f.banned, c.n).toBe(c.ban === 1);
      if (f && c.ban === 1) { expect(f.legends).toEqual([]); expect(f.chosen).toEqual([]); expect(f.why.at(-1)![0]).toBe('103.3.e'); }
    }
    // a 2026-11-23-i lista hatályos: a banf lapok tiltottak
    for (const n of ["Riven, Broken Blade", "Zhonya's Hourglass", 'Stellacorn Herder', 'Nocturne, Horrifying', 'Rhasa the Sunderer', 'Brynhir Thundersong', 'Dazzling Aurora', 'Baited Hook', "Emperor's Dais", 'Star Spring']) expect(card(n).ban, n).toBe(1);
    // tiltott legend: a Legend sorában is jelez (a 2v2 tiltás nem a Duel legalitás része)
    const L = card('Jinx, Loose Cannon'); const b = baseDeck(L);
    const banned = { ...L, ban: 1 } as Card;
    expect(fails(sections(L, b, { leg: banned }))).toEqual(['103.3.e']);
    expect(fails(sections(card('Master Yi, Wuju Bladesman'), baseDeck(card('Master Yi, Wuju Bladesman'))))).toEqual([]);
  });
});

describe('darabszám (103.3.b, 103.3.d, 825.3)', () => {
  const L = card('Jinx, Loose Cannon'); const b = baseDeck(L);
  it('névenként 3, a Chosen Championnel, az aliasokkal és a nyomatokkal együtt', () => {
    expect(fails(sections(L, b, { main: [[b.ch, 2]] }))).toEqual([]);
    expect(fails(sections(L, b, { main: [[b.ch, 3]] }))).toEqual(['103.3.b']);
    const t = 'Legend:\n1 Jinx, Loose Cannon\nChampion:\n1 Jinx, Demolitionist\nMainDeck:\n1 jinx, demolitionist [ogn-001-298]\n1 JINX, DEMOLITIONIST\n1 Jinx, Demolitionist [x foil]\n';
    setDeck(parseDeck(t));
    expect(checkDeck().find((x) => x[1] === '103.3.b')![2]).toContain('Jinx, Demolitionist (4)');
  });
  it('különböző nevű, azonos championt ábrázoló lapok külön számítanak (103.3.b.2); a két Master Yi legend két lap', () => {
    const y = CARDS.filter((c) => c.n.startsWith('Master Yi,') && c.t === 'Legend');
    expect(y.map((c) => c.n)).toEqual(['Master Yi, Wuju Bladesman (Starter)', 'Master Yi, Wuju Master']);
    expect(card('Master Yi, Wuju Bladesman')).toBe(y[0]);
    expect(card('Wuju Master')).toBe(y[1]);
    const M = y[1]; const bm = baseDeck(M);
    const yis = CARDS.filter((c) => isChamp(c) && c.tg.includes('Master Yi') && clean(c) && c !== bm.ch);
    expect(fails(sections(M, bm, { main: yis.slice(0, 3).map((c) => [c, 3] as [Card, number]) }))).toEqual([]);
  });
  it('Signature: összesen legfeljebb 3 minden legendnél (103.3.d.1), Unique Signature egyenként 1 (825.3.b)', () => {
    for (const Lg of LEGENDS) {
      const sigs = CARDS.filter((c) => isSig(c) && c.tg.includes(Lg.ch!) && clean(c));
      const bl = baseDeck(Lg);
      for (const s of sigs) {
        const uq = /\[Unique\]/.test(s.txt || '');
        expect(fails(sections(Lg, bl, { main: [[s, uq ? 1 : 3]] })), Lg.n + ' ' + s.n).toEqual([]);
        expect(fails(sections(Lg, bl, { main: [[s, 4]] })), Lg.n + ' ' + s.n).toEqual(uq ? ['103.3.b', '103.3.d.1', '825.3.a'] : ['103.3.b', '103.3.d.1']);
        if (uq) expect(fails(sections(Lg, bl, { main: [[s, 2]] }))).toEqual(['825.3.a']);
      }
      if (sigs.length >= 2) expect(fails(sections(Lg, bl, { main: [[sigs[0], 2], [sigs[1], 2]] }))).toContain('103.3.d.1');
    }
    const ornn = card('Ornn, Fire Below the Mountain');
    const og = ['Forgefire Cape', "Rabadon's Deathcrown", "Shurelya's Requiem"].map(card);
    expect(fails(sections(ornn, baseDeck(ornn), { main: og.map((c) => [c, 1] as [Card, number]) }))).toEqual([]);
  });
  it('Spiderling: a lap szövege szerint bármennyi (002 Golden Rule a 103.3.b felett)', () => {
    const sp = card('Spiderling'); expect(anyCopies(sp)).toBe(true);
    expect(CARDS.filter(anyCopies).map((c) => c.n)).toEqual(['Spiderling']);
    const Lc = LEGENDS.find((x) => inId(sp, x))!;
    expect(fails(sections(Lc, baseDeck(Lc), { main: [[sp, 9]] }))).toEqual([]);
    expect(checkDeck().find((x) => x[1] === '103.3.b')![2]).toContain('Spiderling (9)');
  });
});

describe('Rune Deck, Battlefield, Main Deck tartalma (103.3, 103.4, 103.5, 185, 487.4.a)', () => {
  const L = card('Jinx, Loose Cannon'); const b = baseDeck(L);
  it('rune: pontosan 12, csak rune, a legend domainjein belül', () => {
    const s = sections(L, b); s[4].rows[0].qty = 5; expect(fails(s)).toEqual(['103.4.a']);
    s[4].rows[0].qty = 7; expect(fails(s)).toEqual(['103.4.a']);
    expect(fails(sections(L, b, { rune: card('Calm Rune') }))).toEqual(['103.4.a.1']);
    const s2 = sections(L, b); s2[4].rows.push(row(b.fill[0], 1)); s2[4].rows[0].qty = 5;
    expect(fails(s2)).toEqual(['103.4.a']);
  });
  it('battlefield: 3 különböző, a token battlefield nem kártya, két sorban ugyanaz a battlefield is hiba', () => {
    const s = sections(L, b); s[3].rows.pop(); expect(fails(s)).toEqual(['487.4.a']);
    expect(fails(sections(L, b, { bf: card('Baron Pit') }))).toEqual(['487.4.a']);
    const s2 = sections(L, b); s2[3].rows[2] = { ...row(s2[3].rows[0].card!, 1), pr: 'x' } as never;
    expect(fails(s2)).toEqual(['103.5.c']);
    const s3 = sections(L, b); s3[3].rows = [row(b.bfs[0], 3)]; expect(fails(s3)).toEqual(['103.5.c']);
  });
  it('a Main Deckbe nem kerülhet legend, rune, battlefield, token; 39 lap kevés', () => {
    for (const c of [card('Ahri, Nine-Tailed Fox'), card('Fury Rune'), b.bfs[0], card('Recruit'), card('Gold'), card('Brush')]) expect(fails(sections(L, b, { main: [[c, 1]] })), c.n).toContain('103.3');
    const s = sections(L, b); s[2].rows[0].qty = 2; expect(fails(s)).toEqual(['103.3']);
    expect(fails(sections(L, b, { ch: null }))).toEqual(['103.3', '103.3.a']);
  });
  it('Proving Grounds és Starter lapok: a többivel azonos szabály (a Core Rules nem különbözteti meg őket)', () => {
    for (const n of ['Annie, Dark Child', 'Garen, Might of Demacia', 'Lux, Lady of Luminosity', 'Master Yi, Wuju Bladesman']) {
      const S = card(n); expect(S.sets).toEqual(['Proving Grounds']);
      expect(fails(sections(S, baseDeck(S)))).toEqual([]);
    }
    expect(fails(sections(card('Annie, Dark Child'), baseDeck(card('Annie, Dark Child')), { main: [[card('Tibbers, Annie'), 3]] }))).toEqual([]);
  });
});

describe('decklista szöveg: szekciók, nevek, builder', () => {
  it('szekciófejlécek: a legalitás, a builder és a görbe ugyanazt a részt látja', () => {
    expect(['Legend', 'Champion Legend', 'Chosen Champion', 'Champion', 'Main Deck', 'MainDeck', 'Main', 'Deck', 'Battlefields', 'Battlefield', 'Rune Pool', 'Runes', 'Rune Deck', 'Sideboard', 'Side', 'Lista', 'Valami'].map(secKind))
      .toEqual(['legend', 'legend', 'champion', 'champion', 'main', 'main', 'main', 'main', 'battlefield', 'battlefield', 'rune', 'rune', 'rune', 'side', 'side', null, null]);
    const t = 'Legend:\n1 Jinx, Loose Cannon\nChosen Champion:\n1 Jinx, Demolitionist\nRunes:\n6 Fury Rune\n';
    expect(targetSec(card('Jinx, Rebel'), t)).toBe('MainDeck');
    const t2 = editDeck(editDeck(t, 'Champion', card('Jinx, Rebel'), 1), 'Rune Pool', card('Chaos Rune'), 1);
    setDeck(parseDeck(t2));
    expect(DECK.filter((s) => secKind(s.name) === 'champion').flatMap((s) => s.rows.map((r) => r.card!.n))).toEqual(['Jinx, Rebel']);
    expect(DECK.filter((s) => secKind(s.name) === 'rune').length).toBe(1);
    expect(t2).toContain('Runes:\n6 Fury Rune\n1 Chaos Rune');
  });
  it('nevek: kis- és nagybetű, aposztróf változatai, szóköz, ékezet; az alias és a Starter legend', () => {
    const ks = card("Kai'Sa, Survivor");
    for (const n of ['kaisa, survivor', 'KAI’SA, SURVIVOR', 'Kai Sa, Survivor', "Kai'sa,Survivor", 'Kaisa Survivor']) expect(findCard(n), n).toBe(ks);
    expect(findCard('Reksai, Void Burrower')).toBe(card("Rek'Sai, Void Burrower"));
    expect(findCard('Khazix, Voidreaver')).toBe(card("Kha'Zix, Voidreaver"));
    expect(findCard('Lux, Lady of Luminosity, Starter')).toBe(card('Lux, Lady of Luminosity (Starter)'));
    expect(findCard('Nincs Ilyen Lap')).toBeNull();
    for (const L of LEGENDS) { expect(findCard(listName(L)), L.n).toBe(L); expect(listName(L)).not.toMatch(/Starter|\(/); }
    expect(listName(card('Lux, Lady of Luminosity (Starter)'))).toBe('Lux, Lady of Luminosity');
    // minden lap minden neve és aliasa visszatalál
    for (const c of CARDS) for (const a of [c.n, ...c.a]) expect(findCard(a), a).toBe(c);
  });
  it('elgépelés: javaslat, és a javítás csak a hibás sort írja át, a nyomatjelölés marad', () => {
    const [s] = parseDeck('MainDeck:\n3 Jinx, Demolitionst\n1 Jinx, Demolitionst Two');
    expect(s.rows[0].card).toBeNull(); expect(s.rows[0].sug.map((c) => c.n)).toContain('Jinx, Demolitionist');
    const t = 'MainDeck:\n2 Jinx [ogn-1 foil]\n1 Jinx, Rebel\n3x Jinx\n';
    expect(fixName(t, 'Jinx', 'Jinx, Demolitionist')).toBe('MainDeck:\n2 Jinx, Demolitionist [ogn-1 foil]\n1 Jinx, Rebel\n3x Jinx, Demolitionist\n');
    expect(fixName('Legend:\r\n1 Jinx Loose Canon\r\n', 'Jinx Loose Canon', 'Jinx, Loose Cannon')).toBe('Legend:\r\n1 Jinx, Loose Cannon\r\n');
  });
  it('a builder legendje és nyomatválasztása több azonos lapú sornál a választott sort írja', () => {
    expect(legendOf('Champion Legend:\n1 Rek’Sai, Void Burrower\n')).toBe(card("Rek'Sai, Void Burrower"));
    const c = card('Jinx, Rebel');
    const t = setPrinting('MainDeck:\n1 Jinx, Rebel [a]\n2 Jinx, Rebel\n', 'Main Deck', c, 'b', true, 1);
    expect(t).toBe('MainDeck:\n1 Jinx, Rebel [a]\n2 Jinx, Rebel [b foil]\n');
  });
  it('#d= link oda-vissza (unicode, régi, nem URL-biztos base64 is), hibás link null', () => {
    const t = 'Legend:\n1 Kai’Sa, Daughter of the Void\nMainDeck:\n3 Ahri, Inquisitive [ogn-119a-298 foil]\n2 Árvíztűrő tükörfúrógép\n';
    expect(deckFromHash('#d=' + b64e(t))).toBe(t);
    const old = Buffer.from(unescape(encodeURIComponent(t)), 'binary').toString('base64');
    expect(deckFromHash('#d=' + old)).toBe(t);
    expect(deckFromHash('#d=%%%')).toBeNull();
    expect(deckFromHash('#c=abc')).toBeNull();
  });
});

describe('ár és PDF', () => {
  const P = { updated: '2026-11-29', cards: { 'jinx loose cannon': { a1: 1, a7: 2, id: 1 }, 'jinx demolitionist': { a1: 3, a7: 4, id: 2 }, 'super mega death rocket': { a1: 5, a7: null, id: 3 }, recruit: { a1: 0.1, a7: 0.2, id: 4 } },
    pr: { 'ogn-x': { a1: 10, a7: 20, f1: null, f7: 30, id: 5 } } } as unknown as Prices;
  const jd = card('Jinx, Demolitionist');
  it('nyomat, Signature és token fallback, hiányzó ár, összeg', () => {
    expect(priceOf(card('Super Mega Death Rocket!, Jinx'), P)?.id).toBe(3);
    expect(priceOf(card('Recruit (DE)'), P)?.id).toBe(4);
    expect(priceOf(card('Jinx, Loose Cannon'), P)?.id).toBe(1);
    const own = jd.pr ? jd.pr[0][0] : 'ogn-x';
    const P2 = { ...P, pr: { [own]: P.pr!['ogn-x'] } } as Prices;
    expect(rowPrice(P2, { card: jd, pr: own, foil: false })).toEqual({ a1: 10, a7: 20 });
    expect(rowPrice(P2, { card: jd, pr: own, foil: true })).toEqual({ a1: null, a7: 30 });
    // más lap nyomata vagy nem létező kód: a lap saját ára (a jelölés nem tartozik a laphoz)
    expect(rowPrice(P2, { card: card('Jinx, Loose Cannon'), pr: own, foil: false })?.a1).toBe(1);
    expect(rowPrice(P2, { card: jd, pr: 'nincs-ilyen', foil: false })?.a1).toBe(3);
    const deck = parseDeck('Legend:\n1 Jinx, Loose Cannon\nChampion:\n1 Jinx, Demolitionist [' + own + ' foil]\nMainDeck:\n2 Super Mega Death Rocket!, Jinx\n1 Abandon\nSideboard:\n3 Jinx, Demolitionist\nValami:\n1 Nincs Ilyen\n');
    expect(deckTotals(P2, deck)).toEqual({ a1: 1 + 30 + 10, a7: 2 + 30 + 10, n: 5, miss: ['Abandon'] });
    expect(deckTotals(null, deck)).toEqual({ a1: 0, a7: 0, n: 0, miss: [] });
  });
  it('PDF: ugyanazok a lapok, darabszámok, nyomatok és tiltás-jelölések, mint a deckben', () => {
    const lines: string[] = [];
    class Fake {
      internal = { getNumberOfPages: () => 1 };
      addFileToVFS() {} addFont() {} setFont() {} setFontSize() {} setTextColor() {} setDrawColor() {} setLineWidth() {} line() {} addPage() {} setPage() {}
      splitTextToSize(t: string) { return [t]; } text(t: string) { lines.push(t); } output() { return new Blob([]); }
    }
    const t = 'Legend:\n1 Master Yi, Wuju Bladesman\nChampion:\n1 Master Yi, Honed\nMainDeck:\n3 Alpha Strike\n2 Zhonya\'s Hourglass\n1 Nincs Ilyen\nBattlefields:\n1 Star Spring\n';
    const pr = card('Alpha Strike').pr![0];
    setDeck(parseDeck(t.replace('3 Alpha Strike', '3 Alpha Strike [' + pr[0] + ' foil]')));
    buildPDF(false, false, { n: '', b: '', i: '' }, Fake as never);
    const deckPart = lines.slice(lines.indexOf('Deck összetétel') + 1, lines.findIndex((l) => l.startsWith('Deck legalitás')));
    expect(deckPart).toEqual(['Legend (1)', '1  Master Yi, Wuju Bladesman (Starter)  [BANNED 2v2]', 'Champion (1)', '1  Master Yi, Honed',
      'MainDeck (6)', '3  Alpha Strike  [' + pr[2] + ' ' + pr[3] + ', ' + pr[4] + ', foil]', "2  Zhonya's Hourglass  [errata]  [BANNED]", '1  Nincs Ilyen  [ismeretlen kártyanév]', 'Battlefields (1)', '1  Star Spring  [BANNED]']);
    expect(lines.some((l) => l.startsWith('HIBA   103.3.e') && l.includes("Zhonya's Hourglass, Star Spring"))).toBe(true);
  });
});

describe('valódi versenydeckek (RQ Los Angeles, hivatalos Riot Top Decks)', () => {
  it('legalább 10 deck, különböző legendekkel', () => {
    expect(TOUR_DECKS.length).toBeGreaterThanOrEqual(10);
    expect(new Set(TOUR_DECKS.map((d) => d.legend)).size).toBe(TOUR_DECKS.length);
  });
  it.each(TOUR_DECKS.map((d) => [d.who + ' (' + d.legend + ')', d] as const))('%s', (_n, d) => {
    const secs = parseDeck(d.text); setDeck(secs);
    expect(secs.flatMap((s) => s.rows.filter((r) => !r.card).map((r) => r.name))).toEqual([]);
    expect(legendOf(d.text)?.n.replace(' (Starter)', '')).toBe(d.legend);
    const ch = checkDeck();
    expect(ch.filter((x) => x[0] === false).map((x) => x[1])).toEqual(d.banned.length ? ['103.3.e'] : []);
    if (d.banned.length) expect(ch.find((x) => x[1] === '103.3.e' && x[0] === false)![2]).toContain('Tiltott: ' + d.banned.join(', ') + '.');
    // a deck minden lapja a "Melyik legenddel játszható" blokk szerint is ehhez a legendhez illik (vagy tiltott)
    const L = legendOf(d.text)!;
    for (const r of secs.flatMap((s) => s.rows)) {
      const f = legendsFor(r.card!, CARDS); if (!f) continue;
      expect(f.banned || f.legends.includes(L), r.card!.n).toBe(true);
      expect(f.banned, r.card!.n).toBe(d.banned.includes(r.card!.n));
    }
  });
});
