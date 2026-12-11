/* Open rule questions (flag 2) the generators must not decide: the table cell and the scenario step show both readings.
   re: the instruction the question is about; exec: the question stands even when the analyzer executes the instruction. */
export type Flag2 = { re: RegExp; exec: boolean; q: string; i1: string; i2: string };

/* Decided 2026-12-11 (tools/HANDOFF.md, "Döntések"), no longer flag 2: Call to Battle (the second move) and Shadow Dash (the +1 Might
   "there") are linked to the Move, Ignored with it (359.3.e.14, 359.3.e.14.a). */
export const FLAG2: Record<string, Flag2> = {
  'Clocktower Guardian': { re: /\bplay it\b/i, exec: true, q: 'hatásból, resolve közben kijátszott lapnál számít-e a 358.4 időzítés (420.3).',
    i1: 'nem (420.3.a): a kijátszás a lap szövege szerint megtörténik.', i2: 'igen (420.3.b, 358.4): Reaction nélküli lap nem játszható ki, amíg a chain nem üres, így ez az utasítás nem hajtódik végre.' },
  'Rift Herald': { re: /\bPlay a unit from your hand to your base\b/i, exec: true, q: 'hatásból, resolve közben kijátszott lapnál számít-e a 358.4 időzítés (420.3).',
    i1: 'nem (420.3.a): a kézben lévő unit a Deathknell resolve-jakor kijátszható.', i2: 'igen (420.3.b, 358.4): a Deathknell a chainen van, [Reaction] nélküli unit nem játszható ki, és a kezedben marad.' },
  'Blind Fury': { re: /\bplay it\b/i, exec: true, q: 'hatásból, resolve közben kijátszott lapnál számít-e a 358.4 időzítés (420.3).',
    i1: 'nem (420.3.a): a felfedett lap a lap szövege szerint kijátszható.', i2: 'igen (420.3.b, 358.4): [Reaction] nélküli lap nem játszható ki, amíg a chain nem üres, így ez az utasítás nem hajtódik végre.' },
  'Drakehound Packmaster': { re: /\bplay it\b/i, exec: true, q: 'hatásból, resolve közben kijátszott lapnál számít-e a 358.4 időzítés (420.3).',
    i1: 'nem (420.3.a): a felfedett lap a lap szövege szerint kijátszható.', i2: 'igen (420.3.b, 358.4): [Reaction] nélküli lap nem játszható ki, amíg a chain nem üres, így ez az utasítás nem hajtódik végre.' },
  'Arcane Shift': { re: /\bits owner plays it\b/i, exec: true, q: 'hatásból, resolve közben kijátszott lapnál számít-e a 358.4 időzítés (420.3).',
    i1: 'nem (420.3.a): a banishelt unit a lap szövege szerint visszakerül.', i2: 'igen (420.3.b, 358.4): [Reaction] nélküli unit nem játszható ki, amíg a chain nem üres, így a banishelt unit nem tér vissza.' },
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
  /* D4 (2026-12-11, alap): every card that plays a card while an effect resolves; outside the reviewed batches */
  'Ava Achiever': { re: /\bplay a card with \[Hidden\] from your hand\b/i, exec: true, q: 'hatásból, resolve közben kijátszott lapnál számít-e a 358.4 időzítés (420.3).',
    i1: 'nem (420.3.a): a [Hidden] lap a trigger resolve-jakor a kezedből kijátszható.', i2: 'igen (420.3.b, 358.4): a trigger a chainen van, [Reaction] nélküli lap nem játszható ki, és a kezedben marad.' },
  'Fizz, Trickster': { re: /\bplay a spell from your trash\b/i, exec: true, q: 'hatásból, resolve közben kijátszott lapnál számít-e a 358.4 időzítés (420.3).',
    i1: 'nem (420.3.a): a spell a trigger resolve-jakor a trashből kijátszható.', i2: 'igen (420.3.b, 358.4): a trigger a chainen van, [Reaction] nélküli spell nem játszható ki, és a trashben marad.' },
  'Glasc Mixologist': { re: /\bplay a unit with cost no more than\b/i, exec: true, q: 'hatásból, resolve közben kijátszott lapnál számít-e a 358.4 időzítés (420.3).',
    i1: 'nem (420.3.a): a unit a Deathknell resolve-jakor a trashből kijátszható.', i2: 'igen (420.3.b, 358.4): a Deathknell a chainen van, [Reaction] nélküli unit nem játszható ki, és a trashben marad.' },
  "Kai'Sa, Evolutionary": { re: /\bplay a spell from your trash\b/i, exec: true, q: 'hatásból, resolve közben kijátszott lapnál számít-e a 358.4 időzítés (420.3).',
    i1: 'nem (420.3.a): a spell a conquer trigger resolve-jakor a trashből kijátszható.', i2: 'igen (420.3.b, 358.4): a trigger a chainen van, [Reaction] nélküli spell nem játszható ki, és a trashben marad.' },
  Kharox: { re: /\bplay it, ignoring its cost\b/i, exec: true, q: 'hatásból, resolve közben kijátszott lapnál számít-e a 358.4 időzítés (420.3).',
    i1: 'nem (420.3.a): a választott unit az ellenfél trashéből kijátszható.', i2: 'igen (420.3.b, 358.4): a trigger a chainen van, [Reaction] nélküli unit nem játszható ki, és a trashben marad.' },
  'Last Rites': { re: /\bplay a unit from your trash\b/i, exec: true, q: 'hatásból, resolve közben kijátszott lapnál számít-e a 358.4 időzítés (420.3).',
    i1: 'nem (420.3.a): a unit a conquer vagy hold trigger resolve-jakor a trashből kijátszható.', i2: 'igen (420.3.b, 358.4): a trigger a chainen van, [Reaction] nélküli unit nem játszható ki, és a trashben marad.' },
  Soulgorger: { re: /\bplay a unit from your trash\b/i, exec: true, q: 'hatásból, resolve közben kijátszott lapnál számít-e a 358.4 időzítés (420.3).',
    i1: 'nem (420.3.a): a unit a play trigger resolve-jakor a trashből kijátszható.', i2: 'igen (420.3.b, 358.4): a trigger a chainen van, [Reaction] nélküli unit nem játszható ki, és a trashben marad.' },
  'Spectral Matron': { re: /\bplay a unit costing no more than\b/i, exec: true, q: 'hatásból, resolve közben kijátszott lapnál számít-e a 358.4 időzítés (420.3).',
    i1: 'nem (420.3.a): a unit a play trigger resolve-jakor a trashből kijátszható.', i2: 'igen (420.3.b, 358.4): a trigger a chainen van, [Reaction] nélküli unit nem játszható ki, és a trashben marad.' },
  'Tail-Cloaked Matriarch': { re: /\bPlay it to your base\b/i, exec: true, q: 'hatásból, resolve közben kijátszott lapnál számít-e a 358.4 időzítés (420.3).',
    i1: 'nem (420.3.a): a választott unit a trashből a base-be kijátszható.', i2: 'igen (420.3.b, 358.4): a trigger a chainen van, [Reaction] nélküli unit nem játszható ki, és a trashben marad.' },
  'The Harrowing': { re: /\bPlay a unit from your trash\b/i, exec: true, q: 'hatásból, resolve közben kijátszott lapnál számít-e a 358.4 időzítés (420.3).',
    i1: 'nem (420.3.a): a unit a spell resolve-jakor a trashből kijátszható.', i2: 'igen (420.3.b, 358.4): a spell a chainen van, [Reaction] nélküli unit nem játszható ki, és a trashben marad.' },
  Transpositionist: { re: /\bplay a unit with less Might\b/i, exec: true, q: 'hatásból, resolve közben kijátszott lapnál számít-e a 358.4 időzítés (420.3).',
    i1: 'nem (420.3.a): a unit az ability resolve-jakor kijátszható.', i2: 'igen (420.3.b, 358.4): az ability a chainen van, [Reaction] nélküli unit nem játszható ki.' },
  'Undying Loyalty': { re: /\bPlay a unit with cost no more than\b/i, exec: true, q: 'hatásból, resolve közben kijátszott lapnál számít-e a 358.4 időzítés (420.3).',
    i1: 'nem (420.3.a): a unit a spell resolve-jakor a trashből kijátszható.', i2: 'igen (420.3.b, 358.4): a spell a chainen van, [Reaction] nélküli unit nem játszható ki, és a trashben marad.' },
};

/** The open question as one cell or step text. */
export const flag2Text = (f: Flag2) => 'nyitott kérdés (flag 2): ' + f.q + ' 1. értelmezés: ' + f.i1 + ' 2. értelmezés: ' + f.i2;
