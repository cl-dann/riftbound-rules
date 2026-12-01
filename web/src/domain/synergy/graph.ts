/* Lapok közötti kapcsolatok a felületen: a build idejű gráfból (synergy.json, features.ts) laponként a partnerek, súllyal és
   indokkal, a közös legend szűrővel (ugyanaz a döntés, mint a "Melyik legenddel játszható" blokkban: legendsFor), és a deckhez
   ajánlott lapok. A kapcsolat kétirányú: ha A ad egy jellemzőt, amit B igényel, A partnere B és B partnere A. */
import type { Card } from '../data/schema';
import { legendsFor } from '../deck/legends';
import type { Group, Hit, SynergyData } from './features';
import { quoteOf } from './text';

const SELF = 1, NAT = 2;
/** Egy kapcsolat a megnyitott lap és a partner között: a jellemző, és hogy a partner adja (give) vagy igényli (need). */
export type Link = { f: number; give: boolean; q: number | string; mine: number | string; w: number };
export type Partner = { c: Card; i: number; w: number; links: Link[]; g: Group; banned: boolean; lg: boolean };
type FeatRow = SynergyData['f'][number];

const isTok = (c: Card) => (c.st || []).includes('Token');
/** A kapcsolat érvényes-e: a csak magára vonatkozó igényt ("my [Assault]", "spend my buff") csak más lapnak adó lap elégíti ki. */
const valid = (g: Hit, n: Hit) => !(n[3] & SELF && (g[3] & SELF || g[3] & NAT));

export class SynGraph {
  readonly f: FeatRow[];
  private byG = new Map<number, [number, Hit][]>();
  private byN = new Map<number, [number, Hit][]>();
  private fits: (Set<Card> | null | undefined)[] = [];
  readonly D: SynergyData;
  readonly cards: Card[];
  constructor(D: SynergyData, cards: Card[]) {
    this.D = D; this.cards = cards;
    if (D.n !== cards.length) throw new Error('A synergy.json nem ehhez a kártyaadathoz készült (' + D.n + ' / ' + cards.length + ').');
    this.f = D.f;
    const idx = (src: Hit[][], m: Map<number, [number, Hit][]>) => src.forEach((hs, i) => hs.forEach((h) => { let a = m.get(h[0]); if (!a) m.set(h[0], (a = [])); a.push([i, h]); }));
    idx(D.g, this.byG); idx(D.d, this.byN);
  }
  feat(f: number) { const r = this.f[f]; return { k: r[0], g: r[1], w: r[2], give: r[3], need: r[4], refs: r[5], lg: !!r[6] }; }
  /** A legendek, amelyek deckjébe a lap betehető, a tiltást figyelmen kívül hagyva (a tiltott lap jelölve, hátul jelenik meg).
      Legendnél önmaga, tokennél null (a token nem kerülhet deckbe, 185). */
  fit(i: number): Set<Card> | null {
    if (this.fits[i] !== undefined) return this.fits[i]!;
    const c = this.cards[i];
    const r = c.t === 'Legend' ? new Set([c]) : isTok(c) ? null : new Set((legendsFor(c.ban === 1 ? { ...c, ban: 0 } : c, this.cards)?.legends) || []);
    return (this.fits[i] = r);
  }
  /** Közös legendben játszható-e a két lap (legend és lap: a lap a legend deckjébe tehető; két legend: nem). */
  pairLegal(a: number, b: number): boolean {
    const A = this.cards[a], B = this.cards[b];
    if (A.t === 'Legend' && B.t === 'Legend') return false;
    const fa = this.fit(a), fb = this.fit(b); if (!fa || !fb) return false;
    if (A.t === 'Legend') return fb.has(A);
    if (B.t === 'Legend') return fa.has(B);
    for (const L of fa) if (fb.has(L)) return true;
    return false;
  }
  /** A két lap kapcsolatai (mindkét irány), jellemzőnként egyszer, a nagyobb súllyal. */
  links(a: number, b: number): Link[] {
    const out = new Map<number, Link>();
    const put = (l: Link) => { const o = out.get(l.f); if (!o || l.w > o.w) out.set(l.f, l); };
    this.D.d[a].forEach((n) => this.D.g[b].forEach((g) => { if (g[0] === n[0] && valid(g, n)) put({ f: n[0], give: true, q: g[1], mine: n[1], w: Math.min(g[2], n[2]) }); }));
    this.D.g[a].forEach((g) => this.D.d[b].forEach((n) => { if (g[0] === n[0] && valid(g, n)) put({ f: g[0], give: false, q: n[1], mine: g[1], w: Math.min(g[2], n[2]) }); }));
    return [...out.values()].sort((x, y) => y.w - x.w || x.f - y.f);
  }
  /** A lap partnerei súly szerint; legalOnly: csak a közös legendben játszhatók. A tiltott lapok a lista végén. */
  partners(i: number, legalOnly: boolean): Partner[] {
    const cand = new Set<number>();
    this.D.d[i].forEach((h) => (this.byG.get(h[0]) || []).forEach(([j]) => cand.add(j)));
    this.D.g[i].forEach((h) => (this.byN.get(h[0]) || []).forEach(([j]) => cand.add(j)));
    const base = this.cards[i]; const out: Partner[] = [];
    cand.forEach((j) => {
      const c = this.cards[j];
      if (j === i || c.n === base.n || isTok(c)) return;
      if (legalOnly && !isTok(base) && !this.pairLegal(i, j)) return;
      const links = this.links(i, j); if (!links.length) return;
      const w = links.reduce((s, l) => s + l.w, 0);
      out.push({ c, i: j, w, links, g: this.f[links[0].f][1], banned: c.ban === 1, lg: links.every((l) => !!this.f[l.f][6]) });
    });
    return out.sort((a, b) => Number(a.banned) - Number(b.banned) || b.w - a.w || a.c.n.localeCompare(b.c.n));
  }
  /** A kapcsolat egy mondatban, a megnyitott lap szemszögéből ("Gold tokent hoz létre; ez a lap a(z) Gold tokenekre épít."). */
  reason(l: Link): string {
    const f = this.feat(l.f);
    return l.give ? cap(f.give) + '; ez a lap ' + f.need + '.' : cap(f.need) + '; ez a lap ' + f.give + '.';
  }
  /** Ugyanez a partner szemszögéből, a másik lap nevével ("Gold tokent hoz létre; Renata Glasc: a(z) Gold tokenekre épít."). */
  reasonWith(l: Link, other: string): string {
    const f = this.feat(l.f);
    return l.give ? cap(f.give) + '; ' + other + ': ' + f.need + '.' : cap(f.need) + '; ' + other + ': ' + f.give + '.';
  }
  /** A partner releváns szövegrésze (a lap hatályos szövegéből, vagy a tulajdonság, például "tag: Mech"). */
  quote(p: Partner, l: Link) { return quoteOf(p.c.txt, l.q); }
  /** Ajánlott lapok a deckhez: a deck lapjaival való kapcsolatok összesített súlya szerint, a legend Domain Identity-jén belül
      (legendsFor, 103.2.b, 103.3.d.2), tiltott lap és token nélkül, a deckben már szereplő lapok nélkül. */
  recommend(deck: number[], legend: number | null): { i: number; c: Card; w: number; by: [number, Link][] }[] {
    const inDeck = new Set(deck); if (legend != null) inDeck.add(legend);
    const L = legend != null ? this.cards[legend] : null;
    const acc = new Map<number, { w: number; by: [number, Link][] }>();
    inDeck.forEach((d) => this.partners(d, false).forEach((p) => {
      if (inDeck.has(p.i) || p.banned || p.c.t === 'Legend') return;
      const fp = this.fit(p.i); if (!fp) return;
      if (L ? !fp.has(L) : ![...inDeck].every((x) => this.pairLegal(x, p.i))) return;
      let a = acc.get(p.i); if (!a) acc.set(p.i, (a = { w: 0, by: [] }));
      a.w += p.w; a.by.push([d, p.links[0]]);
    }));
    return [...acc].map(([i, a]) => ({ i, c: this.cards[i], w: a.w, by: a.by.sort((x, y) => y[1].w - x[1].w) }))
      .sort((a, b) => b.w - a.w || a.c.n.localeCompare(b.c.n));
  }
  /** A deck lapjai, amelyeknek nincs kapcsolata a deck egyetlen másik lapjával sem (tájékoztatás). */
  isolated(deck: number[]): Set<number> {
    const u = [...new Set(deck)]; const out = new Set<number>();
    u.forEach((a) => { if (!u.some((b) => b !== a && this.links(a, b).length)) out.add(a); });
    return out;
  }
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
