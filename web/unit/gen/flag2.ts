/* Open rule questions (flag 2) the generators must not decide: the table cell and the scenario step show both readings.
   re: the instruction the question is about; exec: the question stands even when the analyzer executes the instruction. */
export type Flag2 = { re: RegExp; exec: boolean; q: string; i1: string; i2: string };

export const FLAG2: Record<string, Flag2> = {
  'Call to Battle': { re: /\bsame battlefield\b/i, exec: false, q: 'a második mozgatás ("same battlefield") linked instruction-e (359.3.e.14).',
    i1: 'igen, ha az első mozgatás Ignored, ez is Ignored (359.3.e.14.a).', i2: 'nem, a második mozgatás önálló, az ellenfél a saját unitját ettől függetlenül mozgatja.' },
  'Clocktower Guardian': { re: /\bplay it\b/i, exec: true, q: 'hatásból, resolve közben kijátszott lapnál számít-e a 358.4 időzítés (420.3).',
    i1: 'nem (420.3.a): a kijátszás a lap szövege szerint megtörténik.', i2: 'igen (420.3.b, 358.4): Reaction nélküli lap nem játszható ki, amíg a chain nem üres, így ez az utasítás nem hajtódik végre.' },
  Chronobreak: { re: /\bplays? that unit back\b/i, exec: true, q: 'hatásból, resolve közben kijátszott lapnál számít-e a 358.4 időzítés (420.3).',
    i1: 'nem (420.3.a): a unitok a lap szövege szerint visszakerülnek.', i2: 'igen (420.3.b, 358.4): Reaction nélküli unit nem játszható ki, amíg a chain nem üres, így a banishelt unitok nem térnek vissza.' },
};

/** The open question as one cell or step text. */
export const flag2Text = (f: Flag2) => 'nyitott kérdés (flag 2): ' + f.q + ' 1. értelmezés: ' + f.i1 + ' 2. értelmezés: ' + f.i2;
