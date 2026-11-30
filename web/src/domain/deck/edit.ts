import { CARDS, findCard } from '../data/store';
import { norm } from '../text/norm';
import type { Prices } from './prices';
import { prPrice, splitPr, withPr } from './printing';
import type { DeckRow, DeckSection } from './types';
import type { Card } from '../data/schema';
import { legendsFor } from './legends';
import { SEC_ORDER, secKind } from './sections';

// A decklista szövege marad az egyetlen forrás: a builder ezt szerkeszti,
// így a megosztható link, a PDF és a legalitás-ellenőrzés változatlanul működik.


const secKey = (s: string) => s.toLowerCase().replace(/[^a-z]/g, '').replace(/s$/, '');
/** Ugyanaz a szekció: azonos deckrész (sections.ts), ismeretlen fejlécnél azonos név. */
const sameSec = (a: string, b: string) => { const ka = secKind(a), kb = secKind(b); return ka || kb ? ka === kb : secKey(a) === secKey(b); };
const rowCard = (name: string) => findCard(splitPr(name).name);

export const pn = (s: string) => s.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
/** A Signature lap rövid neve: a Cardmarket a champion nevét elhagyja (Bullet Time, Miss Fortune -> Bullet Time; Tibbers, Annie -> Tibbers). */
const sigShort = (c: Card) => ((c.st || []).includes('Signature') && c.n.includes(',') ? c.n.split(',')[0] : null);

/** A lap neve a Cardmarket termékei között: legendnél a teljes név, Signature lapnál a champion neve nélkül, zárójeles rész nélkül. */
export function cmName(c: Card): string {
  const n = sigShort(c) || (c.t === 'Legend' ? (c.a || []).find((a: string) => a.includes(',')) : null) || c.n;
  return n.replace(/\s*\([^)]*\)/g, '').trim();
}

/** Névenként a legolcsóbb nyomat ára. Normál ár, ha van; ha a lap csak foilban kapható, a foil ár ('f' jelölés). */
export function priceOf(c: Card | null | undefined, P: Prices | null) {
  if (!P || !c) return null;
  const sig = sigShort(c);
  return P.cards[pn(c.n)] || P.cards[pn((c.a || []).find((a: string) => a.includes(',')) || '')]
    || (sig ? P.cards[pn(sig)] : null) || null;
}

/** A decklista sor ára: a választott nyomat (normál vagy foil), különben névenként a legolcsóbb nyomat ára (priceOf). */
export function rowPrice(P: Prices | null, r: Pick<DeckRow, 'card' | 'pr' | 'foil'>) {
  return r.pr && validPr(r.card, r.pr) ? prPrice(P, r.pr, !!r.foil) : priceOf(r.card, P);
}
/** A jelölt nyomat a laphoz tartozik-e. A nyomatlista a lap részleteivel töltődik (loadDetails); amíg nincs meg, a jelölés érvényes. */
export const validPr = (c: Card | null | undefined, pr: string) => !c || !c.pr || c.pr.some((p) => p[0] === pr);

/** A deck ára: a sideboard nélküli felismert sorok darabszáma, az 1 és 7 napos átlag összege (sor ára: rowPrice, ha csak az
    egyik átlag ismert, az áll a másik helyén), és az ár nélküli lapok neve. Árfájl nélkül nulla. */
export function deckTotals(P: Prices | null, deck: DeckSection[]) {
  let a1 = 0, a7 = 0, n = 0; const miss: string[] = [];
  if (P) deck.forEach((s) => { if (secKind(s.name) === 'side') return; s.rows.forEach((r) => { if (!r.card) return; const p = rowPrice(P, r); n += r.qty; if (!p) { miss.push(r.card.n); return; } a1 += r.qty * (p.a1 ?? p.a7 ?? 0); a7 += r.qty * (p.a7 ?? p.a1 ?? 0); }); });
  return { a1, a7, n, miss };
}

/** A lap neve a decklistában: legendnél "Champion, Legend cím" (a "Starter" jelölés nélkül), egyébként a lap neve. */
export function listName(c: Card) {
  if (c.t !== 'Legend') return c.n;
  const a = c.a || [];
  return a.find((x: string) => !!c.ch && x.startsWith(c.ch + ', ') && !/, Starter$/.test(x)) || a.find((x: string) => x.includes(',')) || c.n;
}

type Sec = { name: string; rows: { qty: number; name: string }[] };
function parse(text: string): Sec[] {
  const out: Sec[] = []; let cur: Sec | null = null;
  text.split(/\r?\n/).forEach((raw) => {
    const line = raw.trim(); if (!line) return;
    const h = /^([A-Za-z][A-Za-z -]*?)\s*:\s*$/.exec(line);
    if (h) { cur = { name: h[1], rows: [] }; out.push(cur); return; }
    if (!cur) { cur = { name: 'MainDeck', rows: [] }; out.push(cur); }
    const m = /^(\d+)\s*[xX]?\s+(.+)$/.exec(line);
    cur.rows.push({ qty: m ? +m[1] : 1, name: (m ? m[2] : line).trim() });
  });
  return out;
}
function dump(secs: Sec[]) {
  const ord = (s: Sec) => { const k = secKind(s.name); const i = SEC_ORDER.findIndex((x) => x[0] === k); return i < 0 ? 99 : i; };
  return secs.filter((s) => s.rows.length).sort((a, b) => ord(a) - ord(b))
    .map((s) => s.name + ':\n' + s.rows.map((r) => r.qty + ' ' + r.name).join('\n')).join('\n\n') + '\n';
}

export function legendOf(text: string) {
  const s = parse(text).find((x) => secKind(x.name) === 'legend');
  return s?.rows[0] ? rowCard(s.rows[0].name) : null;
}

// Hova kerül egy hozzáadott lap. Champion unit az üres Champion zónába megy, ha a legend tagjével egyezik.
export function targetSec(c: Card, text: string) {
  if (c.t === 'Legend') return 'Legend';
  if (c.t === 'Battlefield') return 'Battlefields';
  if (c.t === 'Rune') return 'Rune Pool';
  const secs = parse(text);
  const ch = secs.find((x) => secKind(x.name) === 'champion');
  const leg = legendOf(text);
  if ((c.st || []).includes('Champion') && (!ch || !ch.rows.length) && (!leg || !leg.ch || (c.tg || []).includes(leg.ch))) return 'Champion';
  return 'MainDeck';
}

export function editDeck(text: string, sec: string, c: Card, delta: number) {
  const secs = parse(text);
  let s = secs.find((x) => sameSec(x.name, sec));
  if (!s) { s = { name: sec, rows: [] }; secs.push(s); }
  const one = secKind(sec) === 'legend' || secKind(sec) === 'champion';
  // Legendből és Championból egy lehet: az új lecseréli a régit.
  if (delta > 0 && one) s.rows = s.rows.filter((r) => rowCard(r.name) === c);
  let r = s.rows.find((x) => rowCard(x.name) === c);
  if (!r) { if (delta <= 0) return text; r = { qty: 0, name: listName(c) }; s.rows.push(r); }
  r.qty = Math.max(0, r.qty + delta);
  if (one || c.t === 'Battlefield') r.qty = Math.min(r.qty, 1);
  s.rows = s.rows.filter((x) => x.qty > 0);
  return dump(secs);
}

/** A sor nyomatának beállítása (üres kód: alapérték, névenként a legolcsóbb nyomat ára). */
export function setPrinting(text: string, sec: string, c: Card, pr: string | null, foil: boolean, nth = 0) {
  const secs = parse(text);
  const s = secs.find((x) => sameSec(x.name, sec)); if (!s) return text;
  const r = s.rows.filter((x) => rowCard(x.name) === c)[nth]; if (!r) return text;
  r.name = withPr(r.name, pr, foil);
  return dump(secs);
}

export function searchCards(q: string, legend: Card | null | undefined, onlyLegal: boolean, type: string) {
  const nq = norm(q); const seen = new Set<string>(); const out: Card[] = [];
  const L = legend && legend.t === 'Legend' ? legend : null;
  for (const c of CARDS) {
    if (seen.has(c.n) || (c.st || []).includes('Token')) continue;
    if (type && c.t !== type) continue;
    if (nq && !(c.a || [c.n]).some((a: string) => norm(a).includes(nq))) continue;
    if (onlyLegal && c.ban === 1) continue;
    // Ugyanaz a döntés, mint a "Melyik legenddel játszható" blokkban és a legalitásban (Domain Identity, Signature, 103).
    if (onlyLegal && L && c.t !== 'Legend' && !legendsFor(c, CARDS)?.legends.includes(L)) continue;
    seen.add(c.n); out.push(c);
    if (out.length >= 40) break;
  }
  return out;
}

export const eur = (v: number | null | undefined) => v == null ? 'n/a' : v.toLocaleString('hu-HU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';

/** Elgépelt név javítása a decklistában: csak azokban a sorokban, amelyek lapneve (darabszám és nyomatjelölés nélkül) pontosan
    a hibás név; a nyomatjelölés megmarad. A többi sor, amelyben a hibás név csak részként szerepel, változatlan. */
export function fixName(text: string, from: string, to: string) {
  return text.split(/(\r?\n)/).map((line) => {
    const m = /^(\s*(?:\d+\s*[xX]?\s+)?)(.*?)(\s*)$/.exec(line); if (!m) return line;
    const sp = splitPr(m[2].trim());
    return sp.name.trim() === from.trim() ? m[1] + withPr(to, sp.pr || null, !!sp.foil) + m[3] : line;
  }).join('');
}
