/* Open rule questions (flag 2) the generators must not decide: the table cell and the scenario step show both readings.
   re: the instruction the question is about; exec: the question stands even when the analyzer executes the instruction. */
export type Flag2 = { re: RegExp; exec: boolean; q: string; i1: string; i2: string };

export const FLAG2: Record<string, Flag2> = {
  'Call to Battle': { re: /\bsame battlefield\b/i, exec: false, q: 'a második mozgatás ("same battlefield") linked instruction-e (359.3.e.14).',
    i1: 'igen, ha az első mozgatás Ignored, ez is Ignored (359.3.e.14.a).', i2: 'nem, a második mozgatás önálló, az ellenfél a saját unitját ettől függetlenül mozgatja.' },
  'Clocktower Guardian': { re: /\bplay it\b/i, exec: true, q: 'hatásból, resolve közben kijátszott lapnál számít-e a 358.4 időzítés (420.3).',
    i1: 'nem (420.3.a): a kijátszás a lap szövege szerint megtörténik.', i2: 'igen (420.3.b, 358.4): Reaction nélküli lap nem játszható ki, amíg a chain nem üres, így ez az utasítás nem hajtódik végre.' },
  'Blind Fury': { re: /\bplay it\b/i, exec: true, q: 'hatásból, resolve közben kijátszott lapnál számít-e a 358.4 időzítés (420.3).',
    i1: 'nem (420.3.a): a felfedett lap a lap szövege szerint kijátszható.', i2: 'igen (420.3.b, 358.4): [Reaction] nélküli lap nem játszható ki, amíg a chain nem üres, így ez az utasítás nem hajtódik végre.' },
  'Drakehound Packmaster': { re: /\bplay it\b/i, exec: true, q: 'hatásból, resolve közben kijátszott lapnál számít-e a 358.4 időzítés (420.3).',
    i1: 'nem (420.3.a): a felfedett lap a lap szövege szerint kijátszható.', i2: 'igen (420.3.b, 358.4): [Reaction] nélküli lap nem játszható ki, amíg a chain nem üres, így ez az utasítás nem hajtódik végre.' },
  'Arcane Shift': { re: /\bits owner plays it\b/i, exec: true, q: 'hatásból, resolve közben kijátszott lapnál számít-e a 358.4 időzítés (420.3).',
    i1: 'nem (420.3.a): a banishelt unit a lap szövege szerint visszakerül.', i2: 'igen (420.3.b, 358.4): [Reaction] nélküli unit nem játszható ki, amíg a chain nem üres, így a banishelt unit nem tér vissza.' },
  'Shadow Dash': { re: /\bexactly two units there\b/i, exec: false, q: 'jár-e a +1 Might, ha a Move Ignored ("there", 359.3.e.14).',
    i1: 'nem: a "there" a Move-hoz kapcsolt utasítás, a Move Ignored állapotában ez is Ignored (359.3.e.14.a).', i2: 'igen: a "there" a kijátszáskor választott célhely (355.4), amely a resolve-kor is ismert (359.3.f.2); ha ott pontosan két unitod van, a +1 jár.' },
  Chronobreak: { re: /\bplays? that unit back\b/i, exec: true, q: 'hatásból, resolve közben kijátszott lapnál számít-e a 358.4 időzítés (420.3).',
    i1: 'nem (420.3.a): a unitok a lap szövege szerint visszakerülnek.', i2: 'igen (420.3.b, 358.4): Reaction nélküli unit nem játszható ki, amíg a chain nem üres, így a banishelt unitok nem térnek vissza.' },
  'Cursed Sarcophagus': { re: /\bplay a unit banished with this\b/i, exec: true, q: 'hatásból, resolve közben kijátszott lapnál számít-e a 358.4 időzítés (420.3).',
    i1: 'nem (420.3.a): a banishelt unit kijátszható.', i2: 'igen (420.3.b, 358.4): az ability a chainen van, [Reaction] nélküli unit nem játszható ki, így ez az utasítás nem hajtódik végre.' },
  'Dazzling Aurora': { re: /\bplay it\b/i, exec: true, q: 'hatásból, resolve közben kijátszott lapnál számít-e a 358.4 időzítés (420.3).',
    i1: 'nem (420.3.a): a felfedett unit kijátszható.', i2: 'igen (420.3.b, 358.4): a trigger a chainen van, [Reaction] nélküli unit nem játszható ki, és a Banishmentben marad.' },
  'Death from Below': { re: /\bplay this from your trash\b/i, exec: true, q: 'hatásból, resolve közben kijátszott lapnál számít-e a 358.4 időzítés (420.3).',
    i1: 'nem (420.3.a): a lap a reflexív trigger resolve-jakor a trashből kijátszható.', i2: 'igen (420.3.b, 358.4): a reflexív trigger a chainen van, a [Reaction] nélküli lap nem játszható ki, és a trashben marad.' },
  'Dancing Grenade': { re: /\bplay this spell again\b/i, exec: true, q: 'hatásból, resolve közben kijátszott lapnál számít-e a 358.4 időzítés (420.3).',
    i1: 'nem (420.3.a): a spell a saját resolve-ja közben újra kijátszható.', i2: 'igen (420.3.b, 358.4): a resolve közben a chain nem üres, a [Reaction] nélküli spell nem játszható ki újra, és a trashbe kerül.' },
  'Dockside Lock-Up': { re: /\bplay the banished card\b/i, exec: true, q: 'hatásból, resolve közben kijátszott lapnál számít-e a 358.4 időzítés (420.3).',
    i1: 'nem (420.3.a): a banishelt lap kijátszható.', i2: 'igen (420.3.b, 358.4): a hold trigger a chainen van, [Reaction] nélküli lap nem játszható ki, és a Banishmentben marad.' },
};

/** The open question as one cell or step text. */
export const flag2Text = (f: Flag2) => 'nyitott kérdés (flag 2): ' + f.q + ' 1. értelmezés: ' + f.i1 + ' 2. értelmezés: ' + f.i2;
