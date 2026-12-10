/* Activated ability with modes the analyzer does not split (Udyr, Wildman: "Spend my buff: Choose one you've not chosen this turn"
   with "* " mode lines). The mode is chosen when the ability is activated (355.3); the modes that refer to the source ("me", "my",
   "here") are Ignored once the source has left the board (359.3.e.6, 359.3.e.12), the others resolve the same way. */
const MODE_LINE = /^\s*[-*\u2013\u2014]\s+/;
const SELF = /\b(?:me|my|I|here)\b/;

/** The modes of the "choose one" line in the card text, when only some of them refer to the source; otherwise null. */
export function srcModes(txt: string | null | undefined, eff: string): { all: string[]; self: string[] } | null {
  if (!/\bchoose one\b/i.test(eff)) return null;
  const L = String(txt || '').split('\n'); const hi = L.findIndex((l) => /\bchoose one\b/i.test(l)); if (hi < 0) return null;
  const all: string[] = []; for (let k = hi + 1; k < L.length && MODE_LINE.test(L[k]); k++) all.push(L[k].replace(MODE_LINE, '').trim());
  const self = all.filter((m) => SELF.test(m));
  return self.length && self.length < all.length ? { all, self } : null;
}

const quote = (ms: string[], sep = ', ') => ms.map((m) => '"' + m + '"').join(sep);

/** Cell text when the source has left the board before the ability resolves. */
export const srcModesCell = (m: { all: string[]; self: string[] }) => 'a mód az aktiváláskor dől el (355.3): ' + quote(m.self)
  + ' a forrásra hivatkozik, ezért Ignored, mert a forrás már nincs a boardon (359.3.e.6, 359.3.e.12); a többi mód (' + quote(m.all.filter((x) => !m.self.includes(x))) + ') ugyanígy lefut';

/** Scenario step for the same situation. */
export const srcModesStep = (m: { all: string[]; self: string[] }) => 'A mód az aktiváláskor dől el (355.3). Ha ' + quote(m.all.filter((x) => !m.self.includes(x)), ' vagy ')
  + ' volt a választott mód, az lefut, mert nem hivatkozik a forrásra. Ha ' + quote(m.self, ' vagy ') + ', az Ignored, mert a forrásra hivatkozik, és a forrás már nincs a boardon (359.3.e.6, 359.3.e.12).';
