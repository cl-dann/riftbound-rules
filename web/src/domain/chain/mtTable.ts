/* "Mi történik, ha..." táblázat: a lusta chunkok (mitortenik/mt_<n>.json) formátuma, a sorok rögzített rendje és a cellák
   "Kipróbálom a Chainben" helyzetének összerakása. A generátor (unit/gen/mtgen.gen.ts) és a kártya-ablak ugyanezt használja. */
import type { ChainStep } from './state';
import type { GenSpec } from './genScenarios';

/** A sorok rögzített rendje (a felhasználó kérése, 2026-12-01). Minden ability blokkban mind a 15 effekt szerepel. */
export const MT_EFF = ['Return (kézbe)', 'Recall', 'Kill', 'Banish (végleges)', 'Banish és visszajátszás', 'Stun', 'Move', 'Exhaust és ready',
  'Kontrollváltás', 'Might csökkentés', 'Counter', 'Prevent', 'Copy', 'Hidden és facedown', 'Buff és buff elvétele'] as const;

/** A cella fajtája: h = hat, n = nem hat, x = nem fordulhat elő, u = nem számolt. */
export type MtKind = 'h' | 'n' | 'x' | 'u';
export const MT_KIND: Record<MtKind, string> = { h: 'hat', n: 'nem hat', x: 'nem fordulhat elő', u: 'nem számolt' };

/** Egy blokk alaphelyzete: a legend, a battlefield, az A facedown lapja, a pálya további lapjai, az előzetes lépések és a vizsgált lépés. */
export type MtBase = { l: string; f?: string; d?: string; x?: GenSpec['x']; c2?: GenSpec['c2']; pre: ChainStep[]; S: ChainStep };
/** Kódolt cella: i = a szótár indexe ([fajta, eredmény, ok, szabályszámok]), l = részletek, e = az effekt lépései (a helyzet az
    alaphelyzetből és az időpontból áll össze), d = facedown lap az 1. battlefielden, s = teljes, eltérő helyzet. */
export type MtCellRaw = { i: number; l?: string; e?: ChainStep[]; d?: string; s?: GenSpec };
export type MtRowRaw = [number, string, MtCellRaw[]];
/** ch: "Chainre kerül" sor (igen vagy nem, ok, szabályszám); nc: a chainre kerül, de azonnal resolve-ol, nincs "A chainen" oszlop */
/** pb: how the probe board of this block differs from the common one (a valid Move destination, 355.4) */
export type MtBlockRaw = { ab: string; k?: 'stat'; ch?: string; nc?: 1; pb?: string; b?: MtBase; rows: MtRowRaw[] };
export type MtChunk = { D: [MtKind, string, string, string][]; C: Record<string, MtBlockRaw[]> };

export type MtCell = { k: MtKind; r: string; w: string; f: string; l?: string; s?: GenSpec };
export type MtBlock = { ab: string; k?: 'stat'; ch?: string; nc?: 1; pb?: string; tg?: string[]; rows: { e: string; c: MtCell[] }[] };

/** A próba-pálya lapjai a szerepükkel (genScenarios GEN_BASE; b8 a vizsgált lap; s1 a counter spellek próbájában a chainen álló spell). */
export const MT_PROBE: Record<string, string> = { b0: 'a saját Shipyard Skulker', b1: 'az ellenfél Shipyard Skulkere', b2: "a saját Doran's Ring", b3: "az ellenfél Doran's Ringje",
  b4: 'a saját Vanguard Sergeant', b5: 'az ellenfél Vanguard Sergeantje', b6: 'a saját Recruit', b7: 'az ellenfél Recruitja', b8: 'a vizsgált lap', LA: 'a legended', LB: 'az ellenfél legendje',
  F0: 'az 1. battlefield', s1: 'az ellenfél Gust spellje a chainen' };
/** A próba-pálya egy mondatban (a táblázat jelmagyarázata alatt). */
export const MT_BOARD = 'Próba-pálya: az 1. battlefielden a saját Shipyard Skulker (#1) és Recruit (#1), az ellenfél Shipyard Skulkere (#2), Vanguard Sergeantje (#2) és Recruitja (#2); a base-ben a saját Vanguard Sergeant (#1), valamint a két Doran\'s Ring gear (#1 a tiéd, #2 az ellenfélé). Az 1. battlefieldet te kontrollálod, a 2. battlefield üres, és senki nem kontrollálja. Te vagy a soron lévő játékos.';

/** The "Banish és visszajátszás" row plays the banished card back during a resolve: an open rule question (flag 2), shown under every table. */
export const MT_REPLAY_F2 = 'A "Banish és visszajátszás" sor a visszajátszással számol (1. értelmezés). Nyitott kérdés (flag 2): hatásból, resolve közben kijátszott lapnál számít-e a 358.4 időzítés (420.3). 1. értelmezés: nem (420.3.a), a banishelt lap visszakerül, ahogy a sor mutatja. 2. értelmezés: igen (420.3.b, 358.4, 309.1.a): amíg a chain nem üres, [Reaction] nélküli lap nem játszható ki, így a banishelt lap nem tér vissza.';

const RES: ChainStep = { k: 'res' } as ChainStep;
/** Az időpont szerinti helyzet: 0 = az effekt a chainre kerülés előtt (utána resolve-ol), 1 = a chainen, a resolve előtt, 2 = a resolve után. */
export function mtSpec(b: MtBase, e: ChainStep[], t: number, d?: string): GenSpec {
  const s = t === 0 ? [...b.pre, ...e, ...e.map(() => RES), b.S] : t === 1 ? [...b.pre, b.S, ...e] : [...b.pre, b.S, RES, ...e];
  const dd = d || b.d;
  return { l: b.l, ...(b.f ? { f: b.f } : {}), ...(dd ? { d: dd } : {}), ...(b.x && b.x.length ? { x: b.x } : {}), ...(b.c2 ? { c2: b.c2 } : {}), s: JSON.parse(JSON.stringify(s)) };
}

/** A chunk egy lapjának blokkjai olvasható alakban. */
export function mtDecode(ch: MtChunk, name: string): MtBlock[] | null {
  const bl = ch.C[name]; if (!bl) return null;
  return bl.map((b) => ({ ab: b.ab, ...(b.k ? { k: b.k } : {}), ...(b.ch ? { ch: b.ch } : {}), ...(b.nc ? { nc: b.nc } : {}), ...(b.pb ? { pb: b.pb } : {}), ...(b.b && (b.b.S as { tg?: string[] }).tg?.length ? { tg: ((b.b.S as { tg?: string[] }).tg || []).map((x) => MT_PROBE[x] || x) } : {}), rows: b.rows.map(([e, o, cs]) => ({ e: MT_EFF[e] + (o ? ' (' + o + ')' : ''),
    c: cs.map((c, t) => { const [k, r, w, f] = ch.D[c.i]; return { k, r, w, f, ...(c.l ? { l: c.l } : {}),
      ...(c.s ? { s: c.s } : c.e && b.b ? { s: mtSpec(b.b, c.e, t, c.d) } : {}) }; }) })) }));
}

/** A lap chunkja: a név egyszerű hash-e (a kezdő letöltésben nincs névlista). */
export const MT_CHUNKS = 24;
export function mtChunkOf(name: string): number {
  let h = 0; for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return h % MT_CHUNKS;
}
