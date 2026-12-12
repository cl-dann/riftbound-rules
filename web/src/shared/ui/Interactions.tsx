import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { Card } from '../../domain/data/schema';
import type { IBlock } from '../../domain/chain/interact';
import type { ChainState } from '../../domain/chain/state';
import type { GenSpec } from '../../domain/chain/genScenarios';
import { refHash } from '../../domain/rules/refs';
import { b64e } from '../../domain/text/b64';
import type { MtBlock, MtKind } from '../../domain/chain/mtTable';
import { MT_BOARD, MT_REPLAY_NOTE } from '../../domain/chain/mtTable';

const refLinks = (r: string) => r.split(/,\s*/).filter(Boolean).map((x) => <a key={x} href={refHash(x)} data-ref={x}>{x}</a>);
type Sc = { id: string; q: string; a: string; refs: string; flag: number; cs: (() => ChainState) | null; why?: string };
/** A generált forgatókönyvek (src/domain/chain/scenarios/sc_*.json) egy eleme. */
type GenSc = { id: string; c: string; q: string; a: string; r: string; f: number; cs?: GenSpec; why?: string };
type Data = { blocks: IBlock[]; mt: MtBlock[] | null; notes: [string, string, number?][]; sc: Sc[] };
/** a Példa csak annál a lapnál jelenik meg, amelyet a kérdés, a válasz vagy a megjegyzés név szerint említ (a teljes névvel vagy a vessző előtti
    résszel); a csak a pályán álló, a szövegben nem szereplő lap a kártya-ablakban érthetetlen lenne */
const mentions = (t: string, n: string) => t.includes(n) || t.includes(n.split(',')[0]);
const COLS = ['Mielőtt a chainre kerül', 'A chainen, resolve előtt', 'Resolve után'];
/** folyamatos hatás: az effekt a hatás közben (a próba chainjén) és a hatás megszűnése után (a próba resolve-ja után) */
const COLS_STAT = ['Hatás a folyamatos hatásra vagy a kulcsszóra'];
/** azonnal resolve-oló (erőforrást adó) ability: nincs "A chainen" oszlop (430.2, 337.2) */
const COLS_NC = ['Mielőtt aktiválod', 'Resolve után'];
/** triggered vagy activated kulcsszó: a sor a kulcsszó meglétét vizsgálja, a triggere vagy aktiválása a fejléc szerint a chainre kerül */
const COLS_KWT = ['Hatás a kulcsszó meglétére (a chainre kerülést lásd fent)'];
/** a "Chainre kerül" sor: a szöveg a szabályszámokkal, a számok linkként */
/** a "Chainre kerül" sor: a szöveg a zárójeles szabályszámok nélkül, a számok a sor végén linkként (mint a jegyzeteknél) */
const chLine = (t: string): ReactNode[] => { const refs = (t.match(/\(([\d., a-z]+)\)/g) || []).map((x) => x.slice(1, -1)).join(', ');
  return [t.replace(/\s*\([\d., a-z]+\)/g, ''), <span key="r" className="how-r"> {refLinks(refs)}</span>]; };
/** a cella fajtájának jele: a szín mellett jel és szöveg is hordozza a jelentést */
const MT_KIND: Record<MtKind, string> = { h: 'hat', n: 'nem hat', x: 'nem fordulhat elő', u: 'nem számolt' };
const KMARK: Record<MtKind, string> = { h: '!', n: '=', x: '×', u: '?' };
const KDESC: Record<MtKind, string> = { h: 'a lap hatása másként fut, vagy a lap nem használható', n: 'a lap ugyanúgy lefut', x: 'a kártyakészletben vagy a szabályok szerint nincs ilyen helyzet', u: 'az elemző ezt nem számolja, az ok a cellában' };
const Kb = ({ k }: { k: MtKind }) => <span className={'mt-k mt-k-' + k}><span aria-hidden="true">{KMARK[k]}</span> {MT_KIND[k]}</span>;

/** "Interakciók": a lap abilityjeinek viselkedése más hatásokkal (gépi esetek a Chain elemzőből), a kézi megjegyzések és a
    forgatókönyvek, amelyekben a lap szerepel, "Kipróbálom a Chainben" gombbal (#c= link). Lustán töltődik. */
export function Interactions({ card, onLeave }: { card: Card; onLeave: () => void }) {
  const [d, setD] = useState<Data | null>(null);
  const [gc, setGc] = useState<((g: GenSpec) => ChainState) | null>(null);
  const [onlyH, setOnlyH] = useState(false);
  useEffect(() => {
    let on = true; setD(null);
    Promise.all([import('../../domain/chain/interact'), import('../../domain/chain/scenarios'), import('../../domain/chain/hardExamples'),
      import('../../domain/chain/genScenarios'), import('../../domain/chain/scenarios/sc_1.json'), import('../../domain/chain/scenarios/sc_2.json'), import('../../domain/chain/scenarios/sc_3.json'),
      import('./mtLoad').then((m) => m.mtLoad(card.n)), import('../../domain/chain/scenarios/part.json')]).then(([I, S, H, G, g1, g2, g3, mt, P]) => {
      if (!on) return;
      const gen = ([...g1.default, ...g2.default, ...g3.default] as GenSc[]).filter((x) => x.c === card.n)
        .map((x): Sc => ({ id: x.id, q: x.q, a: x.a, refs: x.r, flag: x.f, cs: x.cs ? () => G.genCs(x.cs!) : null, why: x.why }));
      const sc: Sc[] = [...S.SCENARIOS.filter((x) => x.cards.includes(card.n)), ...H.HARD_EXAMPLES.filter((x) => ((P.default as Record<string, string[]>)[x.id] || []).includes(card.n) && mentions(x.q + ' ' + x.a, card.n)), ...gen];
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
        <div className="mt-head"><p className="mt-legend">{(['h', 'n', 'x', 'u'] as MtKind[]).map((k) => <span key={k}><Kb k={k} />: {KDESC[k]}</span>)}</p>
          <label className="chk"><input type="checkbox" checked={onlyH} onChange={(e) => setOnlyH(e.target.checked)} /> Csak ami hat rá</label></div>
        <p className="mt-sum">{MT_BOARD}</p>
        {/^https?:/.test(card.effsrc || '') && <p className="mt-sum">Az Effect Text pótolt (közösségi forrás, hivatalos forrás nélkül): az Effect Textre épülő blokkok eredménye nem ellenőrzött.</p>}
        <p className="mt-sum">{MT_REPLAY_NOTE}</p>
        {d.mt.map((b, i) => { const rows = onlyH ? b.rows.filter((r) => r.c.some((c) => c.k === 'h')) : b.rows; return (
          <div key={i}><h4>{b.ab}</h4>{b.ch && <p className="mt-sum mt-ch"><b>Chainre kerül: </b>{chLine(b.ch)}</p>}{b.pb && <p className="mt-sum">{b.pb}</p>}{b.tg && <p className="mt-sum">A próbában {b.tg.length > 1 ? 'a célpontok: ' + b.tg.map((x, j) => (j + 1) + '. ' + x).join(', ') : 'a célpont: ' + b.tg[0]}.</p>}{!rows.length ? <p className="mt-sum">Ennél az abilitynél nincs "hat" cella; a "nem számolt" cellák a teljes nézetben láthatók.</p> : <div className="mt-wrap" tabIndex={0} role="region" aria-label={'Mi történik, ha: ' + b.ab}><table className="mt-t"><thead><tr><th scope="col">Mi történik, ha...</th>{(b.k === 'stat' ? (/^(igen|részben)/.test(b.ch || '') ? COLS_KWT : COLS_STAT) : b.nc ? COLS_NC : COLS).map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
            <tbody>{rows.map((r, k) => <tr key={k}><th scope="row">{r.e}</th>{r.c.map((c, j) => b.nc && j === 1 ? null : <td key={j} className={'mt-c mt-c-' + c.k}><details><summary><Kb k={c.k} />{c.k === 'h' && <b> {c.r}</b>} <span className="mt-w">{c.w}</span></summary>
              {c.f && <p className="how-r">{refLinks(c.f)}</p>}{c.l && <p className="mt-l">{c.l}</p>}
              {c.s && gc && <a className="btn sec sm" href={'#c=' + b64e(JSON.stringify(gc(c.s)))} onClick={onLeave}>Kipróbálom a Chainben</a>}</details></td>)}</tr>)}</tbody></table></div>}</div>); })}
      </div>}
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
