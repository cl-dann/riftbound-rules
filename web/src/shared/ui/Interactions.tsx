import { useEffect, useState } from 'react';
import type { Card } from '../../domain/data/schema';
import type { IBlock } from '../../domain/chain/interact';
import type { ChainState } from '../../domain/chain/state';
import type { GenSpec } from '../../domain/chain/genScenarios';
import { refHash } from '../../domain/rules/refs';
import { b64e } from '../../domain/text/b64';

const refLinks = (r: string) => r.split(/,\s*/).filter(Boolean).map((x) => <a key={x} href={refHash(x)} data-ref={x}>{x}</a>);
type Sc = { id: string; q: string; a: string; refs: string; flag: number; cs: (() => ChainState) | null; why?: string };
/** A generált forgatókönyvek (src/domain/chain/scenarios/sc_*.json) egy eleme. */
type GenSc = { id: string; c: string; q: string; a: string; r: string; f: number; cs?: GenSpec; why?: string };
/** "Mi történik, ha..." táblázat (src/domain/chain/mitortenik/mt_*.json, generátor: unit/gen/mtgen.gen.ts). */
type MtCell = { r: string; w: string; f: string; l?: string; s?: GenSpec } | null;
type MtBlock = { ab: string; k?: string; rows: { e: string; c: MtCell[] }[] };
type Data = { blocks: IBlock[]; mt: MtBlock[] | null; notes: [string, string, number?][]; sc: Sc[] };
/** A lap táblázata: előbb az 1. köteg (legendek, meta lapok), különben a típus szerinti köteg; csak egy-két chunk töltődik. */
async function mtLoad(card: Card): Promise<MtBlock[] | null> {
  const m1 = (await import('../../domain/chain/mitortenik/mt_1.json')).default as Record<string, MtBlock[]>;
  if (card.n in m1) return m1[card.n];
  const m = (card.t === 'Unit' ? await import('../../domain/chain/mitortenik/mt_2.json') : card.t === 'Gear' ? await import('../../domain/chain/mitortenik/mt_3.json')
    : await import('../../domain/chain/mitortenik/mt_4.json')).default as Record<string, MtBlock[]>;
  return m[card.n] ?? null;
}
const COLS = ['Mielőtt a chainre kerül', 'A chainen, resolve előtt', 'Resolve után'];
/** folyamatos hatás: az effekt a hatás közben (a próba chainjén) és a hatás megszűnése után (a próba resolve-ja után) */
const COLS_STAT = ['A hatás közben', 'A hatás megszűnése'];

/** "Interakciók": a lap abilityjeinek viselkedése más hatásokkal (gépi esetek a Chain elemzőből), a kézi megjegyzések és a
    forgatókönyvek, amelyekben a lap szerepel, "Kipróbálom a Chainben" gombbal (#c= link). Lustán töltődik. */
export function Interactions({ card, onLeave }: { card: Card; onLeave: () => void }) {
  const [d, setD] = useState<Data | null>(null);
  const [gc, setGc] = useState<((g: GenSpec) => ChainState) | null>(null);
  useEffect(() => {
    let on = true; setD(null);
    Promise.all([import('../../domain/chain/interact'), import('../../domain/chain/scenarios'), import('../../domain/chain/hardExamples'),
      import('../../domain/chain/genScenarios'), import('../../domain/chain/scenarios/sc_1.json'), import('../../domain/chain/scenarios/sc_2.json'), import('../../domain/chain/scenarios/sc_3.json'),
      mtLoad(card), import('../../domain/chain/scenarios/part.json')]).then(([I, S, H, G, g1, g2, g3, mt, P]) => {
      if (!on) return;
      const gen = ([...g1.default, ...g2.default, ...g3.default] as GenSc[]).filter((x) => x.c === card.n)
        .map((x): Sc => ({ id: x.id, q: x.q, a: x.a, refs: x.r, flag: x.f, cs: x.cs ? () => G.genCs(x.cs!) : null, why: x.why }));
      const sc: Sc[] = [...S.SCENARIOS.filter((x) => x.cards.includes(card.n)), ...H.HARD_EXAMPLES.filter((x) => ((P.default as Record<string, string[]>)[x.id] || []).includes(card.n)), ...gen];
      setD({ blocks: mt ? [] : I.interactions(card), mt, notes: S.NOTES[card.n] || [], sc });
      if (mt) setGc(() => G.genCs);
    });
    return () => { on = false; };
  }, [card]);
  if (!d || (!d.blocks.length && !d.mt && !d.notes.length && !d.sc.length)) return null;
  return (
    <details className="tp how inter">
      <summary><span className="tt">Interakciók</span><span className="why">mi történik, ha a lapra vagy a hatására más hatás reagál; forgatókönyvek kipróbálható chainnel</span></summary>
      {!!d.notes.length && <div className="how-b"><h4>Kézzel ellenőrzött esetek</h4><ul>{d.notes.map(([t, r, f], i) => <li key={i} className={f === 2 ? 'f2' : undefined}>{t}<span className="how-r"> {refLinks(r)}</span></li>)}</ul></div>}
      {d.mt && <div className="how-b mt">
        {d.mt.map((b, i) => (
          <div key={i}><h4>{b.ab}</h4><div className="mt-wrap"><table className="mt-t"><thead><tr><th scope="col">Mi történik, ha...</th>{(b.k === 'stat' ? COLS_STAT : COLS).map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
            <tbody>{b.rows.map((r, k) => <tr key={k}><th scope="row">{r.e}</th>{r.c.map((c, j) => <td key={j}>{c ? <details><summary><b>{c.r}</b> <span className="mt-w">{c.w}</span></summary>
              <p className="how-r">{refLinks(c.f)}</p>{c.l && <p className="mt-l">{c.l}</p>}
              {c.s && gc && <a className="btn sec sm" href={'#c=' + b64e(JSON.stringify(gc(c.s)))} onClick={onLeave}>Kipróbálom a Chainben</a>}</details> : <span className="mt-na">nincs ilyen időpont</span>}</td>)}</tr>)}</tbody></table></div></div>))}
        <p className="mt-sum">A többi effekt erre a lapra nem hat másként.</p></div>}
      {d.blocks.map((b, i) => (
        <div key={i} className="how-b"><h4>{b.title}</h4><ul>{b.cases.map((c, k) => <li key={k} className={c.flag === 2 ? 'f2' : undefined}>{c.t}<span className="how-r"> {refLinks(c.r)}</span></li>)}</ul></div>
      ))}
      {!!d.sc.length && <div className="how-b"><h4>Forgatókönyvek</h4><ul className="inter-sc">{d.sc.map((x) => (
        <li key={x.id} className={x.flag === 2 ? 'f2' : undefined}><p><b>{x.q}</b></p><p className="sc-a">{x.a}</p><p className="how-r">{refLinks(x.refs)}</p>
          {x.cs ? <a className="btn sec sm" href={'#c=' + b64e(JSON.stringify(x.cs()))} onClick={onLeave}>Kipróbálom a Chainben</a>
            : <p className="how-r">Szöveges forgatókönyv: {x.why || 'az elemző ezt a helyzetet nem futtatja'}.</p>}</li>))}</ul></div>}
    </details>
  );
}
