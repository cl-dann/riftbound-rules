/* "When I attack or defend, you may pay [C] to give me +2 [S]" (Draven, Vanquisher): the part before "to" at the beginning of a
   triggered ability's effect is its cost, paid when it is finalized to the chain (383.3.b, 383.3.b.1); a trigger the controller does not
   pay for is removed from the chain (383.3.a.2), so a trigger on the chain has always been paid for, and the cost is not given back */
/* "At the end of your turn, kill this and deal 5 to all units you control" (Glowstone): an instruction followed by another one, no cost */
export const TRIG_COST = /^(?:you may )?((?:pay|exhaust|kill|discard|recycle|spend|banish) (?:(?!\band (?:deal|draw|give|play|move|kill|stun|buff|return|recall|channel|ready|exhaust|banish)\b)[^.])*?) to (?=[a-z])/i;
/** the sentence on the paid trigger cost, for a trigger whose effect does not happen */
export const trigCostNote = (cost: string) => 'a trigger költségét ("' + cost + '") a chainre tételkor már kifizetted, ez nem jár vissza';
export const TRIG_COST_REFS = ['383.3.b.1', '383.3.a.2'];
