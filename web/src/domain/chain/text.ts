/* Lapszöveg segédek: emlékeztető szöveg törlése, sima szöveg, keyword és költségsor minták. (a chainCore.ts 1-405. sorából, S19) */
/* a reminder removed in the middle of a sentence ("a unit you control (here).") leaves no space before the punctuation */
export const stripRem=(s:string)=>(s||'').replace(/\([^()]*\)/g,' ').replace(/\s+/g,' ').replace(/ ([.,;:])/g,'$1').trim();
/** "X or Y" between two actions in one instruction ("you may draw 1 or buff me", Buhru Captain): the branch is chosen on resolution
    (355.18); shared by the how-to steps and the chain engine */
export const OR_ACT=/\s+or\s+(?=(?:draw|buff|ready|channel|give|deal|kill|play|score|gain|discard|recycle|exhaust|stun|recall|return|predict|heal)\b)/i;
export const plainOf=(h:string)=>String(h).replace(/<[^>]+>/g,'').replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
/** Csak keywordöt (és költségjelet) tartalmazó sor, például "[Hidden]", "[Repeat] [2]", "[Equip] [C]". */
export const KW_ONLY=/^(?:\[[A-Za-z' -]+(?: \d+)?\]\s*(?:\[[^\]]*\]\s*)*)+$/;
export const KW_HEAD=/^(?:\[(?:Reaction|Action|Hidden|Quick-Draw|Accelerate|Ganking|Deflect(?: \d+)?|Tank|Backline|Shield(?: \d+)?|Assault(?: \d+)?|Vision|Temporary|Repeat)\](?:\s*\[[^\]]*\])*\s*)+/i;
/** Költségsor (nem utasítás): kötelező vagy választható additional cost. */
export const COST_LINE=/^(?:as an additional cost to play (?:this|me)\b|you may (?:pay [^.]*?|kill a friendly unit) as an additional cost|as you play (?:this|me), you may pay [^.]*? as an additional cost|as you play this, you may spend [^.]*? as an additional cost|you may spend [^.]*? as an additional cost to play this\b)/i;
export const TRIG_LINE=/^(?:\[[^\]]+\]\s*)*(?:(?:when|whenever)\b[^,]*,|at (?:the )?(?:start|end|beginning)\b[^,]*,|the (?:first|next|second) time\b[^,]*,)\s*/i;
export const DK_LINE=/^(?:\[[^\]]+\]\s*)*\[(Deathknell|Hunt(?: \d+)?)\]\s*(?:\[>\])?\s*(?:[\u2014-]\s*)?/i;
/** Token létrehozása (440, 187): "Play a Gold gear token exhausted", "play two 3 [S] Mech unit tokens here". Csoportok: 1 darabszám,
    2 ready, 3 Might, 4 a token neve, 5 unit vagy gear, 6 exhausted, 7 kapott keywordök, 8 a mondat maradéka. A chain elemző (tokens.ts)
    és a lapok közötti kapcsolatok (domain/synergy) közösen használják. */
export const TOKEN_RE=/\b(?:[Pp]lay|[Cc]reate)s? (a|an|one|two|three|four|five|six|\d+|that many)\s+(ready\s+)?(?:(\d+) \[S\]\s+)?([A-Z][\w'-]*(?: [A-Z][\w'-]*)*)(?:\s+(unit|gear))?\s+tokens?(\s+exhausted)?(?:\s+with\s+((?:\[[^\]]+\](?:,?\s*(?:and\s+)?)?)+))?([^.]*)/;
