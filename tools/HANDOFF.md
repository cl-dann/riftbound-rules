# Munkaállapot és döntések (állapot: 2026-12-01)

A projekt áttekintése, felépítése és az ellenőrzés módja az `AGENTS.md`-ben van. Ez a fájl a folyamatban lévő munkát,
a nyitott pontokat és a korábbi döntéseket rögzíti.

## Élesben (2026-11-30)

- Minden fül kész és élesben: Kártyák, Deck, Szabályzat (versenyformátum oldalakkal), Chain, How to Play, Practice,
  Fogalomtár; megosztható lapoldalak (`card/<slug>/`), sitemap.
- Kártyaadat: 1101 lap, rövid leírás és jegyzetek 22 ellenőrző kör után (két egymást követő hibátlan kör minden lapra),
  Gyakori kérdések minden lapnál (3940 pár, egy ellenőrző kör).
- Cardmarket árak: mind az 1405 nyomatnak és mind az 1101 lapnak van ára (a 2026-11-29-i price guide-on), kézi
  frissítés a `prices.yml`-lel.
- Tiltólista: a 2026-11-23-tól hatályos Radiance ban list a felületen mindenhol tiltottként jelenik meg (a `banf`
  dátum után a `store.ts` `init()` a lapot `ban: 1`-re állítja; rács, kártya-ablak, deck, legalitás, PDF).
- GitHub: a `main` az egyetlen tartós ág; munka helyi ágon, zöld `npm run verify` után `git merge --no-ff` a mainbe.
  PR nem kell, a felhasználó nem kér értesítést. Cél: 0 piros Actions futás.

## Folyamatban

Munkamód: kis lépések (15-20 perc), minden lépés végén WIP commit és push a munkaágra, és ennek a szakasznak a frissítése.
Folytatáskor előbb ez a szakasz, a `git log` és a `git status`.

- Ág: `mitortenik`. Feladat: "Mi történik, ha..." táblázat minden szöveges lapra (1086), abilitynként, effekttípus x időpont
  (mielőtt a chainre kerül, a chainen, resolve után), csak az alapfutástól eltérő sorok; kiváltja a gépi Interakciók blokkot.
  Kötegek: 1. legendek és meta lapok, 2. unitok, 3. gearek és equipment, 4. spellek és battlefieldek; mindegyik külön merge.
- Kész: generátor `web/unit/gen/mtgen.gen.ts` (`BATCH=1 npx vitest run --config unit/gen/vitest.config.ts unit/gen/mtgen.gen.ts`),
  kimenet `web/src/domain/chain/mitortenik/mt_1.json`, elvárt állapot `web/unit/gen/mtexpect_1.json`, teszt `unit/mitortenik.test.ts`,
  felület `Interactions.tsx` (táblázat, ha a lap benne van; különben a régi gépi blokk). 1. köteg: 185 lap, 89 lapon van sor.
  Effektek valós lapokkal: return (Star-Crossed), move (Flash), kill (Deathgrip), Might csökkentés (Mesmerize), célpont kézbe
  (Retreat, Gust), célpont Might (Mesmerize), prevent (Unyielding Spirit), counter (csak ha eltér), legendre: nem hat.
  "Mielőtt": a forrás zónája alapján (384.2, 365.1); "Resolve után": zónaváltásnál a forrásra adott hatás megszűnik (359.3.e.4).
- Hiányzik (következő lépések): folyamatos hatások (legend passzív, statikus, while), kulcsszavak, Equip és csatolt bónusz,
  battlefield conquer és hold, stun, recall, exhaust és ready, copy, Hidden, buff sorok; banish (Thrill of the Hunt) kivéve,
  mert az elemző az újrakijátszott új objektumra is végrehajtja a "me" utasítást (hiba, javítandó); flag 2 cellák (most 0).
- Nyitott döntés: a statikus hatások "a hatás közben" és "a hatás megszűnése" oszlopát az elemző nem számolja (nincs rá modell).
- 1. köteg állapota (2026-12-01): 185 lap, 141 sor, 369 cella, 0 nyitott kérdés; 89 lapon van eltérő sor, a többinél csak az
  összesítő mondat. Kézi mintavétel 30 lapon: javítás előtt 21/30 hibátlan (célpont-sor "nem triggerel" helyett "nem
  választható"; mozgatás "mielőtt" cella értelmetlen; az előre kijátszott Unyielding Spirit nem "megelőzve"); javítás után a
  ugyanazon 30 lapon 30/30, 4 cella üresen hagyva (a kézbe került célpontot a trigger-lépés nem utasítja el). Kezdő JS gzip 109 KB
  (előtte 108), a táblázat lusta chunk (mt_1: gzip 9 KB).
- Következő lépés: 2. köteg (unitok): a folyamatos hatás sor (staticRows, Falling Star próba) az 1. kötegben 0 találatot adott,
  mert a próba csak a damage-et és a Mightot nézi; unitokhoz bővíteni kell (saját unit Mightja a sorokban nem szerepel).
- Tesztek: teljes verify zöld (unit és golden 750, e2e 78).

## Nyitott pontok (forrás nélkül nem dönthetők el)

- Gyakori kérdések: a második ellenőrző kör még nem futott.
- Szövegezés: kézzel átírva 146 lap "Működés lépésenként" lépéssora (meta legendek, Champion és Signature lapjaik,
  a versenydeckek gyakori lapjai) és 59 lap Röviden szövege, valamint a 35 szónál hosszabb mondatok. Nem került sorra:
  a többi kb. 270 túl sok vesszős jegyzet és Gyakori kérdés, valamint a többi összetett lap (több instruction, trigger,
  replacement, választás, Legion, Level, Equip, copy) kézi átírása; ezeknél a gépi lépéssor látszik.
- A deck "Interakciós térkép" (`render/html/deck.ts`) a régi szövegmintákat használja: a szinergia gráf lusta chunk,
  a térkép szinkron HTML (deck golden), ezért az átállás nem egyszerű; nem módosult.
- Azir, Emperor of the Sands: az alap (sfd-197-221) és az Overnumbered (sfd-247-221) nyomat szövege eltér ("Your Sand
  Soldiers have [Weaponmaster]" és "Sand Soldiers you play have [Weaponmaster]"), errata cikk nem említi. Az oldal a
  hosszabb, újabb szöveget használja; hivatalos forrás nélkül nincs errata jelölés.
- Egy explicit `any` maradt: `web/src/features/chain/hooks/useChainLegality.ts` (`tInf`); a pontos típus a
  ChainEditor null-ellenőrzéseinek átírását kívánná.
- A `react-hooks/exhaustive-deps` 9 figyelmeztetése szándékos függőséglistákból jön (a CI-ban csak figyelmeztetés).
- Deck legalitás, a Core Rules nem dönt (flag 2): a Neeko, Blending In "choose up to 3 different legends" választását
  (103.1) a decklista nem követi, a Legend szekcióban továbbra is pontosan 1 legend lehet; a Battlefield-szám csak 1v1
  (Duel, 487.4.a) módra ellenőrzött, más módban a 103.5.a szerint eltér; a sideboard mérete és a példányszám-limit
  számítása a Tournament Rules része, csak tájékoztatás; a 2v2 tiltólista (Master Yi, Wuju Bladesman) figyelmeztetés,
  nem a Duel legalitás része.

## Ellenőrző körök (ha új kártyaadat jön)

- Lapállapot: egy lap kész, ha két egymást követő ellenőrzés hibátlannak találta. Csak a javított vagy új lapok mennek
  újra.
- Kompakt köteg: `python3 tools/audit/gen2.py K lista.json kötegszám` (a köteg a hivatkozott szabályok szövegét és
  példáit is tartalmazza), brief: `tools/audit/RBRIEF.md`, előszűrés: `tools/audit/lint.py`, ellenőrzés:
  `tools/audit/check.py`. A kimenet `src/data/audit/rNN_XX_out.json`, utána `src/build.sh`.
- Ellenőrző agentek kisebb modellen, egyszerre legfeljebb 4 és 6 között.
- Nyomtatott lapról leolvasás: `tools/img/IBRIEF.md`, `tools/img/CBRIEF.md`, eredmény a `src/data/audit/printed.json`.
- Practice szituációk: `python3 tools/learn/scenarios_build.py` (kiinduló pályák: `tools/learn/scenarios_v1.json`),
  utána export.

## Döntések (időrendben, a ma is érvényesek)

- 2026-11-15: menüszerepek. How to Play (végigolvasós kezdő útmutató), Practice (interaktív szituációk és haladó
  leckék), Fogalomtár (kereshető referencia). A "Tudástár" név megszűnt.
- 2026-11-15: a lapnál a közérthető Gyakori kérdések elöl, a technikus jegyzetek a lenyitható "Szabályi részletek"
  alatt (a technikus szöveg többféleképpen érthető).
- 2026-11-15: nincs PWA, nincs telepíthető vagy offline változat; csak a GitHub Pages oldal.
- 2026-11-19: nincs marketinges cím vagy szöveg; a Hunglish rendben.
- 2026-11-19: How to Play és Practice: nincs kvíz, nincs "Elolvastam" gomb, nincs haladásszámláló.
- 2026-11-19: Cardmarket ár kézi frissítéssel (`prices.yml`), ütemezés nélkül.
- 2026-11-20: a Practice a learnriftbound.gg /scenarios és /learn működését követi.
- 2026-11-23: GitHub Actions: ne legyenek elbukó futások; PR nélkül, helyi teljes ellenőrzés után közvetlenül a mainre.
- 2026-11-30: deck összefüggések. A legalitás, a "Melyik legenddel játszható" blokk, a builder szűrője, a kártya-ablak és
  a PDF ugyanazt a döntést adja; tiltott lapnál a blokk "tiltott", legend nélkül. A token nem kártya (185), a token
  Battlefield (Baron Pit, Brush) sem kerülhet a deckbe. A szekciófejlécet egy függvény osztályozza (`sections.ts`).
- 2026-11-30: lapok közötti kapcsolatok (Együtt működik). A gráf build időben készül (`scripts/synergy.mjs`, a Chain elemző
  mintáival), lustán töltődik; csak a lapszövegből (errata után) vagy a lap adataiból igazolható kapcsolat; alapból a közös
  legendben játszható lapok (`legendsFor`), a tiltott partner jelölve, a végén. A deck-építő ajánlása a legend Domain
  Identity-jén belül, tiltott lap nélkül; a "nincs kapcsolat" jelzés tájékoztatás, nem hiba.
- 2026-11-30: "Működés lépésenként" minden lapnál, a Chain elemzőből generálva (nem kézi szöveg), lusta chunk; a flag 2
  jegyzetek egységes szerkezetben, a Core Rules által eldöntött esetek flag 1-re javítva.
- 2026-12-01: Interakciók a kártya-ablakban: gépi esetek abilityként (csak a lapra érvényes, a Chain elemző felbontásából),
  kézi forgatókönyvek kipróbálható chainnel. Kézi forgatókönyv eddig: a The Ball két esete (Ravenbloom Prefect), plusz a Példák
  27 kérdése a benne szereplő lapoknál; az Orianna lapoknál kézi megjegyzések. A többi S és A legend kulcslapjaira laponként
  1-3 új forgatókönyv még nem készült.
- Nem kell (ne javasold újra): kártyakvíz, napi feladvány, húzási valószínűség, mintakéz, szabályzat verziódiff,
  könyvjelzők, Chainből szituáció.
