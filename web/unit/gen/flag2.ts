/* Open rule questions (flag 2) the generators must not decide: the table cell and the scenario step show both readings.
   re: the instruction the question is about; exec: the question stands even when the analyzer executes the instruction.
   Since 2026-12-12 (tools/HANDOFF.md, "Döntések") only a real tie stays flag 2; none is left at the moment. */
export type Flag2 = { re: RegExp; exec: boolean; q: string; i1: string; i2: string };

/* Decided 2026-12-11 (tools/HANDOFF.md, "Döntések"), no longer flag 2: Call to Battle (the second move) and Shadow Dash (the +1 Might
   "there") are linked to the Move, Ignored with it (359.3.e.14, 359.3.e.14.a). */
export const FLAG2: Record<string, Flag2> = {};

/** The open question as one cell or step text. */
export const flag2Text = (f: Flag2) => 'nyitott kérdés (flag 2): ' + f.q + ' 1. értelmezés: ' + f.i1 + ' 2. értelmezés: ' + f.i2;

/* D4 (best reading, 2026-12-12): a card played while an effect resolves is played; 358.4 does not stop it (420.3.a, 312.1.b.1, the
   examples 355.17.a, 355.17.b and 420.3.b.2). re: the instruction that plays the card; the cell and the step name the derivation. */
export const D4_PLAY: Record<string, RegExp> = {
  'Clocktower Guardian': /\bplay it\b/i,
  'Rift Herald': /\bPlay a unit from your hand to your base\b/i,
  'Blind Fury': /\bplay it\b/i,
  'Drakehound Packmaster': /\bplay it\b/i,
  'Arcane Shift': /\bits owner plays it\b/i,
  Chronobreak: /\bplays? that unit back\b/i,
  'Cursed Sarcophagus': /\bplay a unit banished with this\b/i,
  'Dazzling Aurora': /\bplay it\b/i,
  'Death from Below': /\bplay this from your trash\b/i,
  'Dancing Grenade': /\bplay this spell again\b/i,
  'Dockside Lock-Up': /\bplay the banished card\b/i,
  'Ava Achiever': /\bplay a card with \[Hidden\] from your hand\b/i,
  'Fizz, Trickster': /\bplay a spell from your trash\b/i,
  'Glasc Mixologist': /\bplay a unit with cost no more than\b/i,
  "Kai'Sa, Evolutionary": /\bplay a spell from your trash\b/i,
  Kharox: /\bplay it, ignoring its cost\b/i,
  'Last Rites': /\bplay a unit from your trash\b/i,
  Soulgorger: /\bplay a unit from your trash\b/i,
  'Spectral Matron': /\bplay a unit costing no more than\b/i,
  'Tail-Cloaked Matriarch': /\bPlay it to your base\b/i,
  'The Harrowing': /\bPlay a unit from your trash\b/i,
  Transpositionist: /\bplay a unit with less Might\b/i,
  'Undying Loyalty': /\bPlay a unit with cost no more than\b/i,
  'Baited Hook': /\bplay it, ignoring its cost\b/i,
  'Bone Skewer': /\bThey play that unit\b/i,
  'Ekko, Revolutionary': /\bplay me to your base\b/i,
  'Flame Chompers': /\bto play me\b/i,
  'Forbidden Technique': /\bplay this from your trash\b/i,
  'Heedless Resurrection': /\bPlay a unit from your trash\b/i,
  'Here to Help': /\bplay a unit from hand\b/i,
  'Immortal Phoenix': /\bto play me from your trash\b/i,
  'Meticulous Restorationist': /\bplay me from your trash\b/i,
  'Nocturne, Horrifying': /\bplay me for\b/i,
  'Portal Rescue': /\bits owner plays it\b/i,
  'Promising Future': /\beach player plays those cards\b/i,
  Reinforce: /\bthen play it\b/i,
  "Rek'Sai, Swarm Queen": /\bthen play it\b/i,
  "Rek'Sai, Void Burrower": /\bthen play it\b/i,
  'Rell, Magnetic': /\bplay an Equipment\b/i,
  'Remember the Fallen': /\bPlay up to 3 units\b/i,
  'Rumble, Hotheaded': /\bplay a Mech from your trash\b/i,
  'Sprite Fountain': /\bSprite unit token\b|\bplay effect\b/i,
  'Temporal Breach': /\bits owner plays it\b/i,
  'The Zero Drive': /\bPlay all units banished\b/i,
  'Thrill of the Hunt': /\bits owner plays it\b/i,
  'Undying Legion': /\bplay me from your trash\b/i,
  'Void Rush': /\bthen play it\b/i,
  'Wild Claw': /\band play it\b/i,
};
export const D4_WHY = 'levezetés: a hatás közbeni kijátszás megtörténik, 420.3.a, 312.1.b.1, 420.3.b.2';
