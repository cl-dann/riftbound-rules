/* A generált forgatókönyvek (scenarios/sc_*.json) Chain helyzete tömören: a közös alap-pálya nélkül, csak az eltérés.
   A generátor (unit/gen/scgen.gen.ts) és a kártya-ablak ugyanebből építi a helyzetet. */
import type { ChainState, ChainStep, BoardEntry } from './state';

/** Közös alap-pálya: b0 és b1 Shipyard Skulker (A és B, 1. battlefield), b2 és b3 Doran's Ring (base), b4 Vanguard Sergeant (A, base),
    b5 Vanguard Sergeant (B, 1. battlefield), b6 és b7 Recruit (A és B, 1. battlefield); a vizsgált lap, ha a pályán van: b8. */
export const GEN_BASE: BoardEntry[] = [
  { n: 'Shipyard Skulker', pl: 'A', loc: 'bf0' }, { n: 'Shipyard Skulker', pl: 'B', loc: 'bf0' }, { n: "Doran's Ring", pl: 'A', loc: 'base' }, { n: "Doran's Ring", pl: 'B', loc: 'base' },
  { n: 'Vanguard Sergeant', pl: 'A', loc: 'base' }, { n: 'Vanguard Sergeant', pl: 'B', loc: 'bf0' }, { n: 'Recruit', pl: 'A', loc: 'bf0' }, { n: 'Recruit', pl: 'B', loc: 'bf0' },
];
export const GEN_LG_A = "Kai'Sa, Daughter of the Void";
export const GEN_LG_B = "Rek'Sai, Void Burrower";
/** l: az A legendje, f: az 1. battlefield neve, d: az A facedown lapja az 1. battlefielden, x: a pálya további lapjai, s: a lépések, t: kinek a köre.
    c2: the controller of the 2nd battlefield (by default nobody controls it). */
export type GenSpec = { l: string; f?: string; d?: string; x?: BoardEntry[]; s: ChainStep[]; t?: 'A' | 'B'; c2?: 'A' | 'B' };
export function genCs(g: GenSpec): ChainState {
  return {
    lg: { A: g.l, B: g.l === GEN_LG_B ? GEN_LG_A : GEN_LG_B }, bf: [{ n: g.f || '', c: 'A', ...(g.d ? { fd: 'A', fdn: g.d } : {}) }, { n: '', c: g.c2 || '' }],
    bd: [...GEN_BASE, ...(g.x || [])], steps: g.s, hand: { A: [], B: [] }, ch: { A: '', B: '' }, turn: g.t || 'A',
  };
}
