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

- Ág: `forgatokonyvek` (a main cc65cb1 utáni állapotából).
- Feladat: minden lapra (805, amelyiknek van Interakciók esete) 1-3 forgatókönyv valós ellenlappal, futtatható Chain helyzettel,
  unit teszttel; ahol az elemző nem futtatja, szöveges, és listázva. Kötegek: 1. S és A legendek, lapjaik, versenydeckek gyakori
  lapjai; 2. B és C legendek és lapjaik; 3. a többi domainenként. Köteg végén helyi verify, 100-150 laponként merge a mainre.
- Kész: generátor `web/unit/gen/scgen.gen.ts` (futtatás: `BATCH=1|2|3 [DOMS=Fury,Calm] npx vitest run --config
  unit/gen/vitest.config.ts unit/gen/scgen.gen.ts`), kimenet `web/src/domain/chain/scenarios/sc_1..3.json` (tömör helyzet,
  `domain/chain/genScenarios.ts` `genCs`), elvárt eredmény `web/unit/gen/expect_1..3.json`, teszt `unit/forgatokonyvek.test.ts`.
  Archetípusok: counter (Not So Fast, Defy, Hush, Wind Wall), célpont eltávolítása (Retreat, Gust), forrás eltávolítása
  (Star-Crossed), halál és Deathknell (Vengeance), Deflect, kill (Vengeance, An Offer You Can't Refuse), válasz spellre (Gust,
  Vengeance ellen), erőforrást adó ability (Falling Star, Retreat), legend saját hatása. Nincs forgatókönyv, ahol az elemző nem
  szabályos lépést, hiányzó adatot, "nem követi" vagy feltételezés sort ad, vagy egy "if" feltételt nem értékel ki.
  Teljes állapot (mindhárom köteg): 998 futtatható forgatókönyv 763 lapon, 38 szöveges (28 battlefield, 10 kézzel írt).
  Engine: a "move me" utasítás Ignored, ha a forrás már nincs a boardon (359.3.e.6, 359.3.f.2).
- Mintavétel (20 lap kötegenként): 1. köteg 15/20 jó, a hibák (esemény-objektumos trigger kézi lépésből, Star-Crossed a célpontot
  is elvitte, "move me" a kézből) javítva; 2. köteg 17/20 (Akali "can't be chosen", Ivern ellenőrizetlen feltétel: kiszűrve,
  Akali szöveges); 3. köteg 18/20 (Level trigger, költség-sor a listában: javítva).
- Merge-terv: 1. köteg (115 lap), 2. köteg (130), 3. köteg három részben: Fury+Calm, Mind+Body, Chaos+Order+domain nélküli.
- Következő lépés: a mainen: 1. köteg (c127425), 2. köteg (1423ebc), 3a Fury és Calm (01d8480); 3b (Mind, Body) verify zöld, merge; utána `BATCH=3 DOMS=Fury,Calm`, verify, merge, majd `DOMS=Fury,Calm,Mind,Body`, végül a teljes 3. köteg.
- Nyitott döntés: B és C legend lista nincs a repóban; a 2. köteg = a nem S és A legendek és lapjaik.
- Tesztek: `unit/forgatokonyvek.test.ts` zöld (1. köteg).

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
