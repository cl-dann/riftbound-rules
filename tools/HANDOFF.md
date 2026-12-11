# Munkaállapot és döntések (állapot: 2026-12-10)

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

Munkamód: kis lépések, minden lezárt lépés után helyi commit a `mitortenik` ágra, és ennek a szakasznak a frissítése. Push a munkaágra
kb. 40 laponként, zöld verify és lezárt átnézés után; merge a mainre kb. 150-200 laponként.
Folytatáskor előbb ez a szakasz, a `git log` és a `git status`.

- Ág: `mitortenik`. Feladat: "Mi történik, ha..." táblázat minden szöveges lapra (1086), abilitynként, effekttípus x időpont
  (mielőtt a chainre kerül, a chainen, resolve után), kiváltja a gépi Interakciók blokkot. Kötegek: 1. legendek és meta lapok
  (a mainen, 421f3d2), 2. unitok, 3. gearek és equipment, 4. spellek és battlefieldek; mindegyik külön merge.
- Kész ezen az ágon (WIP, még nincs a mainen):
  - Forgatókönyv-hozzárendelés (felhasználói hibajelzés, Orianna): `unit/resztvevok.ts` (`participants`): egy lap részt vesz,
    ha a triggere, abilityje vagy spellje az elemzés eleme, ha az elemzés kimondja, hogy (nem) triggerel vagy (nem) aktiválható,
    ha célpont vagy "each player" választás, vagy ha szöveg nélküli unitra (Shipyard Skulker) cserélve, illetve a legendet
    elhagyva az eredmény eltér. Példák: `src/domain/chain/scenarios/part.json` (generátor `unit/gen/part.gen.ts`), a kártya-ablak
    ebből szűr (régen a helyzet összes lapneve). Teszt: `unit/resztvevok.test.ts`, `unit/interakciok.test.ts`. Áthelyezés:
    a két The Ball forgatókönyv lekerült az Orianna, Lady of Clockwork és az Orianna, Exquisite lapról (3 hozzárendelés), a
    Példák közül 24 példánál 38 lap-hozzárendelés kiesett; a generált forgatókönyvek mind a saját lapjukon maradnak (0).
    Új forgatókönyv: `orianna-unit-gear` (a legend triggere a The Ballt unit gearré teszi, az ellenfél Star-Crossed-dal kézbe
    küldi). Az Exquisite és a Mechanical Marvel képességét (combat damage, költségcsökkentés) az elemző nem futtatja: ott a kézi
    megjegyzések maradnak.
  - Engine: Thrill of the Hunt "to any battlefield" a battlefieldre játssza vissza (eddig a base-be; `anyBf`); Lee Sin, Ascetic
    "any number of buffs" (427.1.b.2, `bun`); az "until ..." tagmondat nem célpont (`phrasesTxt`; Orianna, Dazzling Aurora);
    Orianna unit gear: a választott gear unit lesz, Might = Energy költség (178.1.a.1, `unitGear`, boardról távozáskor vissza).
    Golden változatlan. A "Thrill után a me utasítás az új objektumon" hiba nem reprodukálható: az elemző Ignored-ot ad, a régi
    generátor párosította rosszul a két azonos nevű elemet.
  - Generátor (a felhasználó pontosítása, 2026-12-01): az effekt minden objektumra hat, amelytől a lap hatása függ (forrás,
    célpont unit, választott gear; Orianna: a gear egy korábbi választásból már unit gear), a sor címe mondja meg, mire
    ("Return (a választott gearre (unit gear))"). Időzítés szerinti valós lapok: előtte és utána csak te játszhatsz (310.1.a:
    Retreat, Star-Crossed, Deathgrip, Hidden Blade, Thrill of the Hunt, Temporal Breach, Mesmerize, Rune Prison, An Offer You
    Can't Refuse), a chainen Reaction (Gust, Retreat, Star-Crossed, Deathgrip, Thrill, Mesmerize, Flash) és facedown Back Off
    (stun, 811.1.d.2). Kötelező sor: return, kill, banish a forrásra és a célpontra, spellnél counter és kontrollváltás; a többi
    (move, Might, stun) csak, ha a lap hatását érinti (nem triggerel, nem választható, Ignored, Negated, megszűnik, vagy az
    utasítások állapota eltér az alapfutástól). Halál-trigger (Deathknell, "When I die"): kill előtte "triggerel", return és
    banish "nem triggerel" (808.1.d, 428.2.a), a chainen és utána "nem fordulhat elő" (808.1.d.2). Legendnél külön "Legend"
    blokk. "Nem fordulhat elő" cella, ahol a kártyakészletben nincs ilyen lap (Reaction gear-eltávolítás, a teszt ellenőrzi).
    "Nem számolt" cella, ahol az elemző a választást nem követi célpontként (Tideturner, 3 cella).
  - 1. köteg újragenerálva: 185 lap, 499 sor, 1299 cella, 0 flag 2. Minta (ugyanaz a 30 lap, mintavevő szkripttel, LCG mag 7;
    a szkript nem maradt meg): az új generátor első futása 23/30 hibátlan (Azir, Ascendant és Akali: az alapfutással azonos sorok; LeBlanc,
    Evelynn, Seraphine, Lillia, Viktor: a legend sor hiányzott vagy rossz blokkban; Kennen, Keeper of Balance: a folyamatos
    hatás sora hiányzik; Tideturner: nem számolt cella), javítás után 27/30 (marad: Kennen folyamatos sora, Tideturner,
    Evelynn és Seraphine legend sora, mert a triggerüket a parser nem bontja).
  - Engine: Angler Beast "all units with 2 [S] or less" szűrő (`allScope.maxM`).
  - Kezdő JS gzip 99,8 KB (index), az mt_1 lusta chunk gzip 22 KB.
- Mind a négy köteg kész (2026-12-01): 1086 lap, 3038 sor, 7608 cella, 0 flag 2, 36 "nem számolt" cella (az elemző a
  választást nem követi célpontként: Tideturner, Mournful Spirit, Curtain Call és társai), 352 lapon csak az összesítő mondat.
  `BATCH=1..4`; a felület a lap kötegét tölti (`mtLoad`: előbb mt_1, különben típus szerint), gzip: mt_1 26, mt_2 51, mt_3 12,
  mt_4 33 KB; a kezdő letöltés nem változott. Folyamatos hatás blokk két oszloppal ("A hatás közben", "A hatás megszűnése"),
  csak ahol az elemző a hatást számolja (Falling Star próba). Equipment: a felszerelt unit kill, return, banish után "leválik".
  Minta (30 lap kötegenként, egyenletes lépésköz): 2. köteg 27/30 (Megatusk "your units here"
  nem lett Ignored, Sprite Queen "When you play me or at the start..." play triggernek számított, Imposing Challenger üres cella),
  javítás után 29/30; 3. köteg 28/30 (The Ball és Concert Poster play triggerénél hiányzott a forrás sora), javítás után 30/30
  (a The Ball "here" módja csak a forgatókönyvben); 4. köteg 26/30 (Blood Money "2 [S] or less" célpont, Lilting Lullaby counter
  sora, Amateur Recital hold trigger, Trifarian War Camp folyamatos hatás), javítás után 27/30.
- Engine ebben a körben még: "your units here" hatókör (`allScope`), "here" hivatkozás keyword adásnál (`kw`) Ignored, ha a forrás
  elhagyta a boardot.
- Javítás a jelentés után (2026-12-01): a "Banish" sor eddig Thrill of the Hunt volt (banish és visszajátszás); most a címe
  "Banish és visszajátszás (..., Thrill of the Hunt vagy Temporal Breach)". Végleges banish sor nincs: az egyetlen ilyen lap, a Burn
  Away, Action sebességű, és az elemző a "unit with 3 [S] or less or a gear" választást két kötelező célpontnak olvassa (javítandó,
  utána a sor visszatehető). Szabályszámok a generátor mintáiban: megmarad 340.1, 433.1.a; a statikus "megmarad" 142.2, 142.3;
  "nem aktiválható" 380 (eddig 365.1); a felszerelés leválása 719.5, 436.4.b, 436.1.e (eddig 143.5.b, ami a unittá váló gearről
  szól); célpontos "lefut" 359.3.e.5, 359.3.e.6; a return előtti "nem triggerel" halál-triggernél csak 808.1.d. 50 véletlen cella
  szúrópróbája (mag 12345): előtte 10/50 hibás hivatkozás, utána ugyanazon a 50 cellán 0/50, egy új 50-es
  mintán is 0/50. 2248 cella változott a 7608-ból.
- TELJES TÁBLÁZAT (kész, 2026-12-01; a felhasználó: "az összes kártyán az összes reakciót szeretném látni; ha az van rá írva, nem hat,
  akkor nem hat"): minden lapon (1086) minden abilityhez (trigger, activated ability, spell, folyamatos hatás, kulcsszó; 1557 blokk) mind
  a 15 effekt rögzített sorrendben (`MT_EFF`, `domain/chain/mtTable.ts`): Return, Recall, Kill, Banish (végleges), Banish és
  visszajátszás, Stun, Move, Exhaust és ready (az aktuális állapot megfordítása), Kontrollváltás, Might csökkentés, Counter, Prevent,
  Copy, Hidden és facedown, Buff és buff elvétele; forrásra és minden célpontra külön sor, ahol hathat (unit: 12 effekt, gear: return,
  kill, banish, exhaust és ready). 28663 sor, 67359 cella: hat 9758, nem hat 20515, nem fordulhat elő 31446, nem számolt 5640.
  - Generátor: `unit/gen/mtgen.gen.ts` (BATCH=1..4, utána PACK=1; a nyers kimenet `unit/gen/mtraw_*.json`, nem verziókezelt).
    Próba lapok: Retreat, Star-Crossed, Gust, Deathgrip + Tactical Retreat (recall), Possession, Hidden Blade, Burn Away (Dockside
    Lock-Up, ha a Might 3 fölött), Thrill of the Hunt, Temporal Breach, Back Off és Stand United és Hostile Takeover facedownból,
    Rune Prison, Flash, Ride the Wind, Isolate, Life from Stone (exhaust költség), Hunker Down, Forbidden Technique, Frigid Touch,
    Not So Fast, Wind Wall, Mystic Reversal, Unyielding Spirit, Mirror Image, Factory Recall, An Offer You Can't Refuse.
    "Nem hat" csak ha az utasítás-állapot, a resolve sor (példányszám és a célpont saját Mightja nélkül) és a pálya állapota
    (zóna, damage, stun, buff, irányító, hely, ready) is azonos az alapesettel; a forrására hivatkozó ("my", "me", "here") ability
    forrás-távozásos cellája ilyenkor "nem számolt". Szabályból levezetett cellák: típus, zóna, időzítés (355.9.a.x, 310.1.a,
    813.1.c.1), folyamatos hatás és kulcsszó (365.1, 366.2.a, 8xx); a "nem fordulhat elő" okokat a teszt a kártyakészleten
    ellenőrzi (`XCHECK` a `unit/mitortenik.test.ts`-ben, új ok csak ellenőrzéssel).
  - Engine: "As an additional cost to play this, exhaust a friendly unit" (Life from Stone, Ki Burst; `costTg`, legacy űrlapon
    választó; megadás nélkül a régi viselkedés); "a unit ... or a gear" egy célpont (Burn Away, Fading Memories; `orGear`: a
    Might és battlefield megkötés csak unitra); "Use this ability only while I'm at a battlefield" (Caitlyn, Ultrasoft Poro, Xerath,
    Renata Glasc) a base-ben nem aktiválható.
  - Felület: rögzített effekt oszlop, keskeny nézetben vízszintes görgetés, "Csak ami hat rá" kapcsoló (alapból ki), jelmagyarázat;
    cellafajta színnel, jellel és szöveggel (dataviz validátor a sötét felületen #0b1622: hat #e76624, nem hat #00a888, nem számolt
    #338ced szaggatott, nem fordulhat elő színtelen pontozott; minden pár CVD dE 12.8, normál 19.4, kontraszt 3:1 felett).
  - Méret: 24 chunk név szerinti hash-sel (`mtChunkOf`), gzip 11 és 22 KB között laponként egy chunk (előtte 12 és 51 KB); az
    Interakciók blokk és a betöltő (`shared/ui/mtLoad.ts`) lusta, a kezdő JS gzip 99,97 KB (a main 100,98 KB).
  - Mintavétel (30 lap kötegenként, egyenletes lépésköz; és 24 véletlen "nem hat" cella): hibák és javítás:
    spell forrás azonosító ütközés (prevent "nem triggerel"), prevent megelőzés nem látszott (Tibbers), "only while at a
    battlefield" nem ellenőrzött (Caitlyn), költségcsökkentő sor "megszűnik" (Master Yi), Ornn's Forge irányítás, Akshan
    (ellenfél gear mozgatás és irányítás), Vi, Hotheaded ("my" a távozó forrásra), additional cost nélküli play triggerek
    (Frostcoat Cub, Nami), a Burn Away "Might 3 fölött" esete. Mind javítva, utána a mintában hibás cella nem maradt.
  - Maradt (nem számolt): battlefield conquer és hold triggerek alaphelyzete, a buff elköltése (Call to Glory), az ellenfél
    unitjának buffja, a legend és gear ready vagy exhaust próbája, a play trigger counterje, Resonating Strike.
- KÖVETKEZŐ FELADAT: lapról lapra átnézés és javítás (a felhasználó, 2026-12-01: "Nézzed át a lapoknál egyesével pontosan mi az amit
  írtál és javítsd őket"). Állapot: a "Lapátnézés" szakaszban lent.
- Maradt: battlefield conquer, hold és kontrollváltás sorai (a battlefield triggerei az alaphelyzetben nem futnak), a folyamatos
  hatások többsége (az elemző csak Bonus Damage, "stunned enemy here", Empowered és Equipment Might alakot számol), copy és Hidden
  sorok, a modális play trigger 2. módja (The Ball "here"), counter spell célpontú spellek (Lilting Lullaby) sora.

## Lapátnézés

- Menet kötegenként (kb. 40 lap): 1. export és `rules.txt`; 2. teljes végigolvasás, leletlista; 3. javítás (mintahiba a forrásnál:
  generátor, sablon, és az összes érintett lap ellenőrzése; egyedi hiba a lap override rétegében), teszt, commit, az érintett lapok
  új exportja, e szakasz frissítése; 4. a kód reviewja és verify, valamint a javított és a mintahibával érintett lapok újraolvasása;
  5. push, ha nincs nyitott BLOCKER vagy MAJOR. Merge előtt a mainre kerülő lapokat egy friss olvasás nézi át, az első kör leletei
  nélkül. Szempontok: értelmes magyar mondat, a lapra illik, nincs ellentmondás, nincs csonka sablonmaradvány, a szabályszám
  alátámasztja.
- Export: `node tools/review/export.mjs <első index> <utolsó index>` (a repó gyökeréből, letöltés nélkül; kb. 1,5 s laponként).
  Lépései: `npm run data`, `npm run build`, `vite preview` a 4179-es porton (a végén leáll), `scripts/export-cards.mjs`, a `rules.txt`,
  végül ellenőrzés: a lapszám, és hogy a lap minden adatfájlbeli szövege (txt, eff, old, sh, nt, qa, ws, a táblázat cellái a
  részletekkel, a forgatókönyvek) benne van-e a fájlban; hiánynál nem nulla kóddal áll meg. `SKIP_BUILD=1`: a meglévő builddel.
  Kimenet: `tools/review/out/cards/NNNN_<slug>.txt` (laponként egy fájl, 2-25 KB, sorok legfeljebb 240 karakter, Read eszközzel
  olvasható), sorrend a `cards.json` sorrendje (0 = Abandon). Tartalom: a hivatalos szöveg (txt, eff, old) a jelölésekkel, utána a
  kártya-ablak szövege minden lenyitható résszel (Röviden, Működés lépésenként, Melyik legenddel játszható, Interakciók, Együtt
  működik, Gyakori kérdések, Szabályi részletek), a végén az Együtt működik további partnerei (Több gomb, minden legend) okonként.
  A "Mi történik, ha..." táblázat cellánként egy sor (fajta, eredmény, ok, szabályszám, részletek); egy fájlon belül az azonos
  cellaszöveg először számmal (`#12`), utána csak hivatkozással (`= #12`). A nyomatok, árak, hasonló lapok és a Core Rules
  szakaszok kimaradnak.
- Core Rules: `tools/review/out/rules.txt`, soronként `<szám> <szöveg>`, folytatás `<szám>+`, példa `<szám> EX`, folytatása
  `<szám> EX+`; keresés például `^359\.3\.e\.6 ` mintával. Parancssorból: `python3 rule.py <szám>` a `src/` mappából.
- Mintahiba hatóköre: `node tools/review/uniq.mjs [regex]` (`tools/review/out/uniq.txt`: az egyedi cellaszövegek darabszámmal;
  regexszel az összes érintett lap).
- Újragenerálás generátor- vagy elemzőjavítás után: `node tools/review/regen.mjs tables` (a 4 köteg és a PACK, kb. 1 perc),
  `node tools/review/regen.mjs scenarios` (forgatókönyvek és part.json), utána az export. Elemző próba:
  `web/unit/gen/probe.gen.ts`, bemenet `tools/review/out/gen/in.json`, kimenet ugyanott `out.txt`.
- Mainen: e50709e (merge, CI zöld, 2026-12-01). Hol tart: 0000-0119 végigolvasva (120 lap, Abandon ... Brittle Steel);
  0120-0159 (próbaköteg, natív Windowson): első kör kész, negyedik (célzott) javítókör kész (2026-12-10), újraellenőrzés következik.
  0160-0259: első kör kész (2026-12-11), javítókör (2026-12-11): minden BLOCKER javítva; a MAJOR-ok közül 22 javítva (a D4, D10,
  D11 lapok a "Ha nem döntesz" oszlop szerint), 2 csak részben: a Decree-ciklus domain-feltételes célpontja (06 L4/07 L5: "nem
  számolt", a 0212 célpont-sorai hiányoznak) és a trigger-költség cellaszövege (11 L3: a költség az Ignored utasításban, 0254
  forgatókönyv). A review MAJOR-ja (Ravenborn Tome howto, Bonus Damage) javítva. Második javítókör (2026-12-11): a domain-feltételes
  célpont (0207, 0208, 0209, 0210, 0212 célpont-sorokkal, "nem számolt"; a 0211 nem változott), a 0192 D4 és a 0163 D13 flag 2, a 0254 trigger-költség és a 0724
  Prevent javítva; a D12 két megfogalmazása, a Tournament Rules mondatok törlése és a MINOR minták a generátorban és a build_data-ban.
  Újraellenőrzés következik.
- Hibák mintánként és javításuk (2026-12-01):
  1. Táblázat, homályos "hat" összegzés ("lefut, más eredménnyel", "részben Ignored", "részben lefut", "lefut, más állapottal",
     belső kulcsok "zone", "loc", "dmg"): JAVÍTVA a generátorban (`mtgen.gen.ts` `summ`, `cmp`, `textDiff`, `stateDiff`): a cella
     kimondja, melyik utasítás marad el, mi jön helyette, melyik lap hol áll; "teljesen lefut" az eddigi "más állapottal" helyett.
  2. Érthetetlen "nem számolt" okok: JAVÍTVA (próba-pálya nem használható, a feltételezés kimondott tagmondata, battlefield
     trigger, Hostile Takeover, azonos próba lap). A táblázat fölött a próba-pálya egy mondatban (`MT_BOARD`), blokkonként a
     próba célpontja (`MT_PROBE`, `mtTable.ts`, `Interactions.tsx`).
  3. Counter spellek alaphelyzete: JAVÍTVA (te Rune Prison, az ellenfél Gust a chainen, erre választ; `SP_PRE`).
  4. Play trigger counter sora: JAVÍTVA (ellenfél célpont nélkül "nem fordulhat elő"; a fallbackben is).
  5. Helyhez kötött trigger (conquer, hold, attack, defend, combat győzelem) a forrás recallja vagy mozgatása után: JAVÍTVA
     "nem triggerel" (383.4.c.2.a, 383.4.d, 383.4.e, 383.4.f, 468.3.a), státusz `LOC`.
  6. Prevent sor "megelőzve" damage-et nem osztó lapnál ("dealt damage", "would die"): JAVÍTVA (csak "deal"/"deals").
  7. Kiegészítő költség sor (Akshan "You may pay [C][C] as an additional cost") folyamatos hatásként, "megszűnik" cellákkal:
     JAVÍTVA ("Kijátszási költség" blokk, a kijátszáskor számít).
  8. Legend activated ability counter sora "a triggerre": JAVÍTVA ("az abilityre").
  9. Működés lépésenként: "Counter a spell" = "1 spell" (nem "spell vagy ability"); Acceleration Gate "összesen legfeljebb 4 unit,
     gear vagy rune"; Albus Ferros "Channel" (nem "Buff"): JAVÍTVA (`howto.ts`).
  10. Forgatókönyvek: battlefield sablon "és az a választott unit volt" (10 lap), Abandon "a trashbe kerül" (helyesen a kézbe),
     Akshan kérdése (a Weaponmaster effect, nem a play trigger), Altar of Blood indoka: JAVÍTVA (`scgen.gen.ts` és a JSON).
     A Példák csak annál a lapnál látszanak, amelyet a szövegük említ (17 hozzárendelés esett ki, például reksai-sanctum az
     Amateur Demolitionistnál; `Interactions.tsx` `mentions`).
  11. Együtt működik: "A(z) Mech tagű" (névelő), kisbetűs mondatkezdés ("másik lapot empowerel"), angol költségfeltétel
     ("ha with cost no more than [2]..."): JAVÍTVA (`features.ts`, `graph.ts`).
  12. Tipp a szövegben ("valószínűleg"): Antagonistic Apparatus (359.3.e.12: Ignored), Annie, Fiery (418.6.b.3), Battering Ram
     (185), Illaoi, Prophet of the Great Kraken (187.10): JAVÍTVA szabályszámmal (`notes_patch.json`, `qa_21.json`); a teljes
     kártyakészletben más "valószínűleg, talán, feltehetően" nincs.
  13. Egyedi GYIK szövegek (`src/data/audit/qa_21.json`): Adaptatron,
     Ahri Nine-Tailed Fox, Akali Brash, Akali Rogue Assassin, Akali Silent.
  14. Exporter: legendnél az árak is bekerültek: JAVÍTVA (`scripts/export-cards.mjs`).
  15. (0040-tól) Más lapokra ható költség- vagy belépés-módosítás ("Your spells cost less", "Other units enter ready", "This
     ability costs less") "Kijátszáskor érvényes" blokkban, "a boardon lévő lapot érő hatás nem változtat rajta" cellákkal (hibás:
     a forrás távozásával megszűnik): JAVÍTVA, csak a saját kijátszásra ható sor ("I cost", "I enter ready", "play me") az
     (`mtgen.gen.ts` `playLine`); a Működés lépésenként külön "Kijátszáskor és belépéskor" blokk, és "I enter ready" esetén a
     kijátszás lépése nem mondja, hogy exhausted lép be (`howto.ts`; Arena Kingpin).
  16. Activated ability kulcsszó (Empower) Counter sora "a passive ability nem kerül a chainre": JAVÍTVA (a kulcsszó fajtája
     a `kwChain`-ből).
  17. Spell "Banish this" (Arcane Shift, Time Warp és a többi): az elemző Ignored-nak vette (forrásra hivatkozás); JAVÍTVA
     (`engine/instr.ts`, `resolve.ts`: a spell a Banishmentbe kerül, 428.1), golden frissítve (Time Warp, szándékos), a
     Működés lépésenként is ("nem a trashbe, hanem a Banishmentbe").
  18. "Nem számolt" ok csonka, kettőzött zárójellel ("a feltétel ("it's a gear") nem teljesül (feltételezés: nem teljesül"):
     JAVÍTVA (`niceWhy`).
  19. Összegzés "részben lefut", amikor egyik utasítás sem fut (Arena Bar, buffolt célpont): JAVÍTVA ("nem fut le").
  20. Előtte oszlop: a célpont a hatás után a boardon marad, de nem legális (Possession után a base-ben), az elemző a 403.4.b
     szerint másikat választ, és a cella ezt "hat"-ként írta le ("a saját Shipyard Skulker a trashben van"): JAVÍTVA ("nem
     választható ... másik legális célpontot kell választani", státusz `RT`, a teszt elfogadja).
  21. Együtt működik: Mel és Ambessa "When you empower something else" adóként szerepelt; a Hextech Formula "Empower another
     gear" unitnak is: JAVÍTVA (`features.ts`, külön `empowergear` jellemző).
  22. [Hidden] csak említve ("play a card with [Hidden]", Ava Achiever) a lap saját keywordjének számított: JAVÍTVA (`ownHidden`).
  23. [Action] activated ability (Azir, Ascendant): az effekt ": Choose ..." kettősponttal kezdődött, a címke szó közepén vágva
     ("locatio", "Main D"): JAVÍTVA (`parser.ts` `abilitiesOf`: az [Action] jelölő is levágva, a címke szóhatáron "..."-tal;
     golden frissítve, Baited Hook címke). A forgatókönyvben a "Use only once per turn." nem utasítás (`scgen.gen.ts`).
  24. "[Empowered] Deathknell" (Baccai Witherclaw, Noxian Emissary): az elemző Empowered nélkül is triggerelte: JAVÍTVA
     (`engine/triggers.ts`; a táblázat kill cellája "triggerel, ha Empowered").
  25. Kétcélpontos spell forgatókönyve ugyanazzal a unittal kétszer (Back to Back: b6, b6): JAVÍTVA (`tgVariants`); a "partial"
     utasítás ("csak a még legális célpontra", 359.3.e.8) nem "nem fut le".
  26. Battlefield passive: "amíg a lap a boardon van" helyett "amíg a battlefield játékban van"; irányítótól független hatás
     kontrollváltása "nem hat" (Aspirant's Climb).
  27. "[Empower] [5]. This ability costs [3] less ..." (Baccai Sandspinner): a kulcsszó blokk hiányzott: JAVÍTVA (külön sor).
  28. Kiegészítő költség COST_LINE-on kívül ("You may exhaust your legend as an additional cost", Bard, Mercurial) és "As you
     play me ... I enter there" (Baron Nashor) "Folyamatos hatás"-ként: JAVÍTVA (`howto.ts`, `mtgen.gen.ts`); a saját kijátszásra
     ható sor kontrollváltása nem "az új irányítónak dolgozik" (Battering Ram).
  29. "részben Ignored" összegzés az alapesetben is kimaradó utasítást is felsorolta (Battle Preparations "If you showed off"):
     JAVÍTVA (csak az alapesettől eltérő állapotú utasítás).
  30. Együtt működik: költségfeltétel "kijátszására épít" a megnézett lapok közüli húzásnál (Fate Weaver: "kiválasztására") és a
     "When you play me, ... kill a gear with cost" mondatnál (Pickpocket, nem kijátszás): JAVÍTVA.
  31. (0080-tól) "choose a battlefield ... an enemy unit there" (Bedeviling Stranger, Crescent Strike, For Demacia!, Moonfall,
     Siphon Power): a "there" a forrás helyének számított, a célpont Ignored lett: JAVÍTVA (`engine/targeting.ts`: a választott
     battlefield).
  32. Próba második célpontja (Deathgrip) a lap hatására már kézben lévő unit volt ("nem használható", Beast Below): JAVÍTVA
     (`mate` a boardon maradt unitot választja).
  33. "lefut, más eredménnyel: ... a resolve sor eltér" homályos összegzés, ha csak egy mondat ismétlődik (Bellows Breath: még egy
     "Lethal damage"): JAVÍTVA (multihalmaz különbség).
  34. A chainen visszajátszott forrás play triggere új triggert ad, a cella a másik trigger mellékhatását írta ki (Bilgewater
     Tracker, Blastcone Fae): JAVÍTVA ("új trigger": ez az elem ugyanúgy lefut).
  35. Példák: a belső `note` mező is számított említésnek (Rek'Sai és Sanctum példa a Bilgewater Trackernél): JAVÍTVA
     (`Interactions.tsx`: csak a kérdés és a válasz).
  36. Battlefield szöveges forgatókönyve activated abilityre és unitra nem ható passive-ra ("A folyamatos hatás mindig arra hat,
     ami éppen ott van", Black Market, Aspirant's Climb): JAVÍTVA, ilyenkor nincs forgatókönyv (`bfText`).
  37. Működés lépésenként: a TRIG_LINE-nal nem bontott trigger ("For each player, the first time each turn ...", Black Rose
     Sanctum) "Folyamatos hatás" volt: JAVÍTVA ("Triggered ability" blokk).
  38. "Choose one and banish it" (Blind Fury, Drakehound Packmaster) módválasztásnak (355.3) számított: JAVÍTVA (`actions.ts`,
     `parser.ts`, a lépéssorban "Választás a megnézett vagy felfedett lapok közül", 355.18).
  39. Spell reflexív "then do this:" kettőspontja activated ability költségeként (Bone Skewer, Arise!, Mirror Image, Death from
     Below, Disintegrate, Dragon's Rage, Guards!, Wild Claw, Alpha Strike): JAVÍTVA (`abilitiesOf`).
  40. Összegzés: ami az alapesethez képest most lefut, "helyette végrehajtódik" (Blood Money kontrollváltás után a "friendly" ág).
- Hibák mintánként, 0120-0159 első kör (2026-12-10; érintett lapszám a teljes készleten):
  41. "nem fordulhat elő" ok a 808.1.d.2 ellentéte ("a trigger akkor kerül a chainre, amikor a forrás már a trashben van"):
     JAVÍTVA (28 lap; "a trashbe kerülés előtt a chainre kerül, de mire reagálni lehet, a forrás már a trashben van").
  42. [Deploy] gear: a Move "nem fordulhat elő" és a recall oka "csak a cleanupban": JAVÍTVA (14 lap; Move "nem számolt",
     830.1.b.2; recall ok 830.1.b.3).
  43. Play trigger a forrás visszajátszása után "a célpontját újra választod" célpont nélküli triggernél: JAVÍTVA (79-ből 40 lapnál
     elmaradt; intervening if esetén "újra triggerel, ha a feltétele újra teljesül").
  44. Forgatókönyv counter sora "a Power is" Power költség nélkül: JAVÍTVA (246-ból 110 lapnál elmaradt).
  45. Célpont a hatás után nem legális, az elemző a kijátszást elutasítja: "nem választható ... másik legális célpontot kell
     választani" (355.8), státusz `ILL` (125 lap, korábban 48).
  46. Unit által osztott damage megelőzve (Unyielding Spirit, 418.6.b.3): JAVÍTVA (11 lap, korábban 5 helyesen).
  47. Csonka cella- és Részletek-szöveg: JAVÍTVA (`cut`: mondat- vagy szóhatár, nyitott zárójel nélkül, "...").
  48. Play trigger eredménye mindig üres volt az összevetésben ("X play triggere" név): JAVÍTVA (`resText`).
  49. "or" utasítás, amelynek egyik ága a forrásra hivatkozik (Buhru Captain): a választott ág végrehajtódik (355.18; 1 lap).
  50. "They move ... they control" (Call to Battle), célhely nélküli "to a battlefield" mozgatás (Cataclysm): `execute.ts`.
  51. Működés lépésenként: a deck lépés szabályszáma az actioné (441, 437, 425, 417; kb. 88 lap), "you may <költség> to <hatás>"
     trigger költsége külön lépés (383.3.b; kb. 53 lap), [Ambush] Reaction csak unitos battlefieldre (822.1.b, 822.1.c; 15 lap),
     opcionális kiegészítő költség (356.2.b.1), activated ability "aktiváláskor", Champion Zone csak azonos champion legenddel.
  52. Nyitott kérdés (flag 2) a generált szövegben: Call to Battle cellái (D1) és forgatókönyve, Clocktower Guardian és
     Chronobreak (D4) forgatókönyve, illetve Részletek; mindkét értelmezéssel (`web/unit/gen/flag2.ts`).
  53. Effect Text forrása: a Core Rules által szó szerint idézett szöveg (Brutalizer, Guardian Angel 136.2.d; The Zero Drive 396)
     hivatalos, a közösségi forrásból pótolt az exportban "PÓTOLT" (D5 alapjavaslat).
  54. Egyedi jegyzet és GYIK (`r24_01_out.json`, `qa_22.json`): Cannon Barrage, Card Sharp, Clairvoyance, Chronobreak, Brutal
     Hunter, Bushwhack, Bushwhack Trap, Carrion Dredger, Chakram Dancer, Chemtech Cask, Charm, Cithria of Cloudfield.
  55. Második javítókör (2026-12-10), 0120-0159 újraellenőrzés után. Move korlátozott célhellyel ("battlefield you control",
     "occupied enemy battlefield", "where you have units"): ha a közös próba-pályán nincs érvényes célhely (355.4, 355.4.a), a
     blokk olyan pályán fut, ahol van (`GenSpec.c2`, a 2. battlefield irányítója; plusz Recruit), és ezt a blokk `pb` sora kimondja;
     3 lap (Call to Battle, Cataclysm, Shadow Dash). Az `execute.ts` a "where you have units" feltételt is nézi.
  56. `cut`: a vágott szöveg mindig "..."-ra végződik, mondatvégen is (" ..."); az "1. battlefield" nem mondatvég (a `textDiff`
     sem bontja ott). 34 lap.
  57. Halálra triggerelő ability, ha a kill helyett recall történik (Tactical Retreat): "lekerül a chainről" (808.1.d.1); 26 lap.
     Play kulcsszavas gear (Quick-Draw, Hidden, Unique) Exhaust és Kontrollváltás sora az Equip blokkéval egyezik; a Quick-Draw
     "kézből újra kijátszva" indok csak a Return sorban.
  58. Visszajátszott play trigger forrásra hivatkozó hatással (Buhru Captain): az eredeti trigger eredménye eltérhet, a cella ezt
     mutatja; a "you may X or Y" ág nem "Negated", ha a buff ág nem tesz semmit (427.1.c).
  59. Működés lépésenként: "you may pay ... and exhaust ... to" teljes költség (383.3.b); "X or Y" választás egy lépés (355.18);
     a célpontválasztó mondat a célpont-lépésbe kerül (355.7, 355.8), a választott játékos is célpont; [Quick-Draw] Reaction
     időzítés (819.1.b); a "may" elutasítása 383.3.a.2. 185 lap lépései változtak.
  60. Kill forgatókönyv: a lap saját szövegéből mondja, mi szűnik meg (folyamatos hatás, keyword, trigger, activated ability,
     saját buff 124.1), 150 forgatókönyv.
  61. Flag 2 (a megbízó döntéséig, "Ha nem döntesz"): Card Sharp token ownere (183 vagy 440.4); Cataclysm és Call to Battle
     kijátszhatósága érvényes célhely nélkül (355.4 vagy 355.10.b); Chronobreak Röviden. A 420.3 kérdés 2. értelmezése: resolve
     közben a chain nem üres, csak [Reaction] lap játszható ki (309.1.a, 358.4): Blind Fury, Clocktower Guardian, Drakehound
     Packmaster jegyzet és GYIK.
  62. Harmadik javítókör (2026-12-10). Elemző: "damage equal to its Might" a linked unit Mightjával számol, ha az a boardon van
     (359.3.e.14; 2 lap: Last Breath, Stormbringer); a linked unitok közti fight az előző utasítások célpontjain fut (Gentlemen's
     Duel, Dragon's Rage); a Move célhelye kijátszáskor dől el, resolve-kor csak ellenőrzés (355.4, 355.4.a; 12 lap). Táblázat:
     feltételes halál-trigger (combat, Empowered) a feltételen kívül nem triggerel (3 lap); kiegészítő költség soronként (Akshan,
     Pyke); a leváló felszerelés cellája megnevezi az elvesző Effect Textet és Might bónuszt (36 lap); "- " módsor nem külön blokk
     (7 lap); gear exhaust és kontrollváltás sor indokkal (39 lap); a "lefut, más eredménnyel" cella csak az eltérő utasítás
     szabályszámát adja (124 lap); azonos nevű próbalapnál a #szám marad (8 lap); emlékeztető szöveg után nincs szóköz az
     írásjel előtt (6 lap). Működés lépésenként: a trigger költsége a chain lépés előtt (383.3.b). Forgatókönyv: halál-trigger a
     trashbe kerülés előtt kerül a chainre (808.1.d.2), 60 forgatókönyv. Flag 2: D4 kiterjesztve (Blind Fury, Drakehound
     Packmaster, Arcane Shift, a "Banish és visszajátszás" sor minden táblázat alatt), D9 Shadow Dash (`r25_01_out.json`,
     `qa_23.json`, `steps/ws_02.json`).
  63. Negyedik, célzott javítókör (2026-12-10, a kötegen kívüli szúrópróba leletei). Elemző: Stormbringer, Volibear damage-e a
     választott battlefield minden enemy unitjára megy, az érték a választott unit Mightja, a "move your unit there" linked a
     választáshoz (359.3.e.14.a); Dragon's Rage, Lee Sin második unitját a reflexív trigger választja a finalizáláskor, a mozgatott
     unit kijátszáskor rögzített célhelyén (355.5.b), ha ott nincs másik enemy unit, a trigger lekerül (403.4), a fight a
     triggerben fut. Mindkét minta 1-1 lapot érint (a dmgM linked többi lapja: Last Breath, Strike Down változatlan). Táblázat és
     forgatókönyv: Udyr, Wildman módjai (activated ability, "* " sorok) a forrás távozásakor megnevezve (355.3, 359.3.e.6,
     359.3.e.12; 1 lap, `unit/gen/modes.ts`); a D4 flag 2 szöveg csak végrehajtott utasításnál, Ignored banish után 359.3.e.14.a
     (Arcane Shift, 1 forgatókönyv). Folytatás: a "do this:" utáni választás minden lapnál a reflexív triggeré, nem a lap vagy a fő
     trigger célpontja (355.5.b, 388); nincs legális választás: lekerül (403.4). Érintett: Forgotten Relic, Ivern, Nurturer, LeBlanc,
     Deceiver (a LeBlanc másolata a tokent nem választhatja, "another"); a "do this:" lapok közül több nem választ célpontot.
     Folytatás 2 (a 32 újraolvasás MAJOR-jai): az idézett képesség adása ("that unit has "When I conquer, ..."", "give it "[A][A]:
     Ready me."") nem a képesség műveletét hajtja végre, hanem képességet ad (479.3.a), Negated Move után is (359.3.e.14.b;
     Relentless Pursuit, Dominus); az attach után a "that unit" a unit marad; "an Equipment with the same controller" a választott
     unit irányítójáé (Relentless Pursuit, Angle Shot); a conquer és hold trigger "there"-je célpont-lépésnél az irányított
     battlefield (348.2.a, 468.5; LeBlanc, Deceiver forgatókönyve).
  64. Második javítókör mellékhatásai (2026-12-11, a review szerint nevesítve): a lap saját resolve-ja után boardon nem álló
     célpont vagy forrás "nem fordulhat elő" (355.9.a.1) 88 lap 106 celláját érinti, nem csak a Challenge-et; az egyetlen
     `[Add]` sorú erőforrás-ability fejléce a lap saját sora 22 lapon (Gold, Energy Conduit, a Seal lapok, Kai'Sa, Honeyfruit,
     Malzahar). A 0160-0259 köteg ekkor 520 lapja változott.
  65. Döntések átvezetése és MINOR-ok (2026-12-11, a "Döntések" szakasz 2026-12-11 tétele). Flag lista: Call to Battle és
     Shadow Dash ki (D1, D9: a cellák "nem fut le" és "Ignored"), Rift Herald be (D4). D4 a teljes kártyakészletben (keresés:
     "play ... from your hand/trash, ignoring its cost"): Ava Achiever, Fizz, Trickster, Glasc Mixologist, Kai'Sa,
     Evolutionary, Kharox, Last Rites, Soulgorger, Spectral Matron, Tail-Cloaked Matriarch, The Harrowing, Transpositionist,
     Undying Loyalty: flag lista, jegyzet és GYIK (`build_data.py` `D4_CARDS`). Jegyzet és GYIK: `r27_01_out.json`,
     `qa_26.json` (Call to Battle, Card Sharp, Cataclysm, Cataclysmic Duel, Shadow Dash, Rift Herald). D8: a Cataclysmic Duel,
     Acceptable Losses, Cull the Weak, King's Edict, Party Favors Counter cellája kiszámolva (Wind Wall). D5: a közösségi
     forrásból pótolt Effect Text címkéje "pótolt" (lap, Működés lépésenként, táblázat, PDF), a rá épülő mondat "nem
     ellenőrzött" jelölést kap (`build_data.py` `EFF_MARK`, `EFF_TERMS`; 29 lap). D12: a jegyzet és GYIK semlegesen kezd
     (`D12_SUB`, 47 hely), az elemző riport és a CombatPanel mindkét megfogalmazást mondja. Táblázat: showdownban a Kai'Sa,
     Rebel [Reaction]-t ad a spelleknek, ezért a "Reaction sebességű lap nincs" cellák helyett "nem számolt" (813.1.b; kb.
     260 cella, 195 lap); saját gear Move: az ellenfél Akshanja mozgathatja, "nem számolt" (119 lap), a chainen "nem
     fordulhat elő" új indokkal (101 lap); Decree of Unity célpontja "unitra vagy gearre"; Ravenborn Tome Prevent cella; a
     flag 2 lapok "lefut, más eredménnyel" és "itt nem használható" cellája megnevezi a nyitott kérdést. Golden: 17019 eset,
     az első 305 teljes szövegben, mind hash-sorként (`analyze-unit-hash.txt`).
- Nyitott (megfigyelés, nem javítva): Azir, Ascendant recall előtte cella "részben lefut" (a próba-pályán Azir és a célpont
  ugyanott áll, a csere alapból Negated); Blast Cone recall a chainen Negated (Possession után a célpont már nem enemy, Ignored
  lenne pontosabb); Blast Cone és Blood Money "utána" cellái "nem számolt", mert a lap hatása után a célpont a base-ben áll; a
  Blighted Battleaxe és más Equipment Effect Text triggere nem kap blokkot a táblázatban.
- Ellenőrzési pont minden lapnál (a felhasználó, 2026-12-01: "kerülhet-e chainre az adott lapnak a képessége vagy sem?"):
  minden ability-blokk fejlécében generált "Chainre kerül: igen/nem/részben" sor okkal és szabályszámmal (`mtgen.gen.ts` `CH`,
  `kwChain`: a kulcsszó fajtája a rules.json 8xx.1 mondatából; teszt: `unit/mitortenik.test.ts`, független orákulummal). Spell
  (328.1, 329), trigger (383.3), activated ability (377): igen; unit és gear play trigger: a lap maga azonnal resolve-ol (337.2), a
  play trigger külön kerül a chainre (383.4.a.2); erőforrást adó ability: igen, de azonnal resolve-ol (430.2, 337.2), "A chainen"
  oszlop nélkül (`nc`); passive, replacement, kiegészítő költség, kijátszásra ható sor és passive kulcsszó: nem (328.1, 365.1,
  366.1, 368.1); [Hidden]: az elrejtés nem nyit chaint (811.1.c.2); [Deploy]: részben (830.1). Eloszlás: Trigger 492, Spell 271,
  Ability 167 + 22 erőforrást adó, Kulcsszó 185 nem, 77 igen, 14 részben, Folyamatos hatás 210, Kijátszáskor érvényes 72,
  Kijátszási költség 29, Replacement 18. Működés lépésenként: unit és gear kijátszásnál új lépés (337.2).
  Eltérés és hiba ebből a szempontból (javítva): az erőforrást adó ability "nem kerül a chainre" (a 430.2 és 337.2 szerint a
  chainre kerül, de azonnal resolve-ol): 22 ability táblázata, a Működés lépésenként, az elemző riportja (`engine/build.ts`), a
  régi gépi esetek (`interact.ts`), 21 forgatókönyv és a kaisa-add Példa; 29 kiegészítő költség sor és 18 replacement
  "Folyamatos hatás" címmel, "megszűnik" cellákkal; 91 triggered vagy activated kulcsszó blokk egyoszlopos, "folyamatos hatás"
  fejléccel. A GYIK és a jegyzetek "nem kerül chainre" mondatai (20) mind helyesek (intervening if, replacement).
- Nyitott (nem javított, megfigyelés): Acceleration Gate próbája ready unitokon fut (a ready nem csinál semmit, a cellák
  helyesek, de keveset mondanak); Alpha Strike minden cellája "nem számolt" (a damage kiosztás nincs megadva); Ivern, Green
  Father szinergia-idézete a Poro említés nélküli mondat (a kapcsolat az emlékeztető szövegből jön).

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
- 2026-12-11: flag 2 kérdések a 0120-0259 lapátnézésből (a megbízó, a javaslat szerint). A lap a döntést tényként mondja, ahol
  "1"; ahol "alap", a lap mindkét értelmezést mutatja, és a táblázat sem dönt.
  - D1 (Call to Battle): a második mozgatás linked instruction; ha az első Ignored, ez is Ignored (359.3.e.14, 359.3.e.14.a).
  - D2 (Card Sharp, alap): hogy a Gold kéréséről mikor döntenek (383.3.a), nyitott marad; tényként nem szerepel. 2026-12-12-től: lent.
  - D3 (Cataclysmic Duel): a választások nem egyszerre történnek, a sorrend a Turn Order, a Turn Player kezd (303.2, 303.2.a).
  - D4 (alap): hatásból, resolve közben kijátszott lapnál a 358.4 időzítés kérdése nyitott (420.3.a vagy 420.3.b, 358.4); minden
    ilyen lap flag 2, a Chronobreak is. 2026-12-12-től: lent.
  - D5: a közösségi forrásból pótolt Effect Text "pótolt", hivatalos forrás (Card Gallery vagy nyomtatott lap) nélkül; a rá épülő
    állítás "nem ellenőrzött" (a szöveg marad, a forrással). Ahol a Core Rules szó szerint idézi az Effect Textet (például 0122
    Brutalizer, 136.2.d EX), a forrás a Core Rules.
  - D6 (Card Sharp): a Gold token ownere a Card Sharp controllere, akkor is, ha az ellenfél kéri (183).
  - D7 (Cataclysm, Call to Battle): érvényes célhely nélkül a lap nem játszható ki, a célhelyet a kijátszás választja (355.4).
  - D8 (Cataclysmic Duel): a Counter cella kiszámolva, a D3 szerint.
  - D9 (Shadow Dash): ha a Move Ignored, a +1 Might sem jár, a "there" a Move-hoz kapcsolt utasítás (359.3.e.14, 359.3.e.14.a).
  - D10-D13 (alap): Demacian Standard, Counter Strike (a két "Eredmény" a 467.2.c.10 EX és a 467.2.c.3 szerint), a kicserélt
    halál halál-triggere (a szöveg egységesen mindkét megfogalmazást említi: 808.1.d.1 és 383.2.c.3.a), Command: Attack gear
    Move célhelye: a lap mindkét értelmezést mutatja. 2026-12-12-től: lent.
  - Golden: a javítás után egyszer újragyűjtve (`golden:capture`), a változást a code-tester nézi át.
  - "Nem számolt" cellák: a mostani kb. 1380 "nem számolt" és kb. 162 új "nem fordulhat elő" cella elfogadva; a valódi
    kiértékelésük külön lépés.
- 2026-12-11: a flag2 kör kérdései (a megbízó, a javaslat szerint).
  - R1: a golden 17019 esete közül az első 305 teljes szöveg, a többi esetenként egy hash-sor; kulcsonkénti hash mutatja, melyik
    kimeneti mező változott.
  - R2: a showdown Reaction-cellák (Kai'Sa, Rebel) és a saját gear Move (Akshan, Mischievous) kb. 550 új "nem számolt" cellája
    elfogadva.
  - R3 (Cataclysmic Duel): hogy az ellenfél a Turn Player választásának ismeretében dönt-e, nyitott (flag 2, mindkét
    értelmezés); a sorrend a D3 szerint tény. 2026-12-12-től: lent.
  - R4: a 0739 Reflection hiányzó "Működés lépésenként" szakasza a saját kötegében (0700-as tartomány) kerül sorra.
  - R5: a Portal Rescue és a Sprite Fountain a D4 szerint flag 2. 2026-12-12-től: lent (D4).
  - R6 (alap): Kai'Sa, Rebel "While I'm in a showdown" a combat megnyerésekor (468.3): a showdown már lezárult (467.2), a combat
    még tart (308.1, 343.1). A "win a combat" triggerek Reaction-cellája mindkét értelmezést mutatja. 2026-12-12-től: lent.
  - R7: a showdownban is triggerelő, kulcsszó nélküli trigger Reaction-cellája "nem számolt", mint a Kai'Sa, Rebel cellái.
- 2026-12-12: flag-szabály (a megbízó). Ahol a Core Rules nem dönt egyértelműen, a lap a hivatalos szabályokból levezetett,
  legjobban alátámasztott olvasatot mondja fő állításként, flag 1-gyel (levezetés) és szabályszámmal; a másik olvasat indokkal a
  jegyzetbe kerül. Flag 2 csak valódi döntetlennél marad, amikor egyik olvasat sem támasztható alá jobban; ezekben a megbízó dönt.
  A korábbi flag 2 tételeket külön content-auditor lépés értékeli újra (a flag2 kör R1-R7 végrehajtása változatlan).
- 2026-12-12: a korábbi flag 2 tételek a flag-szabály szerint (a legjobban alátámasztott olvasat a lap fő állítása, flag 1, levezetéssel;
  a másik olvasat indokkal a jegyzetbe kerül). Valódi döntetlen nem maradt. A D2, D4, D10-D13, R3, R5, R6 korábbi "alap" (mindkét
  értelmezés) változata a lapon jegyzet lett.
  - D2 (Card Sharp): mindenki a resolve-kor dönt a Gold kéréséről, Turn Order szerint, a Turn Player kezd; a később döntő látja a
    korábbi kijátszást (383.3.a, 383.3.a.1, 403.1, 355.18, 303.2.a). Jegyzet: a finalizáláskori döntés (383.3.a) csak a controllert
    nevezi, és az elutasítása az ellenfelek választását is törölné (403.1.a).
  - D4 (és a token kijátszása, R5): hatásból, resolve közben kijátszott lap (token is, 185.2.a) kijátszása megtörténik, a 358.4 nem
    akadályozza (420.3.a, 312.1.b.1, 411.2.b; 355.17.a EX, 355.17.b EX, 420.3.b.2 EX). A lap saját kijátszási megkötése és a célhely
    ellenőrzése a finalizáláskor érvényes marad. Jegyzet: a 420.3.b és a 358.4 szerinti 2. olvasat, amelyet a fenti példák cáfolnak.
  - D10 (Demacian Standard): a base-be lépő választott támadó legális célpont marad, a +2 jár (359.3.f.3, 355.10.c, 359.3.e.2).
    Jegyzet: a "here" mint célpont-megkötés.
  - D11 (Counter Strike): a védett unitra semmilyen damage nem lethal, de a kötelező kiosztás alól nem mentesül; ha a kiosztó rá oszt,
    a maradék is ide megy, és a Prevent elnyeli (467.2.c.5, 438.5.a, 438.5.b, 438.1.b.1.b, 467.2.c.3, 467.2.c.10 EX). Jegyzet: a
    lethal az aktuális Might (142.4.b).
  - D12 (kicserélt halál halál-triggere): a trigger nem fut le, ezt mindkét szabály kimondja (808.1.d.1, 383.2.c.3.a); a lap flag
    nélkül, egy mondatban említi a kétféle mechanizmust, a játékeredmény azonos.
  - D13 (Command: Attack): a gear Move cél battlefieldjét resolve-kor választod (355.4 csak unitra, 355.18); érvényes célhely nélkül
    a Move Negated (359.3.e.6). Jegyzet: a kijátszáskori választás (752.1, a 355.4 analógiájára).
  - R3 (Cataclysmic Duel): az ellenfél a Turn Player választásának ismeretében dönt (303.1, 303.2.a, 109, 128). Jegyzet: a 303.2
    a közlésről nem szól.
  - R6 (Kai'Sa, Rebel, a combat megnyerésekor): a showdown a combat damage előtt lezárult, Kai'Sa nem ad [Reaction]-t (466, 467.2,
    348.1); a "win a combat" triggerek Reaction-cellája "nem fordulhat elő". Ugyanez a conquer-triggerekre (468.5, 348.2.a).
    Kai'Sa, Rebel "in a showdown": azon a battlefielden áll, ahol showdown zajlik (135.2.b.5.b EX, 740.2.c, 343.1).
  - Lapspecifikus flag 2 tételek (0000-0359, a 0360-1100 tartományban az azonos kérdések is): a Weaponmaster [A] kedvezménye a [C]
    Equip költséget is csökkenti (356.4.b, 356.4.f.1 EX); a "pay [C] to play me" [C]-je a trigger költsége, a lap a szokásos
    költséggel játszódik ki (383.3.b, 420.3.b, 356.1.a). A többi lap a saját legjobb olvasatát mondja, flag 1-gyel.
