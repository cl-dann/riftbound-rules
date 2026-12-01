/* "Interakciók": a lap abilityjeinek viselkedése más hatásokkal, gépi esetekként, a Chain elemző felbontásából
   (instrSources, splitInstr, actOf, phrasesTxt, KW_ONLY). Minden eset egy-két mondat, a következmény kimondva, szabályszámmal;
   csak az az eset jelenik meg, amelyre a lap szövege okot ad (referent, célpont, mód, "you may", damage, "once each turn",
   Hidden, másolás). A kártya-ablak lustán tölti (shared/ui/Interactions.tsx). */
import { actOf } from './actions';
import { instrSources, phrasesTxt, splitInstr } from './parser';
import { KW_ONLY, stripRem } from './text';
import type { CardLike } from './types';

export type ICase = { t: string; r: string; flag?: 2 };
export type IBlock = { title: string; cases: ICase[] };

const q = (s: string) => '"' + s.replace(/\s+/g, ' ').trim().replace(/[.]$/, '') + '"';
/** A forrásra hivatkozó szó az utasításban (359.3.f.1): "here", "there", "my", "me", "I". */
const REF = /\b(here|my|I|I'm)\b|(?<!\b(?:besides|other than|except|than) )\bme\b/;
/** Zónát váltó utasítás és a későbbi visszahivatkozás (359.3.e.13). */
const MOVES = /\b(kill|banish|discard|recycle|return)\b/i;
const LOOKBACK = /\b(the killed unit|the banished|its Might|its cost|their Mights?|that card|the discarded|if you do)\b/i;

function cases(c: CardLike, kind: string, eff: string, opts: string[]): ICase[] {
  const out: ICase[] = [];
  const perm = ['Unit', 'Gear'].includes(c.t);
  const ins = splitInstr(eff).concat(opts);
  /* mikor dől el a választás */
  if (opts.length || /\bchoose one\b/i.test(eff)) out.push({ t: 'A módot a ' + (kind === 'spell' ? 'kijátszáskor' : 'chainre tételkor') + ' választod; resolve-kor csak a választott mód fut le, utólag nem cserélhető.', r: '355.3' });
  if (kind === 'trig' && /^(?:you|they) may\b/i.test(eff)) out.push({ t: 'A kezdő "you may" döntés a chainre tételkor születik; ha nemet mondasz, a trigger nem csinál semmit.', r: '383.3.a' });
  else if (/\byou may\b/i.test(eff)) out.push({ t: 'A szövegen belüli "you may" a resolve-kor dől el, amikor már látod a helyzetet.', r: '383.3.a.3' });
  /* célpontok */
  const tg = phrasesTxt((eff + ' ' + opts.join(' ')).replace(/\buntil\b[^.]*/gi, '')); // az "until ..." időtartam-feltétel nem célpont
  if (tg.length) {
    out.push({ t: 'A célpontot ' + (kind === 'spell' ? 'a kijátszáskor' : kind === 'act' ? 'az aktiváláskor' : 'a chainre tételkor') + ' választod. Ha a resolve előtt illegális lesz (bounce, kill, banish, base-be mozgás), a rá vonatkozó utasítás Ignored, a többi lefut.', r: '355.8, 359.3.e.5, 359.3.e.6' });
    if (tg.some((p) => p.rel !== 'friendly' && ['unit', 'gear'].includes(p.type))) out.push({ t: 'Mivel ellenséges unitot vagy geart is választhat, az ellenfél Deflectje plusz Powerbe kerül, és az ellenfél "chooses a friendly unit" counterrel (például Not So Fast) counterelheti.', r: '809, 426' });
  } else if (ins.some((x) => /\ball\b|\beach\b/i.test(x))) out.push({ t: 'Az "all" vagy "each" hatás nem célpontos: Deflect és a célzásra figyelő counter nem véd ellene, a resolve-kor ott lévőkre hat.', r: '355.10.d, 355.5.a' });
  /* a forrás elhagyja a boardot (csak permanentnél: a legend és a battlefield nem hagyja el) */
  if (perm && kind !== 'spell') {
    const refd = ins.filter((x) => REF.test(stripRem(x)));
    if (refd.length) {
      const free = ins.filter((x) => !REF.test(stripRem(x)) && !/\bchoose one\b/i.test(x));
      out.push({ t: 'Ha a forrást a resolve előtt bounce-olják, megölik vagy banisholják, a ' + refd.map(q).join(', ') + ' utasítás Ignored: a hivatkozás a végrehajtáskor null.' + (free.length ? ' A hivatkozás nélküli ' + free.map(q).join(', ') + ' ettől még lefut.' : ''), r: '359.3.f.2, 359.3.e.12' });
    } else out.push({ t: 'Ha a forrás a resolve előtt elhagyja a boardot, a trigger vagy ability ettől még lefut, mert nem hivatkozik a forrásra.', r: '359.3.f.2' });
  }
  /* visszatekintés */
  if (ins.some((x) => MOVES.test(x)) && ins.some((x) => LOOKBACK.test(x))) out.push({ t: 'Amit ez a hatás maga mozdít el (kill, banish, discard), annak korábbi jellemzőire a későbbi utasítás visszanéz; ha más mozdította el, az információ null.', r: '359.3.e.13, 359.3.e.12' });
  /* damage */
  const ks = ins.map((x) => actOf(x).k);
  if (ks.some((k) => ['dmg', 'dmgM', 'dmgKw', 'fight'].includes(k))) {
    out.push({ t: kind === 'spell' || kind === 'act' || kind === 'trig' ? 'A damage-et a "prevent" hatások (például Unyielding Spirit a spell és ability damage ellen) megelőzik.' : 'A damage megelőzhető.', r: '438' });
    if (ks.some((k) => ['dmgM', 'fight'].includes(k))) out.push({ t: 'A Might alapú damage a végrehajtáskori Mightból számol: ha előtte csökkentik vagy növelik a Mightot, ennyivel kevesebb vagy több.', r: '359.3.f.2' });
  }
  /* counter */
  if (kind === 'spell') out.push({ t: 'Counter esetén a költség nem jár vissza, és a "When you play a spell" triggerek nem triggerelnek.', r: '426.1.c, 426.1.b' });
  return out;
}

/** A lap abilityjei és mindegyikhez a rá érvényes esetek. */
export function interactions(c: CardLike): IBlock[] {
  const src = instrSources(c); const out: IBlock[] = [];
  /* a spell sorai egy blokk (egy spell, egy resolve) */
  const sp = src.filter((s) => s.k === 'spell');
  if (sp.length) { const cs = cases(c, 'spell', sp.map((s) => s.e).join(' '), src.filter((s) => s.k === 'opt').map((s) => s.e)); if (cs.length) out.push({ title: 'Spell', cases: cs }); }
  src.forEach((s, i) => {
    if (s.k === 'opt' || s.k === 'cost' || s.k === 'spell') return;
    const opts: string[] = []; for (let j = i + 1; j < src.length && src[j].k === 'opt'; j++) opts.push(src[j].e);
    const title = s.k === 'trig' ? 'Trigger: ' + q(s.why || '') : s.k === 'act' ? 'Activated ability: ' + q((s.cost || '').replace(/\[>\]/g, '').trim()) : 'Spell';
    const cs = cases(c, s.k, s.e, opts);
    if (s.k === 'act' && /\[Add\]/.test(s.e)) cs.unshift({ t: 'Erőforrást ad: a chainre kerül, de a finalizálás után azonnal resolve-ol, ezért nem lehet rá reagálni és nem counterelhető.', r: '430.2, 337.2' });
    if (cs.length) out.push({ title, cases: cs });
  });
  const txt = c.txt || ''; const gen: ICase[] = [];
  /* replacement ("would ... instead"): nem kerül a chainre (367, 369.1) */
  (c.t === 'Spell' ? [] : txt.split('\n').map(stripRem)).filter((l) => /\bwould\b/i.test(l) && /\binstead\b/i.test(l)).forEach((l) => gen.push({ t: 'Replacement: ' + q(l) + '. Az eseményt helyettesíti, nem kerül a chainre, ezért nem lehet rá reagálni és nem counterelhető.', r: '367, 369.1' }));
  if (/\bonce each turn\b/i.test(txt)) gen.push({ t: 'Körönként egyszer: a második esemény ugyanabban a körben már nem triggerel, a következő körben újra.', r: '386.1' });
  if (txt.split('\n').some((l) => KW_ONLY.test(stripRem(l).trim()) && /\[Hidden\]/.test(l))) gen.push({ t: 'Facedownból kijátszva a választásai ahhoz a battlefieldhez kötöttek, ahol el volt rejtve; ha ott nincs érvényes célpont, nem játszható ki.', r: '811.1.d' });
  if (/\bcopy\b/i.test(txt)) gen.push({ t: 'A másolat a nyomtatott (vagy maga is másolt) jellemzőket kapja; a Might módosítás, a buff, a damage és a kapott keyword nem másolódik.', r: '446.1, 479.1.c' });
  if (/copy that unit's text/i.test(txt)) gen.push({ t: 'A felszerelt unit triggerei kétszer szerepelnek: a saját szövegéből és az Equipment Effect Textjéből, ezért kétszer triggerelnek.', r: '719.1, 136.2.c' });
  if (/\[Accelerate\]/.test(txt) && c.t === 'Unit') gen.push({ t: 'Alapból exhausted lép be; Accelerate költséggel ready, így még abban a körben mozoghat vagy támadhat.', r: '143.4, 805' });
  if (/\bexcess damage\b/i.test(txt)) gen.push({ t: 'Nyitott kérdés: mennyi az "excess damage". 1. értelmezés: csak a lethal fölött kiosztott combat damage. Eredmény: ritkábban teljesül. 2. értelmezés: minden többlet a halálon túl. Eredmény: gyakrabban teljesül. Versenyen a head judge dönt, a Tournament Rules szerint az ő döntése végleges.', r: '467.2.c.4, 467.2.c.5', flag: 2 });
  if (gen.length) out.push({ title: 'Általános', cases: gen });
  return out;
}
