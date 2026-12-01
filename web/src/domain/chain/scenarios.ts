/* Kézi interakciós forgatókönyvek a kártya-ablak "Interakciók" részéhez: valós lap, valós ellenhatás, betölthető Chain helyzet.
   Minden forgatókönyvet az elemző lefuttat; a unit teszt (unit/interakciok.test.ts) a leírt eredményt ellenőrzi. A kártya-ablak a
   Példák (hardExamples.ts) azon kérdéseit is megmutatja, amelyekben a lap szerepel. */
import type { ChainState, ChainStep } from './state';

export type Scenario = {
  id: string; cards: string[]; q: string; a: string; refs: string; flag: 0 | 1 | 2;
  cs: () => ChainState; expect: { items: string[]; st?: Record<string, string[]>; obj?: Record<string, Record<string, unknown>> };
};
const base = (o: Partial<ChainState>): ChainState => ({ lg: { A: '', B: '' }, bf: [{ n: '', c: 'A' }, { n: '', c: '' }], bd: [], steps: [], hand: { A: [], B: [] }, ch: { A: '', B: '' }, ...o });
const ball = (mode: number): ChainStep => ({ k: 'card', n: 'The Ball', pl: 'A', from: 'hand', loc: 'bf0', tg: [], ext: {}, mode });
const ballCs = (mode: number) => () => base({ turn: 'A', lg: { A: 'Orianna, Lady of Clockwork', B: "Kai'Sa, Daughter of the Void" },
  bd: [{ n: 'Ravenbloom Prefect', pl: 'B', loc: 'bf0' }, { n: 'Ravenbloom Student', pl: 'B', loc: 'bf0' }, { n: 'Orianna, Exquisite', pl: 'A', loc: 'bf0' }],
  steps: [ball(mode), { k: 'res' }] });

export const SCENARIOS: Scenario[] = [
  {
    id: 'ball-prefect-deal', cards: ['The Ball', 'Ravenbloom Prefect'], flag: 1,
    q: 'A The Ballt egy battlefieldre játszod, a play triggerén a "Deal 2 to enemy units here" módot választod. Az ellenfél Ravenbloom Prefectje erre banisheli a Ballt. Kap valaki damage-et?',
    a: 'A két trigger egyszerre keletkezik; előbb te teszed fel a sajátodat, utána az ellenfél, ezért a Prefect resolve-ol előbb (383.3.d.1). A mód a Ball triggerének chainre tételekor eldőlt, utólag nem cserélhető (355.3). A Prefect banisheli a Ballt és önmagát (428). A Ball triggere ettől még lefut, mert a chainen lévő trigger független a forrástól. A "here" viszont a végrehajtáskor a forrás helyét kérdezi, ami már nincs, ezért null, és az utasítás Ignored (359.3.f.2, 359.3.e.12). A 359.3.e.13 visszatekintés itt nem segít, mert nem ez az ability mozdította el a Ballt. Senki nem kap damage-et.',
    refs: '383.3.d.1, 355.3, 428, 359.3.f.2, 359.3.e.12, 359.3.e.13', cs: ballCs(1),
    expect: { items: ['Ravenbloom Prefect triggere', 'The Ball (play trigger)'], st: { 'The Ball (play trigger)': ['ignored'] } },
  },
  {
    id: 'ball-prefect-draw', cards: ['The Ball', 'Ravenbloom Prefect'], flag: 1,
    q: 'Ugyanez, de a Ball triggerén a "Draw 1" módot választod. Húzol, ha a Prefect banisheli a Ballt?',
    a: 'Igen. A "Draw 1" nem hivatkozik a forrásra (nincs "here", "my" vagy "me"), ezért a forrás eltűnése nem érinti, a trigger lefut, és húzol 1 lapot (359.3.f.1, 414). A két mód közül csak az fut le, amelyiket a chainre tételkor választottad (355.3): a forrás elvesztése nem teszi lehetővé, hogy utólag a húzásra válts.',
    refs: '359.3.f.1, 414, 355.3', cs: ballCs(0),
    expect: { items: ['Ravenbloom Prefect triggere', 'The Ball (play trigger)'], st: { 'The Ball (play trigger)': ['executed'] } },
  },
  {
    id: 'orianna-unit-gear', cards: ['Orianna, Lady of Clockwork', 'The Ball', 'Star-Crossed'], flag: 1,
    q: 'A Main Phase elején Orianna, Lady of Clockwork triggerével a battlefielden álló The Ballt választod. Mi lesz a Ballal, és mit tehet vele az ellenfél?',
    a: 'A "you may pay [1]" döntés és a gear kiválasztása a chainre tételkor történik, a gear célpont (383.3.a, 355.7). Resolve-kor a The Ball unit gear lesz, a Mightja az Energy költsége, 5 (178.1.a.1). Mostantól unit is, ezért unitot választó hatás választhatja: az ellenfél Star-Crossed lapja a saját unitja mellett a Ballt is a kezedbe küldi (056.2).',
    refs: '383.3.a, 355.7, 178.1.a.1, 056.2',
    cs: () => base({ turn: 'A', lg: { A: 'Orianna, Lady of Clockwork', B: "Kai'Sa, Daughter of the Void" },
      bd: [{ n: 'The Ball', pl: 'A', loc: 'bf0' }, { n: 'Vanguard Sergeant', pl: 'B', loc: 'bf0' }],
      steps: [{ k: 'tg', src: 'LA', ti: 0, pl: 'A', tg: ['b0'] }, { k: 'res' }, { k: 'card', n: 'Star-Crossed', pl: 'B', from: 'hand', tg: ['b1', 'b0'], ext: {} }] }),
    expect: { items: ['Orianna, Lady of Clockwork triggere', 'Star-Crossed'], st: { 'Orianna, Lady of Clockwork triggere': ['executed', 'executed'] }, obj: { b0: { zone: 'hand' } } },
  },
];

/** Az Orianna lapok kézzel írt interakciós megjegyzései (a forgatókönyvek mellett, ahol az elemző a helyzetet nem modellezi). */
export const NOTES: Record<string, [string, string, number?][]> = {
  'The Ball': [
    ['A play és a move trigger módját a chainre tételkor választod; resolve-kor csak az fut le.', '355.3'],
    ['Ha a Ballt a resolve előtt kézbe küldik, banisholják vagy megölik: a "Draw 1" mód lefut, a "Deal 2 to enemy units here" mód Ignored, mert a "here" a végrehajtáskor null.', '359.3.f.2, 359.3.e.12'],
    ['Unit gearként (Orianna, Lady of Clockwork) mozgatva a move trigger az új helyen keletkezik; ha a resolve előtt elmozdítják, a "here" az akkori helye, nem a régi.', '359.3.f.2'],
    ['Deploy: a battlefielden marad, a cleanup nem recall-olja; ha az ellenfél ott holdol, meghal.', '830.1.b.3, 830.1.b'],
  ],
  'Orianna, Lady of Clockwork': [
    ['A Main Phase eleji trigger "you may" döntése és a friendly gear kiválasztása is a chainre tételkor történik, mert a választott gear célpont. Ha a gear a resolve előtt elhagyja a boardot, az utasítás Ignored.', '383.3.a, 355.7, 355.8, 359.3.e.6'],
    ['A választott gear unit gear lesz, Mightja az Energy költsége; az ellenfél unitként célozhatja (például Gust, ha legfeljebb 3 Might).', '178.1.a.1, 355.8'],
    ['Nyitott kérdés: mi lesz a battlefielden álló unit gearrel, amikor a hatás véget ér. 1. értelmezés: unitként nem állhatott ott, a cleanup recall-olja. Eredmény: a base-be kerül. 2. értelmezés: Deploy gearként (The Ball) a battlefielden maradhat. Eredmény: ott marad. Versenyen a head judge dönt, a Tournament Rules szerint az ő döntése végleges.', '391.5.b, 830.1.b.3, 323.6', 2],
  ],
  'Orianna, Exquisite': [
    ['Combat damage-et csak akkor oszt, ha a battlefieldjén friendly gear áll; ha a gearet a combat előtt eltávolítják, nem sebez.', '363, 467'],
    ['A Shield csak védekezéskor ad +1 Mightot.', '814'],
  ],
  'Orianna, Mechanical Marvel': [
    ['A kedvezmény körönként egyszer jár, és csak amíg Orianna battlefielden áll; ha előtte elmozdítják, a gear teljes áron jön.', '386.3, 356'],
  ],
};
