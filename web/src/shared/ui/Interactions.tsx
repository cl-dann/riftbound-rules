import { useEffect, useState } from 'react';
import type { Card } from '../../domain/data/schema';
import type { IBlock } from '../../domain/chain/interact';
import type { ChainState } from '../../domain/chain/state';
import { refHash } from '../../domain/rules/refs';
import { b64e } from '../../domain/text/b64';

const refLinks = (r: string) => r.split(/,\s*/).filter(Boolean).map((x) => <a key={x} href={refHash(x)} data-ref={x}>{x}</a>);
type Sc = { id: string; q: string; a: string; refs: string; flag: number; cs: () => ChainState };
type Data = { blocks: IBlock[]; notes: [string, string, number?][]; sc: Sc[] };
const namesOf = (cs: ChainState) => [cs.lg.A, cs.lg.B, ...cs.bd.map((b) => b.n), ...cs.steps.map((s) => s.n)].filter(Boolean) as string[];

/** "Interakciók": a lap abilityjeinek viselkedése más hatásokkal (gépi esetek a Chain elemzőből), a kézi megjegyzések és a
    forgatókönyvek, amelyekben a lap szerepel, "Kipróbálom a Chainben" gombbal (#c= link). Lustán töltődik. */
export function Interactions({ card, onLeave }: { card: Card; onLeave: () => void }) {
  const [d, setD] = useState<Data | null>(null);
  useEffect(() => {
    let on = true; setD(null);
    Promise.all([import('../../domain/chain/interact'), import('../../domain/chain/scenarios'), import('../../domain/chain/hardExamples')]).then(([I, S, H]) => {
      if (!on) return;
      const sc: Sc[] = [...S.SCENARIOS.filter((x) => x.cards.includes(card.n)), ...H.HARD_EXAMPLES.filter((x) => namesOf(x.cs()).includes(card.n))];
      setD({ blocks: I.interactions(card), notes: S.NOTES[card.n] || [], sc });
    });
    return () => { on = false; };
  }, [card]);
  if (!d || (!d.blocks.length && !d.notes.length && !d.sc.length)) return null;
  return (
    <details className="tp how inter">
      <summary><span className="tt">Interakciók</span><span className="why">mi történik, ha a lapra vagy a hatására más hatás reagál; forgatókönyvek kipróbálható chainnel</span></summary>
      {!!d.notes.length && <div className="how-b"><h4>Kézzel ellenőrzött esetek</h4><ul>{d.notes.map(([t, r, f], i) => <li key={i} className={f === 2 ? 'f2' : undefined}>{t}<span className="how-r"> {refLinks(r)}</span></li>)}</ul></div>}
      {d.blocks.map((b, i) => (
        <div key={i} className="how-b"><h4>{b.title}</h4><ul>{b.cases.map((c, k) => <li key={k} className={c.flag === 2 ? 'f2' : undefined}>{c.t}<span className="how-r"> {refLinks(c.r)}</span></li>)}</ul></div>
      ))}
      {!!d.sc.length && <div className="how-b"><h4>Forgatókönyvek</h4><ul className="inter-sc">{d.sc.map((x) => (
        <li key={x.id}><p><b>{x.q}</b></p><p>{x.a}</p><p className="how-r">{refLinks(x.refs)}</p>
          <a className="btn sec sm" href={'#c=' + b64e(JSON.stringify(x.cs()))} onClick={onLeave}>Kipróbálom a Chainben</a></li>))}</ul></div>}
    </details>
  );
}
