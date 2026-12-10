/* "Működés lépésenként" (domain/chain/howto.ts): minden lapra lefut, minden lépés egy mondat, a szabályszámok léteznek, és a
   kulcslapok lépései a lap szövegét sorrendben követik (kijátszás, célpont, chain, utasítások, trash). */
import { describe, expect, it } from 'vitest';
import { CARDS, RULES, findCard } from '../src/domain/data/store';
import { howItWorks } from '../src/domain/chain/howto';

const ids = new Set(RULES.map((r) => r[0]));
const steps = (n: string) => howItWorks(findCard(n)!).map((b) => b.title + ': ' + b.steps.map((s) => s.t).join(' | '));
const DASH = new RegExp('[' + String.fromCharCode(0x2013, 0x2014) + ']');

describe('Működés lépésenként', () => {
  it('mind az 1101 lapra: van lépés (ha van szöveg), létező szabályszám, a magyar rész kötőjel nélkül', () => {
    let n = 0;
    CARDS.forEach((c) => {
      const B = howItWorks(c);
      if ((c.txt || '').replace(/\([^()]*\)/g, '').trim() || (['Unit', 'Spell', 'Gear'].includes(c.t) && !c.st.includes('Token'))) expect(B.length, c.n).toBeGreaterThan(0);
      B.forEach((b) => b.steps.forEach((s) => {
        n++;
        s.r.split(/,\s*/).filter(Boolean).forEach((r) => expect(ids.has(r), c.n + ': ' + r).toBe(true));
        expect(DASH.test(s.t.replace(/"[^"]*"/g, '')), c.n + ': ' + s.t).toBe(false);
      }));
    });
    expect(n).toBeGreaterThan(4000);
  });
  it('spell: kijátszás, célpont, chain, utasítások sorban, trash', () => {
    expect(steps('Falling Star')).toEqual(['Kijátszás: Kijátszod a kezedből, a költsége 2 Energy és 2 Power. | Időzítés: csak a saját körödben, üres chainnél, showdownon kívül játszható ki. | A célpontokat (2 unit) kijátszáskor választod ki, a resolve-kor ezek számítanak. | A spell a chainre kerül; a játékosok válaszolhatnak rá, és ha senki nem válaszol, resolve-ol. | Damage: "Deal 3 to a unit." | Damage: "Deal 3 to a unit." | Resolve után a spell a trashbe kerül.']);
  });
  it('trigger "you may": a döntés a chainre tételkor (383.3.a)', () => {
    const b = howItWorks(findCard("Rek'Sai, Void Burrower")!)[0];
    expect(b.title).toBe('Triggered ability: "When you conquer"');
    expect(b.steps[1]).toEqual({ t: 'A "may" döntés a chainre tételkor születik; ha nem élsz vele, a trigger lekerül a chainről, és úgy számít, mintha nem triggerelt volna.', r: '383.3.a, 383.3.a.2' });
    expect(b.steps.slice(2).map((s) => s.t.split(':')[0])).toEqual(['Költség, a trigger finalizálásakor fizeted', 'A triggered ability a chainre kerül; a játékosok válaszolhatnak rá, és ha senki nem válaszol, resolve-ol.', 'A deck lapjai', 'Banish', 'Kijátszás hatásból', 'A deck lapjai']);
    expect(b.steps[2].r).toBe('383.3.b'); // "you may exhaust me to <effect>": the exhaust is the cost, paid before the chain step (383.3.b.1)
  });
  it('keyword a szójegyzékből, Add ability chain nélkül, Choose one módok', () => {
    expect(steps('Kennen, Keeper of Balance')[1]).toMatch(/^Keywordök: \[Hidden\]: /);
    expect(howItWorks(findCard("Kai'Sa, Daughter of the Void")!)[0].steps[2]).toEqual({ t: 'Erőforrást ad: a chainre kerül, de a finalizálás után azonnal resolve-ol, ezért nem lehet rá reagálni.', r: '430.2, 337.2' });
    expect(steps('Rocket Barrage').join(' ')).toContain('Választható mód: "Deal 4 to a unit in a base." | Választható mód: "Kill a gear."');
  });
  it('kézzel írt lépéssor (ws): a meta lapoknál megvan, a szabályszámok léteznek, egy lépés egy mondat, kötőjel nélkül', () => {
    const ws = CARDS.filter((c) => c.ws && c.ws.length);
    expect(ws.length).toBeGreaterThanOrEqual(146);
    ["Rek'Sai, Void Burrower", "Kai'Sa, Daughter of the Void", 'Azir, Emperor of the Sands', 'Void Rush', 'Kennen, Keeper of Balance'].forEach((n) => expect(findCard(n)!.ws!.length, n).toBeGreaterThan(2));
    ws.forEach((c) => c.ws!.forEach(([t, r]) => {
      r.split(/,\s*/).filter(Boolean).forEach((x) => expect(ids.has(x), c.n + ': ' + x).toBe(true));
      expect((t.match(/[.!?](\s|$)/g) || []).length, c.n + ': ' + t).toBe(1);
      expect(DASH.test(t), c.n).toBe(false);
    }));
  });
});
