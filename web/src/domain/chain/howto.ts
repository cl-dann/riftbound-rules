/* "Működés lépésenként": a lap szövegének számozott lépései, a Chain elemző felbontásával (abilityk, triggerek, költségsor,
   utasítások, célpontok, művelet). Egy lépés egy mondat, a szabályszám a lépés végén. Az utasítás szövege szó szerint, angolul
   idézve áll, előtte a művelet magyar neve; a kártya-ablak lustán tölti (shared/ui/HowItWorks.tsx). */
import { D } from '../data/store';
import { actOf } from './actions';
import { abilitiesOf, phrasesTxt, splitInstr } from './parser';
import { COST_LINE, DK_LINE, KW_HEAD, KW_ONLY, OR_ACT, TRIG_LINE, stripRem } from './text';
import type { CardLike, TargetParam } from './types';

type HowStep = { t: string; r: string };
export type HowBlock = { title: string; steps: HowStep[] };

/** A művelet magyar neve és szabályszáma (actOf k); az ismeretlen művelet neve "Hatás". */
const ACT: Record<string, [string, string]> = {
  draw: ['Húzás', '414'], might: ['Might módosítás', '143.2'], deck: ['A deck lapjai', '437'], token: ['Token létrehozása', '440'],
  choose: ['Választás', '355.10'], dmg: ['Damage', '418'], dmgM: ['Damage a Might alapján', '418'], dmgKw: ['Damage a keyword értékével', '418'],
  fight: ['Kölcsönös damage', '418'], kill: ['Kill', '429'], ready: ['Ready', '416'], runes: ['Rune-ok readyzése', '416'], move: ['Mozgatás', '421'],
  base: ['Mozgatás a base-be', '421'], grantAb: ['Képesség adása', '479.3.a'], buff: ['Buff', '427'], hand: ['Kézbe kerül', ''], playcard: ['Kijátszás hatásból', '420.3'], replay: ['Újrakijátszás', '420.3'],
  banish: ['Banish', '428'], kw: ['Keyword adása', ''], add: ['Erőforrás hozzáadása', '430'], channel: ['Channel', '431'], costmod: ['Költségmódosítás', '356'],
  cost: ['További költség', '204.2'], stun: ['Stun', '424'], discard: ['Discard', '423'], modal: ['Mód választása', '355.3'], restrict: ['Korlátozás', ''],
  xp: ['XP', '728'], exhaust: ['Exhaust', '415'], score: ['Pontszerzés', '469'], counter: ['Counter', '426'], delayed: ['Késleltetett hatás', '390'],
  empower: ['Empower', '442'], disempower: ['Disempower', '443'], reflex: ['Reflexív trigger', '387'], pay: ['Fizetés', '445'], swap: ['Csere', '434'],
  recall: ['Recall', '456'], setbase: ['Alap Might beállítása', '143.2'], double: ['Duplázás', '433'], saveNext: ['Replacement', '367'], dieRepl: ['Replacement', '367'],
  attach: ['Attach', '435'], detach: ['Detach', '436'], showoff: ['Show Off', '832'], enterReady: ['Ready belépés', '143.4.a'], nextReady: ['Ready belépés', '143.4.a'],
  nextAccel: ['Accelerate', '805'], prevent: ['Prevent', '438'], dbldmg: ['Damage duplázása', '433'], win: ['Győzelem', '193'], heal: ['Heal', '419'],
  extraturn: ['Extra kör', '734'], untgt: ['Célozhatatlanság', '756'], control: ['Kontrollváltás', ''], ctrlUntil: ['Kontrollváltás', ''],
  mightEq: ['Might módosítás', '143.2'], other: ['Hatás', ''], perm: ['Engedély', ''], todeck: ['A deckbe kerül', ''], swapMight: ['Might csere', '434'], spendBuffReady: ['Buff elköltése', '427'], dmgMarked: ['Damage', '418'],
};
const REL: Record<string, string> = { friendly: 'saját ', enemy: 'enemy ', any: '' };
const TYP: Record<string, string> = { unit: 'unit', gear: 'gear', spell: 'spell vagy ability', battlefield: 'battlefield', perm: 'permanent' };

/** A célpontok rövid leírása ("1 enemy unit, legfeljebb 1 saját unit"), vagy null, ha nincs célpont. */
function targetsHu(e: string): string | null {
  /* "up to N units, gear, and/or runes" (Acceleration Gate): egy összesített felső korlát vegyes típusokra */
  const mix = /\bup to (\d+) ((?:units?|gear|runes?)(?:, (?:units?|gear|runes?))*,? (?:and\/or|or) (?:units?|gear|runes?))\b/i.exec(e);
  if (mix) return 'összesen legfeljebb ' + mix[1] + ' ' + mix[2].replace(/,? (?:and\/or|or) /, ' vagy ').replace(/\b(unit|rune)s\b/g, '$1');
  const L = phrasesTxt(e);
  /* "ready or exhaust a legend" (Royal Entourage), "ready a friendly legend": the legend is a target (355.10.a example), the parser has no legend target type */
  const lg = /\b(?:ready|exhaust)\b[^.]*?\b(?:an?|(friendly|enemy)) legend\b/i.exec(e);
  if (!L.length && lg) return '1 ' + (lg[1] ? REL[lg[1].toLowerCase()] : '') + 'legend';
  if (!L.length) return null;
  /* "a spell": csak spell; "spell or ability": mindkettő; csak "ability": ability */
  const spTyp = (p: TargetParam) => (p.orAb ? 'spell vagy ability' : /\babilit(?:y|ies)\b/i.test(e) && !/\bspells?\b/i.test(e) ? 'ability' : 'spell');
  /* "any number of" (355.13): the parser keeps a few slots for the analysis, the card allows any count, zero included */
  const key = (p: TargetParam) => (p.any ? 'ANY ' : p.opt ? 'legfeljebb ' : '') + (REL[p.rel] ?? '') + (p.type === 'spell' ? spTyp(p) : TYP[p.type] || p.type);
  const cnt = new Map<string, number>(); L.forEach((p) => cnt.set(key(p), (cnt.get(key(p)) || 0) + 1));
  return [...cnt].map(([k, n]) => (k.startsWith('ANY ') ? 'bármennyi (nulla is lehet) ' + k.slice(4) : k.startsWith('legfeljebb ') ? 'legfeljebb ' + n + ' ' + k.slice(11) : n + ' ' + k)).join(', ');
}
const q = (s: string) => '"' + s.replace(/\s+/g, ' ').trim() + '"';
/** Idézet a mondat végén: ha az idézet ponttal zárul, nincs külön pont. */
const qe = (s: string) => { const t = s.replace(/\s+/g, ' ').trim(); return q(t) + (/[.!?]$/.test(t) ? '' : '.'); };
/** Az utasítások sorban, egy lépés egy utasítás. */
/** "A deck lapjai": the rule of the action named in the text (Burn 441, Predict 437, Reveal 425, Recycle 417); a plain "look at" has no own rule */
const deckRule = (t: string) => (/\bburn\b/i.test(t) ? '441' : /\bpredict\b/i.test(t) ? '437' : /\breveal/i.test(t) ? '425' : /\brecycle/i.test(t) ? '417' : '');
/** "you may exhaust me to play a Gold gear token" at the start of a trigger: the part before "to" is the cost of the trigger, paid on
    finalization (383.3.b); the step after it is the effect */
const COST_TO = /^(?:you may )?((?:exhaust|recycle|kill|banish|discard|pay|spend) [^.]*?) to (.+)$/i;
/** a sentence that chooses a target (355.7, 355.8): chosen when the item goes on the chain, not on resolution; "Each player chooses"
    (355.10.e) and choices among revealed or trash cards stay resolution steps */
const tgChoose = (t: string) => /^(?:then,? )?(?:you may )?choose\b/i.test(t.trim()) && !/\b(?:from (?:it|among)|revealed|in your trash|each player)\b|[\u2014:]\s*\.?$/i.test(t)
  && !/\b(?:and|then) (?:reveal|draw|deal|look|move|give|stun|kill|ready|exhaust|play|return|banish|recall|buff|heal)\b/i.test(t)
  && (/\bchoose an? (?:opponent|player)\b/i.test(t) || phrasesTxt(t).length > 0);
const RX_CHOOSE = /^(?:then,?\s*)?do this:\s*choose\b[^.]*\bat its destination\b/i;
/** Bonus Damage is a property of a Deal action, no own damage (713, 715.4). "This deals 1 Bonus Damage for each ..." (Consuming Curse,
    Dancing Grenade) raises the card's own Deal; "The next spell you play this turn deals 1 Bonus Damage" (Ravenborn Tome) creates a
    Delayed Passive Ability for the next spell (391.4, 392 EX, 393); a static "Your spells ..." line is not an instruction */
function bonusStep(t: string): HowStep | null {
  if (!/\bBonus Damage\b/.test(t) || /^(?:your|abilities of|spells and abilities)\b/i.test(t.trim())) return null;
  if (/\bthis (?:spell )?deals\b/i.test(t) && !/\bnext\b/i.test(t)) return { t: 'Bonus Damage: ' + qe(t) + ' Ez nem külön damage, hanem a lap "Deal" utasításának sebzését növeli; ha az nem oszt damage-et, ez sem érvényesül.', r: '713, 715.1, 715.4' };
  if (/\bnext spell\b/i.test(t)) return { t: 'Késleltetett passive ability (Bonus Damage): ' + qe(t) + ' A resolve-kor jön létre, és csak a következő kijátszott spelledre érvényes, a lap szerinti időablakban; a forrás gear sorsától független. Nem külön damage: annak a spellnek a "Deal" utasításait növeli, és ha az a spell nem oszt damage-et, nem érvényesül.', r: '391.4, 392, 393, 713, 715.4' };
  return { t: 'Bonus Damage: ' + qe(t) + ' Nem külön damage: a megnevezett spell vagy ability "Deal" utasításainak sebzését növeli; ha azok nem osztanak damage-et, nem érvényesül.', r: '713, 715.4' };
}
function instrSteps(e: string, trig = false): HowStep[] {
  /* "you may pay [1] and exhaust this to draw 1" (Spirit Wheel): the cost is the whole part before "to" of the first sentence (383.3.b) */
  const s1 = /^([^.]*?)(\.\s*|$)([\s\S]*)$/.exec(e.trim()); const cs = trig && s1 && /^you may /i.test(s1[1]) ? COST_TO.exec(s1[1]) : null;
  if (cs) { const rest = instrSteps((cs[2] + '. ' + s1![3]).trim());
    /* "you may pay [C] to play me" (Flame Chompers): the payment is the trigger cost, the card is played with its own cost; only "for [Cost]"
       or "ignoring" changes it (420.3.b, 356.1.a; best reading 2026-12-12) */
    if (/^play me\b/i.test(cs[2].trim()) && !/\bfor \[|\bignoring\b/i.test(cs[2])) rest.forEach((st) => { if (/^Kijátszás hatásból/.test(st.t)) { st.t += ' A lap saját költségét is kifizeted, a trigger költsége ezt nem helyettesíti (levezetés).'; st.r = '420.3, 420.3.b, 356.1.a'; } });
    return [{ t: 'Költség, a trigger finalizálásakor fizeted: ' + qe(cs[1]), r: '383.3.b' }, ...rest]; }
  const S = splitInstr(e);
  /* "Then do this: Choose another enemy unit at its destination. They deal damage ..." (Dragon's Rage): the rest of the text is one
     reflexive trigger, its choice is made when the trigger is finalized, after the move (355.5.b, 388) */
  const rx = S.findIndex((t) => RX_CHOOSE.test(t));
  if (rx >= 0) return [...instrSteps(S.slice(0, rx).join(' ')), { t: 'Reflexív trigger: ' + qe(S.slice(rx).join(' ')) + ' A trigger a chainre kerül; a másik unitot a finalizálásakor, a mozgatás utáni helyzetből választod, nem a kijátszáskor; a célhely a kijátszáskor választott célhely. Ha ott nincs másik enemy unit, a trigger választás nélkül lekerül a chainről.', r: '388, 355.5.b, 355.4, 403.4' }];
  return S.flatMap((t, i): HowStep[] => {
    const ct = trig && i === 0 ? COST_TO.exec(t) : null;
    if (ct) { const rest = ct[2].replace(/^./, (x) => x.toUpperCase()); const k2 = actOf(rest).k; const a2 = ACT[k2] || ACT.other;
      return [{ t: 'Költség, a trigger finalizálásakor fizeted: ' + qe(ct[1]), r: '383.3.b' }, { t: a2[0] + ': ' + qe(ct[2]), r: k2 === 'deck' ? deckRule(ct[2]) : a2[1] }]; }
    if (tgChoose(t)) return [{ t: 'Célpont: ' + q(t), r: '355.8' }];
    const br = t.replace(/^(?:you|they) may\s+/i, '').replace(/\.\s*$/, '').split(OR_ACT);
    if (br.length === 2) { const ks = br.map((b) => ACT[actOf(b.replace(/^./, (x) => x.toUpperCase())).k] || ACT.other);
      if (ks.every((a) => a !== ACT.other)) return [{ t: 'Választás a resolve-kor (' + ks.map((a) => a[0].toLowerCase()).join(' vagy ') + '): ' + qe(t), r: ['355.18', ...ks.map((a) => a[1]).filter(Boolean)].join(', ') }]; }
    const k = actOf(t).k;
    /* "For each buff spent, channel 1 rune" (Albus Ferros): a művelet a channel, a buff csak a számláló */
    const a = (k === 'buff' && /\bchannel\b/i.test(t) && !/\bbuff (?:a|an|me|it|all|each|another|up)\b/i.test(t) ? ACT.channel : ACT[k]) || ACT.other;
    /* "do this: Give a friendly unit ..." (Forgotten Relic, Ivern, Nurturer, LeBlanc, Deceiver): the choice belongs to the reflexive trigger (355.5.b, 388) */
    const rxb = /\bdo this:\s*(.+)$/i.exec(t); const rxt = rxb ? targetsHu(rxb[1]) : null;
    const rxs: HowStep[] = rxt ? [{ t: 'Reflexív trigger ("do this"): a célpontot (' + rxt + ') a trigger finalizálásakor, az előző utasítások utáni helyzetből választod, nem a lap vagy a fő trigger célpontjaival együtt. Ha nincs legális választás, a trigger választás nélkül lekerül a chainről.', r: '388, 355.5.b, 403.4' }] : [];
    const bd = bonusStep(t); if (bd) return [bd];
    return [{ t: a[0] + ': ' + qe(t), r: k === 'deck' ? deckRule(t) : a[1] }, ...rxs];
  });
}
function timing(line0: string, what: string): HowStep {
  const line = stripRem(line0);
  if (/\[Ambush\]/.test(line) && !/\[Reaction\]/.test(line)) return { t: '[Ambush]: [Reaction]-ként csak akkor ' + what + ', ha olyan battlefieldre játszod, ahol van unitod; máskor csak a saját körödben, üres chainnél, showdownon kívül.', r: '822.1.b, 310.1.a' };
  if (/\[Quick-Draw\]/.test(line) && !/\[Reaction\]/.test(line)) return { t: '[Quick-Draw]: a lapnak beépített [Reaction]-je van, ezért bármikor ' + what + ', amikor prioritásod van, az ellenfél körében és válaszként is.', r: '819.1.b, 813' };
  if (/\[Reaction\]/.test(line)) return { t: '[Reaction]: bármikor ' + what + ', amikor prioritásod van, az ellenfél körében és válaszként is.', r: '813' };
  if (/\[Action\]/.test(line)) return { t: '[Action]: a saját körödben és showdownban is ' + what + '.', r: '806' };
  return { t: 'Időzítés: csak a saját körödben, üres chainnél, showdownon kívül ' + what + '.', r: '310.1.a' };
}
/* every keyword line counts for the play timing ("[Hidden]" then "[Reaction]", Consult the Past); "[Reaction][>]" marks an
   ability, not the card (813.1.d, Dragonsoul Sage) */
const playKwLines = (lines: string[]) => lines.filter((x) => (KW_ONLY.test(stripRem(x)) || KW_HEAD.test(x)) && !/^\[(?:Reaction|Action)\]\s*\[>\]/i.test(x)).join(' ');
const costTxt = (s: string) => s.replace(/\[>\]/g, '').replace(/\[(?:Reaction|Action)\],?\s*/g, '').trim();
function body(eff: string, chainT: string, chainR: string, when: 'play' | 'trig' | 'ab', tgText = eff): HowStep[] {
  const out: HowStep[] = [];
  if (/^(?:you|they) may\b/i.test(eff) && when === 'trig') out.push({ t: 'A "may" döntés a chainre tételkor születik; ha nem élsz vele, a trigger lekerül a chainről, és úgy számít, mintha nem triggerelt volna.', r: '383.3.a, 383.3.a.2' });
  const ins = instrSteps(eff, when === 'trig');
  /* target choosing sentences belong to the target step, chosen with the other targets (355.8); a chosen player is a target too (355.7) */
  const tq = ins.filter((s) => s.t.startsWith('Célpont: ')).map((s) => s.t.slice(9));
  const op = tq.filter((s) => /\bchoose an opponent\b/i.test(s)).length; const pl = tq.filter((s) => /\bchoose a player\b/i.test(s)).length;
  const tg = [targetsHu(tgText), op ? op + ' ellenfél' : '', pl ? pl + ' játékos' : ''].filter(Boolean).join(', ');
  const tqs = tq.length ? '; a lap szövegében: ' + tq.join(', ') : '';
  if (tg) out.push({ t: 'A célpontokat (' + tg + ') ' + (when === 'trig' ? 'a chainre tételkor' : when === 'ab' ? 'aktiváláskor' : 'kijátszáskor') + ' választod ki, a resolve-kor ezek számítanak' + tqs + (/[.!?]"$/.test(tqs) ? '' : '.'), r: '355.8' + (/bármennyi/.test(tg) ? ', 355.13' : '') + (op || pl ? ', 355.7' : '') });
  /* the trigger cost is paid to finalize the trigger to the chain (383.3.b.1): after the choices, before the chain step */
  const isCost = (s: HowStep) => s.r === '383.3.b' && s.t.startsWith('Költség, a trigger');
  out.push(...ins.filter(isCost));
  out.push({ t: chainT, r: chainR });
  return out.concat(ins.filter((s) => !s.t.startsWith('Célpont: ') && !isCost(s)));
}
const glossShort = (kw: string) => { const g = (D?.extra?.glossary || []).find((x) => x.kw.toLowerCase() === kw.toLowerCase()); return g ? [g.short.split(/(?<=\.)\s/)[0], g.rule] as const : null; };

/** A lap működése lépésenként, blokkonként (kijátszás, keywordök, triggerek, activated abilityk, folyamatos hatások). */
/** a saját kijátszására vagy belépésére ható sor (a "Mi történik" generátor playLine mintája) */
const SELF_PLAY = /\bas you play (?:me|this)\b|\breduce my cost\b|\bI (?:cost|enter)|\b(?:I|me)\b[^.]*\benter ready\b|\bthis (?!ability)(?:\w+ )?costs?\b|\byou may play (?:me|this)\b|\bplay (?:me|this) from\b/i;
const PLAY_MOD = /\bas you play (?:me|this)\b|\breduce my cost\b|\bcosts? \[?[^.]*\b(?:less|more)\b|\benters? ready\b|\byou may play (?:me|this)\b|\bplay (?:me|this) from\b/i;
export function howItWorks(c: CardLike): HowBlock[] {
  const blocks: HowBlock[] = []; const tok = (c.st || []).includes('Token');
  const lines = (c.txt || '').split('\n').map((l) => l.trim()).filter(Boolean);
  const abs = abilitiesOf(c);
  const kws: HowStep[] = []; const extraCost: HowStep[] = []; const statics: HowStep[] = []; const playMods: HowStep[] = []; const enterReady: string[] = []; const spellEff: string[] = []; const spellOpts: HowStep[] = []; const optRaw: string[] = [];
  let last: HowBlock | null = null;
  lines.forEach((raw) => {
    const l = stripRem(raw); if (!l) return;
    if (/^[-\u2014\u2013*]\s+\S/.test(l) && !last && c.t === 'Spell') { const o = l.replace(/^[-\u2014\u2013*]\s*/, ''); optRaw.push(o); spellOpts.push({ t: 'Választható mód: ' + qe(o), r: '355.3' }); return; }
    if (/^[-\u2014\u2013*]\s+\S/.test(l) && last) { last.steps.push({ t: 'Választható mód: ' + qe(l.replace(/^[-\u2014\u2013*]\s*/, '')), r: '355.3' }); return; }
    if (KW_ONLY.test(l)) {
      /* "[Deflect]" without a value: the value is 1 (809.1.b.3), payable with Power of any domain (809.1.c.1) */
      [...l.matchAll(/\[([A-Za-z' -]+?)(?: (\d+))?\]/g)].forEach((m) => { const g = glossShort(m[1]); const d1 = !m[2] && m[1] === 'Deflect';
        if (g) kws.push({ t: '[' + m[1] + (m[2] ? ' ' + m[2] : '') + ']: ' + (m[2] ? g[0].replace(/\bX\b/g, m[2]) : d1 ? g[0].replace(/\bX Powerrel\b/, '1 bármilyen Powerrel') : g[0]), r: d1 ? g[1] + ', 809.1.b.3, 809.1.c.1' : g[1] }); });
      return;
    }
    if (COST_LINE.test(l)) { const opt = /\byou may\b/i.test(l); extraCost.push({ t: 'További költség, ' + (opt ? 'a kijátszáskor döntesz róla és fizeted' : 'a kijátszáskor fizeted') + ': ' + q(l) + '.', r: '204.2' + (opt ? ', 356.2.b.1' : '') + (/\bspend [^.]*\bbuffs?\b/i.test(l) ? ', 702.2.b' : '') }); return; }
    const m = DK_LINE.exec(l) || TRIG_LINE.exec(l);
    if (m) {
      const eff0 = l.slice(m[0].length).trim();
      /* "When you play me, if you paid the additional cost, draw 1." (Clockwork Keeper): an "if" right after the condition is part of
         the trigger condition, not of the effect (383.2.a.1) */
      const ifc = DK_LINE.test(l) ? null : /^(if [^,.]+),\s*(.+)$/i.exec(eff0); const eff = ifc ? ifc[2] : eff0; const why = (DK_LINE.test(l) ? '[' + (DK_LINE.exec(l) as RegExpExecArray)[1] + ']' : l.slice(0, m[0].length).replace(/,\s*$/, '')).trim();
      const dk = /Deathknell/i.test(why);
      /* "[Empowered][>][>>][Deathknell]" (Baccai Witherclaw): only a death while Empowered triggers it (828) */
      const dkE = dk && /^\[Empowered\]/i.test(l);
      last = { title: 'Triggered ability: ' + q(why), steps: [{ t: dk ? 'Akkor triggerel, amikor ez a lap ' + (dkE ? 'Empowered állapotban ' : '') + 'meghal (a boardról a trashbe kerül).' : 'Akkor triggerel, amikor a feltétel teljesül: ' + q(why) + (ifc ? ', és a hozzá tartozó feltétel is igaz: ' + q(ifc[1]) : '') + '.', r: dk ? (dkE ? '808, 828' : '808') : ifc ? '383.1, 383.2.a.1' : '383.1' },
        ...body(eff, 'A triggered ability a chainre kerül; a játékosok válaszolhatnak rá, és ha senki nem válaszol, resolve-ol.', '383.3, 340.1', 'trig')] };
      blocks.push(last); return;
    }
    const ab = abs.find((a) => !a.empower && !a.equip && l.startsWith(a.cost.trim()) && l.slice(a.cost.trim().length).trim().startsWith(':'));
    if (ab) {
      const steps: HowStep[] = [{ t: 'Költség, az aktiváláskor fizeted: ' + q(costTxt(ab.cost)) + '.', r: '377' }, timing(l, 'aktiválható')];
      /* "[T]: [Reaction], [Legion] - [Add] [1]." (Darius, Hand of Noxus): only active after another card this turn (812.1.b.1, 812.1.c) */
      if (/\[Legion\]/.test(l)) steps.push({ t: '[Legion]: az ability csak akkor használható, ha ebben a körben már kijátszottál egy másik lapot.', r: '812.1.b.1, 812.1.c' });
      if (ab.add) steps.push({ t: 'Erőforrást ad: a chainre kerül, de a finalizálás után azonnal resolve-ol, ezért nem lehet rá reagálni.', r: '430.2, 337.2' });
      else steps.push(...body(ab.eff, 'Az ability a chainre kerül, és ha senki nem válaszol, resolve-ol.', '377, 340.1', 'ab'));
      /* a resource ability is shown whole, so the label says what it adds ("[T]: [Reaction], [Legion] - [Add] [1].") */
      last = { title: 'Activated ability: ' + q(ab.add ? l.trim() : costTxt(ab.cost)), steps }; blocks.push(last); return;
    }
    const ke = /^\[(Equip|Empower)\]\s*[\u2014\u2013-]\s*(.+)$/.exec(l);
    const kc = /^\[(Empower|Equip)\]\s*((?:\[[^\]]+\]\s*)+)\.\s*(.+)$/.exec(l);
    if (kc) { const g = glossShort(kc[1]); kws.push({ t: '[' + kc[1] + '] ' + (g ? g[0] + ' ' : '') + 'Költsége: ' + qe(kc[2].trim()) + '; ' + qe(kc[3]), r: g ? g[1] : '' }); return; }
    if (ke) { const g = glossShort(ke[1]); kws.push({ t: '[' + ke[1] + '] ' + (g ? g[0] + ' ' : '') + 'Költsége: ' + qe(ke[2]), r: g ? g[1] : '' }); return; }
    /* "[Repeat] - [1] / [A] / [1][A]" (Curtain Call): several Repeat costs, each paid separately, each one more execution (820.1.c.2, 820.3) */
    const rp = /^\[Repeat\]\s*[\u2014\u2013-]\s*(.+)$/.exec(l);
    if (rp) { kws.push({ t: '[Repeat]: további költségek: ' + q(rp[1]) + '; mindegyiket külön, a kijátszáskor fizetheted, és minden kifizetett költség a resolve-kor egy további végrehajtás.', r: '820.1.c.2, 820.1.d, 820.3' }); return; }
    if (c.t === 'Spell') { spellEff.push(l.replace(KW_HEAD, '').trim()); return; }
    /* a saját kijátszására vagy belépésére ható sor ("I cost less", "I enter ready", "play me"): a kijátszáskor számít (366.2.a, 369.3), nem a boardon */
    /* a COST_LINE-on kívüli kiegészítő költség ("You may exhaust your legend as an additional cost to play me", Bard, Mercurial) */
    /* "..., you may pay [C] as an additional cost to play me. If you do, I enter ready." (Crescent Guardian): optional (356.2.b.1), and the
       entering ready depends on it (369.3) */
    if (/\bas an additional cost\b/i.test(l) && c.t !== 'Spell') { const opt = /\byou may\b/i.test(l); extraCost.push({ t: 'További költség, ' + (opt ? 'a kijátszáskor döntesz róla és fizeted' : 'a kijátszáskor fizeted') + ': ' + q(l) + '.', r: '204.2' + (opt ? ', 356.2.b.1' : '') }); if (/\bI enter ready\b/i.test(l)) enterReady.push(l); return; }
    if (SELF_PLAY.test(l) && PLAY_MOD.test(l) && ['Unit', 'Gear'].includes(c.t)) { const er = /enters? ready/i.test(l); playMods.push({ t: (er ? 'Belépéskor érvényes: ' : 'Kijátszáskor érvényes: ') + qe(l), r: er || /\bI enter\b/i.test(l) ? '369.3' : '366.2.a' }); if (er) enterReady.push(l); return; }
    /* a TRIG_LINE-nal nem bontott trigger ("For each player, the first time each turn ... dies here", Black Rose Sanctum) nem folyamatos hatás */
    if (/\b(?:when|whenever|the first time|at the (?:start|end) of)\b/i.test(l.replace(/"[^"]*"/g, '')) && !/\bwould\b/i.test(l) && !/^(?:while|as long as)\b/i.test(l)) {
      blocks.push({ title: 'Triggered ability', steps: [{ t: 'Akkor triggerel, amikor a feltétel teljesül: ' + qe(l), r: '383.1' }, { t: 'A triggered ability a chainre kerül; a játékosok válaszolhatnak rá, és ha senki nem válaszol, resolve-ol.', r: '383.3, 340.1' }] }); return; }
    statics.push({ t: (c.t === 'Battlefield' ? 'Amíg a battlefield játékban van, érvényes: ' : c.t === 'Legend' ? 'Amíg a legend a Legend Zone-ban van, érvényes: ' : 'Amíg a lap a boardon van, érvényes: ') + qe(l), r: c.t === 'Legend' || c.t === 'Battlefield' ? '363' : '363, 365.1' });
  });
  /* kijátszás: a spell, a unit és a gear (token nélkül) */
  if (!tok && ['Spell', 'Unit', 'Gear'].includes(c.t)) {
    const champ = c.t === 'Unit' && (c.st || []).includes('Champion') && (D?.cards || []).some((l) => l.t === 'Legend' && (c.tg || []).includes((l as { ch?: string }).ch || (l.tg || [])[0]));
    const cost = (c.e ?? 0) + ' Energy' + (c.p ? ' és ' + c.p + ' Power' : '');
    const steps: HowStep[] = [{ t: 'Kijátszod a kezedből' + (champ ? ' (Chosen Championként a Champion Zone-ból is)' : '') + ', a költsége ' + cost + '.', r: champ ? '349, 108.3.d' : '349' },
      timing(playKwLines(lines), 'játszható ki'), ...extraCost];
    if (c.t === 'Spell') {
      const eff = spellEff.join(' ');
      const rep = /\[Repeat\]/.test(c.txt || '');
      /* modal spell: the mode is chosen first (355.3), then the targets (355.5-355.8); a target named before the modes is common to all
         modes (Demon Shade), a target inside a mode line only counts if that mode is chosen, so the count depends on the mode */
      const mainTg = !!targetsHu(eff); const modeTg = optRaw.some((o) => !!targetsHu(o));
      const modeSteps: HowStep[] = spellOpts.length ? [rep ? { t: 'Kijátszáskor kiválasztod a módot a felsoroltak közül; minden kifizetett [Repeat] költség egy további végrehajtás, ahhoz is kijátszáskor választasz módot.', r: '355.3, 820.2, 820.3' }
        : { t: 'Kijátszáskor kiválasztod a módot a felsoroltak közül; resolve-kor csak az fut le.', r: '355.3' }, ...spellOpts] : [];
      const bs = eff ? body(eff, 'A spell a chainre kerül; a játékosok válaszolhatnak rá, és ha senki nem válaszol, resolve-ol.', '340.1', 'play', spellOpts.length && mainTg ? eff : eff + ' ' + optRaw.join(' '))
        .filter((x) => !(spellOpts.length && (x.t.startsWith(ACT.modal[0]) || /^Választás: "Choose (?:one|two|three)\b/.test(x.t))))
        .map((x) => (!spellOpts.length || !x.t.startsWith('A célpontokat (') ? x : mainTg ? (modeTg ? { t: x.t + ' A választott mód saját célpontját is ekkor választod; annak a mód feltételét kell teljesítenie.', r: x.r } : x)
          : { t: 'A választott mód' + (rep ? 'ok' : '') + ' célpontjait (ha a módnak van célpontja) kijátszáskor választod ki, a resolve-kor ezek számítanak; a célpontnak a mód feltételét kell teljesítenie.', r: x.r })) : [];
      /* "This costs [2] less" (Concentrate), "I cost [2] less to play from ..." (Drag Under): counted when the cost is calculated on
         play (356.4, 366.2.a), so it goes before the targets and the chain, not among the resolution steps */
      const own = (x: HowStep) => x.t.startsWith(ACT.costmod[0] + ': ') && /\b(?:this|I) costs?\b/i.test(x.t);
      const cm = bs.filter(own).map((x) => ({ t: 'Kijátszáskor, a költség kiszámításakor érvényes: ' + x.t.slice(ACT.costmod[0].length + 2), r: '356.4, 366.2.a' }));
      bs.splice(0, bs.length, ...cm, ...bs.filter((x) => !own(x)));
      /* the mode steps go before the target and chain steps */
      const at = bs.findIndex((x) => x.t.startsWith('A célpontokat (') || x.t.startsWith('A választott mód') || x.r === '340.1');
      steps.push(...(at < 0 ? bs.concat(modeSteps) : bs.slice(0, at).concat(modeSteps, bs.slice(at))));
      steps.push(/\bBanish this\b/i.test(c.txt || '') ? { t: 'Resolve után a spell nem a trashbe, hanem a Banishmentbe kerül ("Banish this").', r: '428.1' } : { t: 'Resolve után a spell a trashbe kerül.', r: '108.2.b' });
    } else if (c.t === 'Unit') steps.push({ t: 'A unit a chainre kerül, de a finalizálás után azonnal resolve-ol, ezért a kijátszására nincs reakció-ablak.', r: '337.2' },
      enterReady.length ? { t: (/^I enter ready\.?$/i.test(enterReady[0].trim()) ? 'Resolve-kor a unit ready lép be a base-edbe vagy egy általad kontrollált battlefieldre (a lap szövege: ' + qe(enterReady[0]) + ').' : 'Resolve-kor a unit a base-edbe vagy egy általad kontrollált battlefieldre lép be: alapból exhausted, de ready, ha a lap szövege szerint teljesül: ' + qe(enterReady[0])), r: '143.4, 369.3, 355.2.a' }
        : { t: 'Resolve-kor a unit exhausted lép be a base-edbe vagy egy általad kontrollált battlefieldre' + (/\[Ambush\]/.test(c.txt || '') ? '; [Ambush]-sal olyan battlefieldre is, ahol van unitod' : '') + '.', r: '143.4, 355.2.a' + (/\[Ambush\]/.test(c.txt || '') ? ', 822.1.c' : '') });
    else steps.push({ t: 'A gear a chainre kerül, de a finalizálás után azonnal resolve-ol, ezért a kijátszására nincs reakció-ablak.', r: '337.2' },
      { t: 'Resolve-kor a gear a boardra kerül, és ott marad, amíg el nem távolítják.', r: '147' });
    blocks.unshift({ title: 'Kijátszás', steps });
  } else if (extraCost.length) blocks.unshift({ title: 'Költség', steps: extraCost });
  if (kws.length) blocks.splice(blocks[0] && blocks[0].title === 'Kijátszás' ? 1 : 0, 0, { title: 'Keywordök', steps: kws });
  /* "Choose one and banish it" (Blind Fury, Drakehound Packmaster): a felfedett lapok közüli választás, nem mód (355.3 csak felsorolt módoknál) */
  if (!/choose one[^.\n]*(?:\u2014|:)\s*$|choose one\s*(?:\u2014|:)/im.test(c.txt || '')) blocks.forEach((b) => b.steps.forEach((st) => { if (st.t.startsWith(ACT.modal[0] + ':')) { st.t = 'Választás a megnézett vagy felfedett lapok közül: ' + st.t.slice(ACT.modal[0].length + 2); st.r = '355.18'; } }));
  if (playMods.length) blocks.push({ title: 'Kijátszáskor és belépéskor', steps: playMods });
  if (statics.length) blocks.push({ title: 'Folyamatos hatás', steps: statics });
  /* Equipment Effect Text (Cull, Brutalizer): inactive until attached, then appended to the unit's text (136.2.b, 136.2.c, 435.1.c);
     its abilities are broken down as if they were the unit's own */
  const et = c.t === 'Gear' && typeof c.eff === 'string' ? c.eff.trim() : '';
  if (et && !(c as { _eff?: boolean })._eff) howItWorks({ n: c.n, t: 'Unit', txt: et, st: ['Token'], _eff: true } as CardLike).forEach((b) =>
    blocks.push({ title: 'Effect Text' + (/^https?:/.test((c as { effsrc?: string }).effsrc || '') ? ' (pótolt, nem ellenőrzött)' : '') + ', ' + b.title.charAt(0).toLowerCase() + b.title.slice(1), steps: [{ t: 'Amíg a gear egy unitra van csatolva, ez a képesség a unit saját szövegéhez adódik; csatolás nélkül nem működik.', r: '136.2.b, 136.2.c, 435.1.c' }, ...b.steps.map((x) => ({ t: x.t.replace(/^Amíg a lap a boardon van, érvényes: /, 'A felszerelt unitra érvényes: '), r: x.r.replace(/^363, 365\.1$/, '136.2.c') }))] }));
  return blocks;
}
