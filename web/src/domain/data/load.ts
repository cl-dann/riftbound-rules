import { CARDS, init, mergeDetails } from './store';
import type { SynGraph } from '../synergy/graph';
import type { SynergyData } from '../synergy/features';
import type { Card } from './schema';

/** Az adat külön chunkokban töltődik (cards, rules, meta), így az app héja azonnal megjelenik. */
export async function loadData() {
  const [cards, rules, meta] = await Promise.all([
    import('../../generated/cards.json').then((m) => m.default),
    import('../../generated/rules.json').then((m) => m.default),
    import('../../generated/meta.json').then((m) => m.default),
  ]);
  const D = { cards, rules, ...(meta as Record<string, unknown>) };
  init(D);
  return D;
}

/** A kártyák részletei (jegyzetek, Gyakori kérdések, Röviden, nyomatok) külön chunkban; minden felhasználó megvárja
    (a lusta nézetek, a kártyamodál, a lista nézet részletei), az app a kezdő renderelés után a háttérben elindítja. */
let details: Promise<void> | null = null;
export const loadDetails = () => (details ||= import('../../generated/cards-detail.json').then((m) => mergeDetails(m.default as Partial<Card>[])));

/** A Tanulás modul tartalma csak a nézet megnyitásakor töltődik be. */
export const loadLearn = () => import('../../generated/learn.json').then((m) => m.default as unknown);

/** A PDF fontjai csak a PDF készítésekor töltődnek be. */
export const loadFonts = () => import('../../generated/fonts.json').then((m) => m.default);

/** A lapok közötti kapcsolatok gráfja (synergy.json, build időben, domain/synergy/features.ts) és a kezelője külön chunkban,
    csak a kártya-ablak "Együtt működik" blokkja és a deck ajánlásai töltik be. */
let synergy: Promise<SynGraph> | null = null;
export const loadSynergy = () => (synergy ||= Promise.all([import('../../generated/synergy.json'), import('../synergy/graph')])
  .then(([d, g]) => new g.SynGraph(d.default as unknown as SynergyData, CARDS)));
