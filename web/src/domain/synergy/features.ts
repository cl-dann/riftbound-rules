/* Lapok közötti kapcsolatok (szinergia), build idejű kigyűjtés: minden lapnál mit AD vagy HOZ LÉTRE (give), és mire FIGYEL
   vagy mit IGÉNYEL (need). A kapcsolat egy közös jellemzőn (feature) át jön létre: az egyik lap adja, a másik igényli.
   A kimenet a web/src/generated/synergy.json (scripts/synergy.mjs), a felület lustán tölti (domain/data/load.ts, graph.ts).
   A szövegelemzés a Chain elemző mintáit használja: emlékeztető szöveg nélkül (stripRem), token létrehozás (TOKEN_RE, 440),
   csak-keyword sor (KW_ONLY), költségfeltétel (costCondOf, costCheck: nyomtatott költség, 206, 185.3.a.1).
   Csak a lapszövegből (errata után, txt) vagy a lap adataiból (tag, típus, költség, Might) igazolható kapcsolat kerül be;
   ahol a kapcsolat szabályon múlik (például a token tagje, 187), a jellemző szabályszámot visz. */
import type { Card, Rule } from '../data/schema';
import { KW_ONLY, TOKEN_RE, stripRem } from '../chain/text';
import { costCheck, costCondOf } from '../chain/cost';
import { qref, sentencesOf } from './text';

/** A felület csoportjai: Token, Tag, Név, Mechanika, Erőforrás. */
export type Group = 'tok' | 'tag' | 'name' | 'mech' | 'res';
/** Egy jellemző: kulcs, csoport, súly (1 gyenge, 2 közepes, 3 erős), a két oldal magyar leírása, szabályszámok,
    lg = a deck-legalitásból is ismert kapcsolat (Champion, Signature). */
type Feat = { k: string; g: Group; w: number; give: string; need: string; refs: string; lg?: 1 };
/** Egy találat a lapon: [jellemző index, idézet (mondat hivatkozás vagy tulajdonság szövege), súly, jelzők].
    Jelzők: 1 = csak magára vonatkozik ("buff me", "my [Assault]"), 2 = a lap saját tulajdonsága (nyomtatott keyword, Might). */
export type Hit = [number, number | string, number, number];
export type SynergyData = { v: 1; n: number; f: [string, Group, number, string, string, string, number][]; g: Hit[][]; d: Hit[][] };

const SELF = 1, NAT = 2;
type Pat = { re: RegExp; self?: boolean; w?: number };
type RuleDef = Feat & { giveW?: number; giveP?: Pat[]; needP?: Pat[]; giveIf?: (c: Card) => string | null; needIf?: (c: Card) => string | null };
const P = (re: RegExp, o: Omit<Pat, 're'> = {}): Pat => ({ re, ...o });
const kwLine = (c: Card, k: string) => (c.txt || '').split('\n').some((l) => KW_ONLY.test(stripRem(l).trim()) && new RegExp('\\[' + k + '(?: \\d+)?\\]').test(l));
const isTok = (c: Card) => (c.st || []).includes('Token');
/* a [Reaction] card: any keyword line (after [Hidden] too, Consult the Past); "[Reaction][>]" marks an ability, not the card (813.1.d) */
const reactionCard = (c: Card) => (c.txt || '').split('\n').some((l) => /^(?:\[[A-Za-z' -]+\]\s*)*\[Reaction\](?!\s*\[>\])/.test(stripRem(l).trim()));
const deckCard = (c: Card) => !isTok(c) && ['Unit', 'Spell', 'Gear'].includes(c.t);
/** A lapnak saját [Flow] sora van ("[Flow] [2][A]": a trashből kijátszható, 829.1.b). */
const hasFlow = (c: Card) => (c.txt || '').split('\n').some((l) => /^\[Flow\]/.test(l.trim()));
/** Nem a kézből kijátszás (420.1.a, 420.3): a minták a kijátszó lapon; a kijátszott lap típusa a mondatból. */
const OFF_GIVE = [/\b(?:banish|choose) (?:one|it|one of them)[^.]*\b(?:then|and) play it\b/i, /(?<!you )\bplay (?:it|me|this|that card|a unit|a spell|a card|up to \w+ units?|all units)[^.]*\bfrom (?:your|the|their|any) (?:trash|main deck|deck)\b/i,
  /\bbanish (?:a|the) [^.]*\bfrom among them,? (?:then|and) play it\b/i, /\bplay (?:a|all) units? banished with this\b/i, /\bplay the banished card\b/i, /\byou may play me from your trash\b/i, /\bfrom among them and play it\b/i, /\bgive [^.]*\[Flow\]/i];

/** A saját unit halálát okozó minták (költség vagy hatás). */
const SAC: Pat[] = [
  P(/\bkill (?:a|another|any number of|up to \w+|\d+ other|one of your)? ?(?:other )?friendly (?:\[Mighty\] )?units?\b/i),
  P(/\bkill (?:a|another) (?:[A-Z][\w, ]*? )?(?:unit )?you control\b/),
  P(/\bkill a friendly unit or gear\b/i),
];
/** Mechanika és erőforrás jellemzők. A minták az emlékeztető szöveg nélküli mondatokra futnak. */
const RULES: RuleDef[] = [
  { k: 'death', g: 'mech', w: 3, refs: '808, 429', give: 'friendly unitot öl meg (költségként vagy hatásként)', need: 'a saját unitja halálából profitál ([Deathknell] vagy halálra figyel)',
    giveP: SAC, needP: [P(/\[Deathknell\]/), P(/\bwhen (?:a|another|one or more) (?:other )?(?:buffed )?friendly units? (?:at a battlefield )?(?:dies|die)\b/i), P(/\bwhen another (?:non-\w+ )?unit you control dies\b/i), P(/\bthe first time a friendly unit dies\b/i), P(/\bfriendly unit (?:or gear )?died\b/i), P(/\bnon-token unit they control dies\b/i)] },
  { k: 'fodder', g: 'tok', w: 2, refs: '185, 429', give: 'token unitot hoz létre, ami feláldozható', need: 'friendly unitot áldoz fel', needP: SAC.concat([P(/\brecycle another friendly unit\b/i)]) },
  { k: 'tokunit', g: 'tok', w: 2, refs: '185.2', give: 'token unitot hoz létre', need: 'a token unitokra épít',
    needP: [P(/(?<!non-)\btoken units?\b/i), P(/\byour tokens\b/i), P(/\bwould play a (?:unit )?token\b/i), P(/\bwould play a unit token\b/i)] },
  { k: 'gearcount', g: 'tok', w: 2, refs: '185.2.d, 187.5', give: 'gear tokent hoz létre', need: 'a gearjei számára vagy feláldozására épít',
    needP: [P(/\bfor each (?:friendly )?gear\b/i), P(/\bgear you control\b/i), P(/\bcontrol (?:two|three|\d+) or more (?:other )?gear\b/i), P(/\bkill a friendly (?:unit or )?gear\b/i), P(/\bkill (?:a|another) friendly gear\b/i), P(/\beach friendly gear\b/i), P(/\bnumber of gear you control\b/i)] },
  { k: 'hidden', g: 'mech', w: 3, refs: '811, 422', give: '[Hidden] lap, elrejthető (Hide)', need: 'az elrejtett vagy facedown lapokra épít',
    giveIf: (c: Card) => (kwLine(c, 'Hidden') ? '[Hidden]' : null),
    needP: [P(/\bwhen you hide\b/i), P(/\bplay (?:a|any) card from (?:face ?down|\[Hidden\])\b/i), P(/(?<!their )\bfacedown cards?\b/i), P(/\bcards? with \[Hidden\]/i), P(/\bhide an additional card\b/i), P(/\byou can hide\b/i), P(/\bhide a card with \[Hidden\]/i)] },
  { k: 'offhand', g: 'mech', w: 3, refs: '420.1.a, 420.3, 811.1.c.3, 829.1.b', give: 'lapot játszik ki nem a kézből (deckből, trashből, facedown vagy banishmentből)', need: 'a nem kézből kijátszott lapokra épít' },
  { k: 'offhandunit', g: 'mech', w: 3, refs: '420.1.a, 420.3', give: 'unitot játszik ki nem a kézből', need: 'a nem kézből kijátszott unitokra épít' },
  { k: 'offhandspell', g: 'mech', w: 3, refs: '420.1.a, 420.3', give: 'spellt játszik ki nem a kézből', need: 'a nem kézből kijátszott spellre épít' },
  { k: 'oppturn', g: 'mech', w: 2, refs: '813', give: '[Reaction] lap, az ellenfél körében is kijátszható', need: 'az ellenfél körében kijátszott lapokra épít',
    giveIf: (c: Card) => (reactionCard(c) && deckCard(c) ? '[Reaction]' : null),
    giveP: [P(/\byour spells have \[Reaction\]/i)], needP: [P(/(?<!\bplay a spell )\bon an opponent's turn\b/i)] },
  /* "When you play a spell on an opponent's turn" (Chemtech Cask): only a [Reaction] spell meets it, a unit or gear does not (420.4) */
  { k: 'oppturnspell', g: 'mech', w: 2, refs: '813, 420.4', give: '[Reaction] spell, az ellenfél körében is kijátszható', need: 'az ellenfél körében kijátszott spellekre épít',
    giveIf: (c: Card) => (c.t === 'Spell' && reactionCard(c) ? '[Reaction]' : null),
    giveP: [P(/\byour spells have \[Reaction\]/i)], needP: [P(/\bplay a spell on an opponent's turn\b/i)] },
  { k: 'buff', g: 'mech', w: 3, refs: '427', give: 'buffot ad', need: 'a buffolt unitokra vagy a buff elköltésére épít',
    giveP: [P(/\[?buff\]? me\b/i, { self: true }), P(/(?<!spend (?:a|my|its) )\[Buff\]/i), P(/(?<!spend (?:a|my|its|any number of) )\bbuffs? (?:a|an|it|another|two|up to|all|the|each|them)\b/i)],
    needP: [P(/\bspend my buff\b/i, { self: true }), P(/\bwhile I'm buffed\b/i, { self: true }), P(/\bwhen you buff me\b/i, { self: true }), P(/\bI can have any number of buffs\b/i, { self: true }),
      P(/\bspend (?:a|its|any number of|\d+) buffs?\b/i), P(/\bbuffed\b/i), P(/\bwhen you (?:buff|spend a buff)\b/i), P(/\bbuffs give\b/i), P(/\bfor each buff\b/i)] },
  { k: 'stun', g: 'mech', w: 3, refs: '424', give: 'stunol', need: 'a stunolt unitokra épít',
    giveP: [P(/\[Stun\]/i), P(/\bstun (?:a|an|it|all|one|that|the)\b/i)], needP: [P(/\bstunned (?:enemy )?units?\b/i), P(/\bwhen you \[?stun\]?\b/i), P(/\bcontrols a stunned unit\b/i), P(/\bstunned enemy unit\b/i)] },
  { k: 'xp', g: 'mech', w: 3, refs: '728, 823, 824', give: 'XP-t ad', need: 'XP-t használ ([Level] vagy XP elköltése)',
    giveP: [P(/\bgains? \d+ XP\b/i), P(/\[Hunt(?: \d+)?\]/), P(/\bgain 1 XP for each\b/i)], needP: [P(/\[Level \d+\]/), P(/\bspend \d+ XP\b/i), P(/\bpay \d+ XP\b/i), P(/\bgained XP\b/i)] },
  { k: 'equip', g: 'mech', w: 3, refs: '150, 818, 821', give: 'Equipment', need: 'Equipmentre épít',
    giveIf: (c: Card) => ((c.tg || []).includes('Equipment') ? 'Equipment' : null),
    needP: [P(/\[Weaponmaster\]/), P(/(?<!this |detach an |detach that |detach )\bEquipment\b/), P(/(?<!the )\bequipped\b/i)] },
  { k: 'banish', g: 'mech', w: 2, refs: '428', give: 'saját lapot banishel', need: 'a saját lap banisheléséből profitál',
    giveIf: (c: Card) => (hasFlow(c) ? '[Flow]: kijátszás után banishelődik (829.1.b)' : null),
    giveP: [P(/\bbanish (?:a friendly|the top|one|it|me|this|a card from your|up to one|\d+ cards? from your|your)\b/i), P(/\bgive [^.]*\[Flow\]/i)], needP: [P(/\bwhen you banish a card you own\b/i)] },
  { k: 'trash', g: 'mech', w: 2, refs: '108.2, 423, 441', give: 'lapot tesz a trashbe (discard, [Burn])', need: 'a trashben lévő lapokra épít',
    giveP: [P(/(?<!they )\bdiscards? (?:\d+|a|your|that|it|two)\b/i), P(/(?<!they )\[Burn(?: \d+)?\]/i), P(/\binto (?:your|its owner's) trash\b/i), P(/\bput [^.]*\b(?:in|into) your trash\b/i)],
    needP: [P(/\bfrom your trash\b/i), P(/\bin your trash\b/i), P(/\bfrom any trash\b/i), P(/\[Flow\]/)] },
  { k: 'recycle', g: 'mech', w: 2, refs: '417', give: 'lapot recycle-öl', need: 'a recycle-ből profitál',
    /* "They recycle that card" (Decree of Strength), "Their owners recycle them" (Disposal Order): the opponent recycles, not you (417.1.c) */
    giveP: [P(/(?<!when you |\bthey |\btheir owners |\bits owner )\brecycles? (?!a rune|one of your runes|all your runes)/i)], needP: [P(/\bwhen you recycle (?:one or more )?cards?\b/i)] },
  { k: 'runerecycle', g: 'res', w: 2, refs: '417.1.b', give: 'rune-t recycle-öl', need: 'a rune recycle-ből profitál',
    giveP: [P(/\brecycle (?:all your runes|one of your runes|a rune)\b/i)], needP: [P(/\bwhen you recycle a rune\b/i)] },
  { k: 'mighty', g: 'mech', w: 2, refs: '706, 708', give: '[Mighty] unit (Might 5 vagy több)', need: 'a [Mighty] unitokra épít',
    giveIf: (c: Card) => (c.t === 'Unit' && !isTok(c) && c.m != null && c.m >= 5 ? 'nyomtatott Might ' + c.m : null), giveW: 1,
    needP: [P(/\b(?:I was|while I'm) \[Mighty\]/i, { self: true }), P(/\[Mighty\]/)] },
  { k: 'empower', g: 'mech', w: 2, refs: '442, 828', give: 'másik lapot empowerel', need: 'az [Empowered] állapotra épít',
    giveP: [P(/(?<!when you )\bempower (?:a|another(?! gear)|something|it|up to|that)\b/i)], needP: [P(/\[Empowered\]/, { self: true })] },
  /* "Empower another gear" (Hextech Formula) csak gearnek ad; a "When you empower something else" (Mel, Ambessa) figyel, nem ad */
  { k: 'empowergear', g: 'mech', w: 2, refs: '442, 828', give: 'másik geart empowerel', need: 'gear, az [Empowered] állapotra épít',
    giveP: [P(/\bempower another gear\b/i)], needIf: (c: Card) => (c.t === 'Gear' && /\[Empowered\]/.test(c.txt || '') ? '[Empowered]' : null) },
  { k: 'legion', g: 'mech', w: 1, refs: '812.1.b.1', give: '0 Energy költségű lap, könnyen kijátszható előtte', need: '[Legion]: egy másik lap kijátszása kell előtte',
    giveIf: (c: Card) => (deckCard(c) && c.e === 0 ? 'Energy 0' : null), needP: [P(/\[Legion\]/)] },
  { k: 'dmgspell', g: 'mech', w: 2, refs: '712', give: 'damage-et osztó spell', need: 'a spellek damage-ét növeli (Bonus Damage)',
    giveIf: (c: Card) => (c.t === 'Spell' && /\bdeal \d+\b/i.test(stripRem(c.txt || '')) ? 'damage-et oszt' : null),
    needP: [P(/\byour spells(?: and abilities)? deal \d+ Bonus Damage\b/i)] },
  { k: 'spellplay', g: 'mech', w: 1, refs: '420.4', give: 'spell', need: 'spell kijátszására triggerel',
    giveIf: (c: Card) => (c.t === 'Spell' && !isTok(c) ? 'Spell' : null),
    needP: [P(/\bwhen(?:ever)? you play (?:a|your first|your second|two or more) spells?\b(?![^.]*\b(?:costs?|on an opponent's turn)\b)/i)] },
  { k: 'gearplay', g: 'mech', w: 1, refs: '420.4', give: 'gear', need: 'gear kijátszására triggerel',
    giveIf: (c: Card) => (c.t === 'Gear' && !isTok(c) ? 'Gear' : null),
    needP: [P(/\bwhen(?:ever)? you play a (?:non-token )?gear\b/i), P(/\bthe first time you play a non-token gear\b/i)] },
  { k: 'runes', g: 'res', w: 2, refs: '160, 431', give: 'rune-t channelel vagy readyz', need: 'a rune-ok számára vagy a channelre épít',
    giveP: [P(/\bchannel (?:\d+|a|an additional|one) runes?\b/i), P(/\bready (?:up to \d+ |\d+ |your |all your |all )?runes?\b/i)],
    needP: [P(/\bfor each rune you control\b/i), P(/\b\d+ or more runes\b/i), P(/\bwhen you channel\b/i), P(/\byour rune deck is empty\b/i)] },
  { k: 'spellpower', g: 'res', w: 1, refs: '430', give: 'Powert ad, csak spellre', need: 'Power költségű spell',
    needIf: (c: Card) => (c.t === 'Spell' && c.p != null && c.p >= 1 ? 'Power költség ' + c.p : null) },
  { k: 'power', g: 'res', w: 1, refs: '430', give: 'Powert ad ([Add])', need: 'legalább 2 Power költségű lap',
    giveP: [P(/\[Add\] (?:\[[A-Z]\])+/)], needIf: (c: Card) => (deckCard(c) && c.p != null && c.p >= 2 ? 'Power költség ' + c.p : null) },
  { k: 'energy', g: 'res', w: 1, refs: '430', give: 'Energyt ad ([Add])', need: 'legalább 6 Energy költségű lap',
    giveP: [P(/\[Add\] \[\d+\]/)], needIf: (c: Card) => (deckCard(c) && c.e != null && c.e >= 6 ? 'Energy ' + c.e : null) },
  { k: 'endready', g: 'res', w: 1, refs: '317, 813', give: 'a saját köre végén erőforrást readyz, így az ellenfél körében is fizethet', need: '[Reaction] lap, az ellenfél körében kijátszható',
    giveP: [P(/\bat the end of your turn, (?:you may )?ready\b/i)], needIf: (c: Card) => (reactionCard(c) && deckCard(c) ? '[Reaction]' : null) },
  { k: 'points', g: 'res', w: 2, refs: '470.2, 194.1.c', give: 'pontot szerez a hold és conquer mellett', need: 'a saját pontszámára épít',
    giveP: [P(/(?<!opponent[^.]*)\byou score \d+ points?\b/i), P(/^(?:\[[^\]]+\]\s*)*score \d+ points?\b/i), P(/,\s*score \d+ points?\b/i)],
    needP: [P(/\byour points\b/i), P(/\bincreased by your points\b/i), P(/(?<!opponent's )\byour score\b(?! is not)/i)] },
  { k: 'conquer', g: 'res', w: 1, refs: '471.1', give: 'unitot juttat battlefieldre (mozgatás, [Ganking])', need: 'conquerre triggerel',
    giveP: [P(/\bgive [^.]*\[Ganking\]/i), P(/\bunits?\b[^.]* have \[Ganking\]/i), P(/\bcan be played to any battlefield\b/i), P(/\bmove (?:a|any number of|up to \w+|an exhausted)? ?(?:friendly )?units?[^.]* to (?:a|this|that|any|its) battlefield\b(?! you control)/i)],
    needP: [P(/\bwhen you conquer(?! here)\b/i)] }, // a move to a battlefield you already control is no conquer (471.1)
];
/** Keyword, amit egy lap kihasznál ("my [Assault]", "units with [Tank]"), és amit más lapok adnak vagy maguktól tudnak. */
const KWS = ['Assault', 'Shield', 'Tank', 'Ganking', 'Deflect', 'Temporary'];
const KWREF: Record<string, string> = { Assault: '807', Shield: '814', Tank: '815', Ganking: '810', Deflect: '809', Temporary: '816' };
KWS.forEach((K) => RULES.push({ k: 'kw:' + K, g: 'mech', w: 2, refs: KWREF[K], give: '[' + K + ']-ot ad vagy tud', need: (/^[AEIOU]/.test(K) ? 'az [' : 'a [') + K + '] keywordre épít',
  giveIf: (c: Card) => (c.t === 'Unit' && kwLine(c, K) ? '[' + K + ']' : null),
  giveP: [P(new RegExp('\\bgives?\\b[^.]*\\[' + K, 'i')), P(new RegExp('\\b(?:units?|Mechs?|Equipment)\\b[^.]* have \\[' + K, 'i')), P(new RegExp('\\beach give \\[' + K, 'i'))],
  needP: [P(new RegExp('\\b(?:my|its) \\[' + K + '\\]', 'i'), { self: true }), P(new RegExp('\\bunits (?:here )?with \\[' + K + '\\]', 'i')), P(new RegExp('\\btheir \\[' + K + '\\]', 'i'))] }));


/** Token definíciók a Core Rules 187-ből: név, típus, tagek, keywordök, szöveg (szabályszámmal). */
export type TokenDef = { n: string; kind: string; tags: string[]; kws: string[]; txt: string; rule: string };
export function tokenDefs(rules: Rule[]): TokenDef[] {
  return rules.filter((r) => /^187\.\d+$/.test(r[0])).flatMap((r) => {
    const t = r[1]; const m = /^(?:An?|The) (?:\d+ \[M\] )?(.+?) (?:battlefield |gear |unit )?token\b/.exec(t); const k = /\bdomainless (\w+) token\b/.exec(t);
    if (!m || !k) return [];
    return [{ n: m[1], kind: k[1], tags: [...t.matchAll(/\bthe ([A-Z][\w' ]*?) tag\b/g)].map((x) => x[1]), kws: [...t.matchAll(/\bthe ([A-Z][\w-]*) keyword\b/g)].map((x) => x[1]),
      txt: [...t.matchAll(/“([^”]*)”/g)].map((x) => x[1]).join('\n'), rule: r[0] }];
  });
}

const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Egy főnév (tag, tokennév) említése a mondatban, ha nem létrehozás, nem enemy, nem "non-X". */
function mentions(s: string, word: string, skip: [number, number][]): boolean {
  const re = new RegExp("(?<![\\w'-])" + escRe(word) + "(?:s|es|'s|s')?(?![\\w'])", 'g'); let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    const at = m.index; if (skip.some(([a, b]) => at >= a && at < b)) continue;
    const pre = s.slice(Math.max(0, at - 24), at);
    if (/(?:\benemy|\bopponent's|\bopponents'|\ban opponent controls)\s+(?:[\w[\]]+\s+)?$/i.test(pre) || /non-$/i.test(pre) || /\btokens? from\s+$/i.test(pre)) continue;
    return true;
  }
  return false;
}

type Ctx = { feats: Feat[]; idx: Map<string, number>; tokens: Map<string, TokenDef>; tagWords: string[]; champTags: Set<string> };
function fid(X: Ctx, f: Feat): number { let i = X.idx.get(f.k); if (i == null) { i = X.feats.length; X.feats.push(f); X.idx.set(f.k, i); } return i; }
const add = (out: Hit[], h: Hit) => { const o = out.find((x) => x[0] === h[0]); if (!o) out.push(h); else if (h[2] > o[2] || (o[3] & SELF && !(h[3] & SELF))) { o[1] = h[1]; o[2] = h[2]; o[3] = h[3]; } };

const tagFeat = (X: Ctx, t: string): Feat => X.champTags.has(t)
  ? { k: 'cname:' + t, g: 'name', w: 3, give: t + ' unit (Champion tag: ' + t + ')', need: 'név szerint ' + (/^[AEIOUÁÉÍÓÖŐÚÜŰ]/i.test(t) ? 'az ' : 'a ') + t + ' unitokra hivatkozik', refs: '133.8.b' }
  : { k: 'tag:' + t, g: 'tag', w: 3, give: t + ' tagű lap', need: (/^[AEIOUÁÉÍÓÖŐÚÜŰ]/i.test(t) ? 'az ' : 'a ') + t + ' tagű lapokra épít', refs: '133.8.a' };
const tokFeat = (n: string, rule: string): Feat => ({ k: 'tok:' + n, g: 'tok', w: 3, give: n + ' tokent hoz létre', need: (/^[AEIOUÁÉÍÓÖŐÚÜŰ]/i.test(n) ? 'az ' : 'a ') + n + ' tokenekre épít', refs: '440, ' + rule });

/** Egy lap give és need találatai (a token- és költségjellemzők nélkül, azokat a buildGraph egészíti ki). */
function cardFeatures(c: Card, X: Ctx, cards: Card[]): { give: Hit[]; need: Hit[] } {
  const give: Hit[] = [], need: Hit[] = [];
  const S = sentencesOf(c.txt);
  S.forEach((line, li) => line.forEach((s, si) => {
    const q = qref(li, si);
    const tokRe = new RegExp(TOKEN_RE.source, 'g'); const skip: [number, number][] = []; let m: RegExpExecArray | null;
    while ((m = tokRe.exec(s))) {
      skip.push([m.index, m.index + m[0].length]);
      const name = m[4], kind = (m[5] || '').toLowerCase(); const def = X.tokens.get(name);
      const k2 = kind || (def ? def.kind : 'unit');
      if (k2 === 'unit') { add(give, [fid(X, RULES0.tokunit), q, 2, 0]); add(give, [fid(X, RULES0.fodder), q, 2, 0]); }
      if (k2 === 'gear') add(give, [fid(X, RULES0.gearcount), q, 2, 0]);
      const tags = def ? def.tags : X.tagWords.includes(name) ? [name] : [];
      tags.forEach((t) => add(give, [fid(X, { ...tagFeat(X, t), refs: '133.8.a' + (def ? ', ' + def.rule : '') }), q, 3, 0]));
      if (!X.tagWords.includes(name)) add(give, [fid(X, tokFeat(name, def ? def.rule : '187')), q, 3, 0]);
      if (def && /\[Add\] \[A\]/.test(def.txt)) add(give, [fid(X, RULES0.power), q, 1, 0]);
      (def ? def.kws : []).concat(((m[7] || '').match(/\[([A-Z][\w-]*)/g) || []).map((x) => x.slice(1))).forEach((kw) => { const r = RULES0['kw:' + kw]; if (r) add(give, [fid(X, r), q, 1, 0]); });
    }
    /* Battlefield token (Brush, Baron Pit, 187.8, 187.9): a létrehozó lap átveszi a token igényeit (Brush: Bird, Cat, Dog, Poro, Ivern). */
    const bt = /\b(?:with|add) (?:a|an|the) ([A-Z][\w']*(?: [A-Z][\w']*)*) battlefield token\b/.exec(s);
    if (bt) { const tc = cards.find((x) => x.n === bt[1] && isTok(x)); if (tc && tc !== c) cardFeatures(tc, X, cards).need.forEach((h) => add(need, [h[0], q, h[2], h[3]])); }
    /* tagek és tokennevek említése */
    X.tagWords.forEach((t) => { if (mentions(s, t, skip)) add(need, [fid(X, tagFeat(X, t)), q, 3, 0]); });
    X.tokens.forEach((def, n) => { if (!X.tagWords.includes(n) && mentions(s, n, skip)) add(need, [fid(X, tokFeat(n, def.rule)), q, 3, 0]); });
    /* nem a kézből kijátszás: a kijátszott lap típusa szerint (unit, spell); "I cost ... less to play from anywhere other than your hand" csak magára */
    if (OFF_GIVE.some((re) => re.test(s))) {
      /* "play the banished card" (Dockside Lock-Up): the card banished by the same card, a unit if it banishes "a unit" */
      const banU = /\bplay the banished card\b/i.test(s) && /\bbanish (?:a|an|another) (?:enemy |friendly )?unit\b/i.test(c.txt || '');
      const ty = banU ? ['unit'] : /\bplay (?:me|this)\b/i.test(s) ? [c.t.toLowerCase()] : /\bspells?\b/i.test(s) ? ['spell'] : /\bunits?\b/i.test(s) ? ['unit'] : /\bgear\b/i.test(s) ? [] : /\bplay (?:me|this)\b/i.test(s) ? [c.t.toLowerCase()] : ['unit', 'spell'];
      add(give, [fid(X, RULES0.offhand), q, 3, 0]); ty.forEach((t) => { const r = RULES0['offhand' + t]; if (r) add(give, [fid(X, r), q, 3, 0]); });
    }
    if (/\bfrom anywhere other than (?:your|a player's) hand\b/i.test(s)) {
      if (/\bunits played\b/i.test(s)) add(need, [fid(X, RULES0.offhandunit), q, 3, 0]);
      else if (/\bI cost\b/.test(s)) { const r = RULES0['offhand' + c.t.toLowerCase()]; if (r) add(need, [fid(X, r), q, 3, SELF]); }
      else add(need, [fid(X, RULES0.offhand), q, 3, 0]);
    }
    /* mechanika és erőforrás minták */
    RULES.forEach((r) => {
      /* egy mondaton belül a csak magára vonatkozó minta ("[Buff] me") megelőzi az általánosat */
      const hit = (ps: Pat[] | undefined, out: Hit[]) => { const m = (ps || []).filter((p) => p.re.test(s)); const sm = m.filter((p) => p.self); (sm.length ? sm : m).forEach((p) => add(out, [fid(X, RULES0[r.k]), q, p.w || r.w, p.self ? SELF : 0])); };
      /* cards revealed from an opponent's deck (Drakehound Packmaster): banished and recycled cards are owned by the opponent and go to
         their deck (417.1.c), so "a card you own" and "when you recycle ... to your Main Deck" do not apply */
      const oppCards = (r.k === 'banish' || r.k === 'recycle') && /\b(?:each opponent's|an opponent's|opponents') (?:Main Deck|trash)/i.test(line.join(' ')) && !/\byour (?:Main Deck|trash)\b/i.test(line.join(' '));
      if (!oppCards) hit(r.giveP, give);
      hit(r.needP, need);
    });
    /* "Use only to play spells": a Power csak spellre (Kai'Sa, Daughter of the Void) */
    if (/\[Add\]/.test(s) && /\bonly to play spells\b/i.test(line.join(' '))) add(give, [fid(X, RULES0.spellpower), q, 1, 0]);
  }));
  RULES.forEach((r) => {
    const g = r.giveIf && r.giveIf(c); if (g) add(give, [fid(X, RULES0[r.k]), g, r.giveW || r.w, /^\[/.test(g) && r.k.startsWith('kw:') ? NAT : 0]);
    const n = r.needIf && r.needIf(c); if (n) add(need, [fid(X, RULES0[r.k]), n, r.w, 0]);
  });
  /* [Hidden] (facedown állásból, 811.1.c.3) és [Flow] (trashből, 829.1.b): a lap maga játszható ki nem a kézből */
  const ofp = deckCard(c) && kwLine(c, 'Hidden') ? '[Hidden]: facedown állásból kijátszható' : deckCard(c) && hasFlow(c) ? '[Flow]: a trashből kijátszható' : null;
  if (ofp) { add(give, [fid(X, RULES0.offhand), ofp, 3, NAT]); const r = RULES0['offhand' + c.t.toLowerCase()]; if (r) add(give, [fid(X, r), ofp, 3, NAT]); }
  /* a lap saját tagjei: give (a legend Champion tagje nem, azt a champ: jellemző viszi) */
  if (c.t !== 'Legend') (c.tg || []).forEach((t) => { if (X.tagWords.includes(t)) add(give, [fid(X, tagFeat(X, t)), 'tag: ' + t, 3, 0]); });
  /* Champion és Signature (103.3.a.2, 103.3.d.2): a deck-legalitásból is ismert kapcsolat */
  const ch = (c.tg || []).filter((t) => X.champTags.has(t));
  if (c.t === 'Legend' && c.ch) { add(need, [fid(X, champFeat(c.ch)), 'Champion Legend: ' + c.ch, 3, 0]); add(need, [fid(X, sigFeat(c.ch)), 'Champion Legend: ' + c.ch, 3, 0]); }
  if (c.t === 'Unit' && (c.st || []).includes('Champion')) ch.forEach((t) => add(give, [fid(X, champFeat(t)), 'Champion unit, tag: ' + t, 3, 0]));
  if ((c.st || []).includes('Signature')) ch.forEach((t) => { add(give, [fid(X, sigFeat(t)), 'Signature, tag: ' + t, 3, 0]); add(need, [fid(X, champFeat(t)), 'Signature, tag: ' + t, 2, 0]); });
  /* a csak spellre költhető Power (spellpower) nem általános Power */
  if (give.some((h) => h[0] === fid(X, RULES0.spellpower))) { const pw = fid(X, RULES0.power); const k = give.findIndex((h) => h[0] === pw); if (k >= 0) give.splice(k, 1); }
  return { give, need };
}
const champFeat = (t: string): Feat => ({ k: 'champ:' + t, g: 'name', w: 3, give: 'Chosen Champion lehet (' + t + ')', need: t + ' Champion unitokkal egy deckben', refs: '103.3.a.2', lg: 1 });
const sigFeat = (t: string): Feat => ({ k: 'sig:' + t, g: 'name', w: 3, give: t + ' Signature lap', need: t + ' Signature lapjaival egy deckben', refs: '103.3.d.2', lg: 1 });

/** A szabályok jellemzői kulcs szerint (a minták nélkül). */
const RULES0: Record<string, Feat> = Object.fromEntries(RULES.map((r) => [r.k, { k: r.k, g: r.g, w: r.w, give: r.give, need: r.need, refs: r.refs }]));

/** Költségfeltételes kijátszás ("When you play a spell that costs [5] or more", "play a unit with cost no more than [3] from your
    trash"): a feltételnek a nyomtatott költségükkel megfelelő lapok adják (costCheck, 206). Változós feltétel (pont, Might) kimarad. */
function costNeeds(c: Card, X: Ctx, cards: Card[], G: Hit[][], ci: number, need: Hit[]) {
  sentencesOf(c.txt).forEach((line, li) => line.forEach((s, si) => {
    if (!/\b(?:when(?:ever)? you play(?! (?:me|this)\b)|you may play|play (?:a|an|up to \w+)\b[^.]*\bfrom (?:your|the) (?:trash|hand|main deck)|from among them)\b/i.test(s) || /\benemy\b|\bopponent/i.test(s)) return;
    const cc = costCondOf(s); if (!cc || [cc.e, cc.p].some((x) => x && typeof x[1] !== 'number')) return;
    const types = [/\bspells?\b/i.test(s) && 'Spell', /\bunits?\b/i.test(s) && 'Unit', /\bgear\b/i.test(s) && 'Gear'].filter(Boolean) as string[];
    if (!types.length) return;
    const HU: Record<string, string> = { Spell: 'spell', Unit: 'unit', Gear: 'gear' };
    const prov = cards.map((x, i) => [x, i] as const).filter(([x]) => types.includes(x.t) && deckCard(x) && x !== c && costCheck(cc, x) === '');
    const w = prov.length <= 120 ? 2 : 1;
    const OPH: Record<string, string> = { '<=': 'legfeljebb', '>=': 'legalább', '<': 'kevesebb, mint' };
    const ccHu = [cc.e && OPH[cc.e[0]] + ' ' + cc.e[1] + ' Energy', cc.p && OPH[cc.p[0]] + ' ' + cc.p[1] + ' Power'].filter(Boolean).join(' és ') + ' költségű';
    /* "from among them ... draw it" (Fate Weaver) nem kijátszás, hanem a megnézett lapok közüli választás */
    const vb = /\bplay\b/i.test(s) ? 'kijátszására' : 'kiválasztására';
    const f = fid(X, { k: 'cost:' + types.join('/') + ':' + cc.t + (vb === 'kijátszására' ? '' : ':sel'), g: 'mech', w, give: types.map((t) => HU[t]).join(' vagy ') + ', ' + ccHu, need: ccHu + ' ' + types.map((t) => HU[t]).join(' vagy ') + ' ' + vb + ' épít', refs: '206, 131.2.a' });
    add(need, [f, qref(li, si), w, 0]);
    prov.forEach(([x, i]) => { if (i !== ci) add(G[i], [f, 'Energy ' + (x.e ?? 0) + (x.p ? ', Power ' + x.p : ''), w, 0]); });
  }));
}

/** A teljes gráf: minden lap give és need listája, a közös jellemzőkkel. Determinisztikus (a kártyák sorrendjében). */
export function buildGraph(cards: Card[], rules: Rule[]): SynergyData {
  const tokens = new Map(tokenDefs(rules).map((d) => [d.n, d]));
  const champTags = new Set(cards.filter((c) => c.t === 'Legend' && c.ch).map((c) => c.ch as string));
  const tagWords = [...new Set(cards.flatMap((c) => c.tg || []))].filter((t) => t !== 'Equipment').sort();
  const X: Ctx = { feats: [], idx: new Map(), tokens, tagWords, champTags };
  Object.values(RULES0).forEach((f) => fid(X, f));
  const G: Hit[][] = [], N: Hit[][] = [];
  cards.forEach((c, i) => { const r = cardFeatures(c, X, cards); G[i] = r.give; N[i] = r.need; });
  cards.forEach((c, i) => costNeeds(c, X, cards, G, i, N[i]));
  /* A jellemzőt csak akkor tartjuk meg, ha van adója és igénylője is (különben nem ad kapcsolatot). */
  const used = X.feats.map((_, f) => G.some((h) => h.some((x) => x[0] === f)) && N.some((h) => h.some((x) => x[0] === f)));
  const map = new Map<number, number>(); const feats: Feat[] = [];
  X.feats.forEach((f, i) => { if (used[i]) { map.set(i, feats.length); feats.push(f); } });
  const remap = (a: Hit[]) => a.filter((h) => map.has(h[0])).map((h): Hit => [map.get(h[0])!, h[1], h[2], h[3]]).sort((a, b) => a[0] - b[0]);
  return { v: 1, n: cards.length, f: feats.map((f) => [f.k, f.g, f.w, f.give, f.need, f.refs, f.lg || 0]), g: G.map(remap), d: N.map(remap) };
}
