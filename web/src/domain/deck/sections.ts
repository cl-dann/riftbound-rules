/* A decklista szekciófejléce és a deck része (Core Rules 103): egy helyen, hogy a legalitás, a builder, az ár, a görbe és
   a PDF ugyanazt a szekciót ugyanannak tekintse. A fejléc kis- és nagybetűtől, szóköztől és többes számtól független
   ("Main Deck", "MainDeck", "Main"; "Rune Pool", "Runes"; "Champion", "Chosen Champion"). Ismeretlen fejléc (vagy a fejléc
   nélküli "Lista") egyik részhez sem tartozik. */
export type SecKind = 'legend' | 'champion' | 'main' | 'battlefield' | 'rune' | 'side';

/** A szekció kanonikus sorrendje és neve, ahogy a builder kiírja. */
export const SEC_ORDER: [SecKind, string][] = [['legend', 'Legend'], ['champion', 'Champion'], ['main', 'MainDeck'], ['battlefield', 'Battlefields'], ['rune', 'Rune Pool'], ['side', 'Sideboard']];

export function secKind(name: string): SecKind | null {
  const s = name.toLowerCase();
  if (s.includes('legend')) return 'legend';
  if (s.includes('champion')) return 'champion';
  if (s.includes('side')) return 'side';
  if (s.includes('battle')) return 'battlefield';
  if (s.includes('rune')) return 'rune';
  if (s.includes('main') || s.includes('deck')) return 'main';
  return null;
}
