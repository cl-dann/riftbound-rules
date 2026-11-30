/* Valódi versenydeckek: a hivatalos Riot "Los Angeles' Top Decks" cikk (RQ Los Angeles, 2026-09-30, Best-of decklisták),
   https://playriftbound.com/en-us/news/organizedplay/los-angeles-top-decks/ (lekérve 2026-11-30). A lista szövege a cikk
   formátumát követi (Legend, Champion, Main Deck, Battlefields, Rune Pool, Sideboard), a sorok változtatás nélkül.
   tiltott: a deckben lévő, a 2026-11-23-i Radiance ban list óta tiltott lapok (a verseny idején még legálisak voltak). */
export type TourDeck = { who: string; legend: string; banned: string[]; text: string };

export const TOUR_DECKS: TourDeck[] = [
  { who: 'Sinzari', legend: "Rek'Sai, Void Burrower", banned: [], text: `Legend:
1 Rek'Sai, Void Burrower
Champion:
1 Rek'Sai, Breacher
Main Deck:
3 Blood Rush
3 Carrion Dredger
3 Cleave
3 Cull the Weak
3 Faithful Manufactor
3 Falling Star
1 Hextech Ray
1 Hidden Blade
2 Honest Broker
1 Imperial Decree
3 Inferna
2 Mischievous Marai
3 Noxian Emissary
3 Noxus Hopeful
1 Shadow Fiend
1 Undertitan
3 Void Rush
Battlefields:
1 Forbidding Waste
1 Rockfall Path
1 Void Gate
Rune Pool:
7 Fury Rune
5 Order Rune
Sideboard:
1 Brittle Steel
3 Ferrous Forerunner
1 Forge of the Future
1 Imperial Decree
1 Salvage
2 Smite
1 Thermo Beam
` },
  { who: 'DSG Alanzq', legend: "Mel, Soul's Reflection", banned: [], text: `Legend:
1 Mel, Soul's Reflection
Champion:
1 Mel, Newly Awakened
Main Deck:
2 Acceptable Losses
3 Applied Researchers
3 Dredge Up
1 Fizz, Trickster
2 Gust
3 Hwei, Brooding Painter
3 Ravenbloom Student
3 Rebuttal
2 Ride the Wind
2 Shock Blast
1 Smoke Screen
2 Star-Crossed
3 Stupefy
1 Switcheroo
3 Tideturner
2 Time Warp
3 Traveling Merchant
Battlefields:
1 Frozen Fortress
1 Rockfall Path
1 Targon's Peak
Rune Pool:
6 Chaos Rune
6 Mind Rune
Sideboard:
2 Decree of Insight
1 Fizz, Trickster
2 Pickpocket
2 Ravenbloom Prefect
2 Turn to Dust
1 Unchecked Power
` },
  { who: 'Cliffsunder', legend: 'Renata Glasc, Chem-Baroness', banned: ['Baited Hook'], text: `Legend:
1 Renata Glasc, Chem-Baroness
Champion:
1 Renata Glasc, Industrialist
Main Deck:
1 Ashe, Focused
3 Baited Hook
2 Deathgrip
3 Hidden Blade
3 Honest Broker
1 Hostile Takeover
1 Imperial Decree
2 Kennen, Keeper of Balance
3 Lillia, Fae Fawn
3 Noxian Emissary
1 Renata Glasc, Mastermind
2 Safety Inspector
3 Seal of Unity
3 Spectral Matron
2 Sprite Burst
2 Trusty Ramhound
3 Vanguard Captain
1 Xin Zhao, Vigilant
Battlefields:
1 Forbidding Waste
1 Seat of Power
1 Trifarian War Camp
Rune Pool:
5 Mind Rune
7 Order Rune
Sideboard:
1 Ashe, Focused
1 Hostile Takeover
1 Imperial Decree
1 Ornn, Forge God
1 Pickpocket
1 Safety Inspector
2 Time Warp
2 Zaun Punk
` },
  { who: 'TheKryptonian', legend: 'Renekton, Butcher of the Sands', banned: ['Star Spring'], text: `Legend:
1 Renekton, Butcher of the Sands

Champion:
1 Renekton, Rage Fueled

Main Deck:
1 Cleave
1 Darius, Trifarian
1 Dominus
1 Ferrous Forerunner
3 First Mate
1 Grim Apothecary
3 Inferna
3 Irresistible Faefolk
3 Kai'Sa, Survivor
2 Kinkou Initiate
2 Nidalee, Cat Form
3 Noxus Hopeful
2 Pit Rookie
3 Punch First
2 Rampage
3 Rengar, Trophy Hunter
2 Ruin Runner
2 Sabotage
1 Tools of Empire

Battlefields:
1 Forbidding Waste
1 Seat of Power
1 Star Spring

Rune Pool:
7 Body Rune
5 Fury Rune

Sideboard:
1 Brittle Steel
1 Decree of Rage
1 Decree of Strength
2 Ferrous Forerunner
2 Repulse
1 Thermo Beam
2 Unyielding Spirit
` },
  { who: 'Egoist', legend: 'Zed, Master of Shadows', banned: [], text: `Legend:
1 Zed, Master of Shadows

Champion:
1 Zed, Without a Sound

Main Deck:
2 Baron Nashor
1 Blood Rush
1 Brittle Steel
1 Cleave
3 Death Mark
1 Ferrous Forerunner
1 Gust
1 Hard Bargain
3 Kai'Sa, Survivor
2 Perfect Execution
3 Ride the Wind
2 Shadow Order Disciple
1 Star-Crossed
2 Switcheroo
3 The Harrowing
3 Tideturner
3 Traveling Merchant
2 Up from the Deep
2 Vex, Apathetic
2 Vi, Destructive

Battlefields:
1 Forbidding Waste
1 Minefield
1 Zaun Warrens

Rune Pool:
8 Chaos Rune
4 Fury Rune

Sideboard:
1 Abandon
1 Brittle Steel
2 Ferrous Forerunner
1 Gust
2 Ravenbloom Prefect
1 Star-Crossed
1 Thermo Beam
1 Up from the Deep
` },
  { who: 'VinzHS', legend: 'Master Yi, Wuju Master', banned: ["Zhonya's Hourglass"], text: `Legend:
1 Master Yi, Wuju Master

Champion:
1 Master Yi, Tempered

Main Deck:
2 Alpha Strike
1 Arachnoid Horror
3 Back Off
2 Concentrate
3 Defy
3 Discipline
1 Emperor's Divide
3 Gemhand Hunter
2 Grim Resolve
2 Herald of Spring
1 Master Yi, Tempered
3 Master Yi, Unstoppable
3 Punch First
3 Scuttle Crab
1 Voracious Gromp
3 Wuju Apprentice
3 Zhonya's Hourglass

Battlefields:
1 Gardens of Becoming
1 Reckoner's Arena
1 Targon's Peak

Rune Pool:
7 Body Rune
5 Calm Rune

Sideboard:
2 Decree of Focus
2 Disarming Rake
1 Not So Fast
2 Rampage
2 Sabotage
1 Unyielding Spirit
` },
  { who: 'Niguel', legend: 'Nasus, Curator of the Sands', banned: [], text: `Legend:
1 Nasus, Curator of the Sands

Champion:
1 Nasus, Ascended

Main Deck:
3 Bellows Breath
3 Defy
3 Discipline
3 Find Your Center
3 Lecturing Yordle
3 Lonely Poro
1 Not So Fast
3 Ravenbloom Student
3 Scuttle Crab
3 Sprite Burst
1 Sprite Queen
3 Stupefy
3 Tasty Faefolk
3 Thousand-Tailed Watcher
1 Time Warp

Battlefields:
1 Frozen Fortress
1 Rockfall Path
1 Vilemaw's Lair

Rune Pool:
6 Calm Rune
6 Mind Rune

Sideboard:
2 Decree of Focus
3 Decree of Insight
1 Not So Fast
2 Tomb-Raider Barbara
2 Turn to Dust
` },
  { who: 'DSG AwesumRosum', legend: 'Kennen, Heart of the Tempest', banned: ['Rhasa the Sunderer'], text: `Legend:
1 Kennen, Heart of the Tempest
Champion:
1 Kennen, Storm of Shuriken
Main Deck:
1 Carrion Dredger
2 Ezreal, Prodigy
1 Fizz, Trickster
2 Flash
2 Gust
1 Hard Bargain
2 Last Rites
3 Lightning Rush
3 Rhasa the Sunderer
2 Ride the Wind
1 Salvage
3 Seal of Discord
3 Shadow Order Disciple
1 Star-Crossed
2 Switcheroo
3 Tail-Cloaked Matriarch
1 Tideturner
2 Tornado Warrior
3 Traveling Merchant
1 Up from the Deep
Battlefields:
1 Minefield
1 Shadow Temple
1 Zaun Warrens
Rune Pool:
9 Chaos Rune
3 Order Rune
Sideboard:
1 Decree of Unity
1 Fizz, Trickster
1 Hard Bargain
1 Lacerate
2 Ravenbloom Prefect
1 Rebuke
1 Salvage
1 Star-Crossed
1 Up from the Deep
` },
  { who: 'MILL TwistedTCG', legend: 'LeBlanc, Deceiver', banned: ['Baited Hook', 'Star Spring'], text: `Legend:
1 LeBlanc, Deceiver
Champion:
1 LeBlanc, Fragmented
Main Deck:
3 Baited Hook
3 Black Rose Dignitary
1 Deathgrip
3 Glasc Mixologist
3 Harnessed Dragon
1 Hidden Blade
2 Honest Broker
3 Karthus, Eternal
2 Mirror Image
3 Rift Herald
3 Ruined Rex
3 Sacrifice
3 Soaring Scout
1 Thousand-Tailed Watcher
3 Vi, Peacekeeper
2 Watchful Sentry
Battlefields:
1 Dusk Rose Lab
1 Star Spring
1 Windswept Hillock
Rune Pool:
4 Mind Rune
8 Order Rune
Sideboard:
1 Ashe, Focused
2 Bellows Breath
2 Decree of Unity
1 Mirror Image
3 Salvage
1 Thousand-Tailed Watcher
` },
  { who: 'I Missed My Q', legend: 'Draven, Glorious Executioner', banned: ['Star Spring', 'Brynhir Thundersong'], text: `Legend:
1 Draven, Glorious Executioner
Champion:
1 Draven, Showboat
Main Deck:
1 Blood Rush
1 Edge of Night
1 Evelynn, Entrancing
2 Falling Star
2 Inferna
3 Kai'Sa, Survivor
2 Kha'Zix, Mutating Horror
3 Noxus Hopeful
3 Overzealous Fan
1 Pyke, Dockside Butcher
2 Pyke, Returned
3 Rebuke
1 Rengar, Pouncing
3 Spinning Axe
2 Switcheroo
3 Tideturner
3 Up from the Deep
3 Vex, Apathetic
Battlefields:
1 Grove of the God-Willow
1 Star Spring
1 Zaun Warrens
Rune Pool:
6 Chaos Rune
6 Fury Rune
Sideboard:
2 Brittle Steel
1 Brynhir Thundersong
2 Ferrous Forerunner
3 Ravenbloom Prefect
2 Star-Crossed
` },
  { who: 'Jibbs', legend: 'Jhin, Virtuoso', banned: [], text: `Legend:
1 Jhin, Virtuoso
Champion:
1 Jhin, Meticulous Killer
Main Deck:
3 Consult the Past
3 Curtain Call
3 Deadly Flourish
1 Downstage Dramatics
1 Falling Star
2 Ferrous Forerunner
3 Forecaster
1 Frigid Touch
3 Noxus Hopeful
1 Orb of Regret
3 Plundering Poro
2 Rocket Barrage
2 Singularity
3 Sprite Burst
3 Stupefy
2 Thousand-Tailed Watcher
2 Time Warp
1 Unchecked Power
Battlefields:
1 Forbidding Waste
1 Frozen Fortress
1 Sigil of the Storm
Rune Pool:
5 Fury Rune
7 Mind Rune
Sideboard:
1 Brittle Steel
2 Decree of Insight
1 Ferrous Forerunner
2 Sharkling
2 Sprite Fountain
1 Thermo Beam
1 Unchecked Power
` },
  { who: 'TSS RiftboundTee', legend: 'Ambessa, Matriarch of War', banned: ['Star Spring'], text: `Legend:
1 Ambessa, Matriarch of War
Champion:
1 Ambessa, The Wolf
Main Deck:
1 Ambessa, The Wolf
1 Challenge
2 First Mate
2 Guttural Roar
3 Irresistible Faefolk
2 Kayle, Justified
2 Kennen, Keeper of Balance
3 Legion Marauder
2 Lucian, Merciless
2 Noxian Emissary
2 Onslaught
1 Pit Rookie
1 Primal Strength
1 Public Execution
3 Punch First
3 Rampage
2 Rengar, Trophy Hunter
1 Sabotage
2 Tactical Retreat
3 Vi, Peacekeeper
Battlefields:
1 Risen Altar
1 Sandswept Tomb
1 Star Spring
Rune Pool:
8 Body Rune
4 Order Rune
Sideboard:
1 Ambessa, Respected and Feared
2 Decree of Strength
1 Kayle, Justified
1 Public Execution
2 Repulse
1 Sabotage
2 Salvage
` },
];
