/* A lapok közötti kapcsolatok (szinergia) közös szövegkezelése: a lapszöveg mondatokra bontása. A build (features.ts) és a
   felület (graph.ts) ugyanezzel a függvénnyel bont, így a gráfban elég a mondat sorszámát tárolni, az idézet a lap
   hatályos szövegéből (txt) áll elő. */
import { stripRem } from '../chain/text';

/** Soronként a mondatok, az emlékeztető szöveg (zárójeles rész) nélkül. */
export const sentencesOf = (txt: string | null | undefined): string[][] =>
  (txt || '').split('\n').map((l) => stripRem(l).split(/(?<=[.!?])\s+(?=[A-Z[\-*])/).map((s) => s.trim()).filter(Boolean));

/** Mondat hivatkozás: sor * 16 + mondat (egy sorban legfeljebb 16 mondat van). */
export const qref = (line: number, sent: number) => line * 16 + sent;

/** A hivatkozott mondat a lap szövegéből; szöveg hivatkozásnál (tulajdonság, például "tag: Mech") maga a szöveg. */
export function quoteOf(txt: string | null | undefined, q: number | string): string {
  if (typeof q === 'string') return q;
  const s = sentencesOf(txt);
  return (s[q >> 4] || [])[q & 15] || '';
}
