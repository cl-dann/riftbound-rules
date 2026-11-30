import { useEffect, useMemo, useState } from 'react';
import { CARDS, IMGBASE } from '../../domain/data/store';
import type { Card } from '../../domain/data/schema';
import { loadSynergy } from '../../domain/data/load';
import type { Partner, SynGraph } from '../../domain/synergy/graph';
import type { Group } from '../../domain/synergy/features';
import { refHash } from '../../domain/rules/refs';

const TOP = 12;
const GROUPS: [Group, string][] = [['tok', 'Token'], ['tag', 'Tag'], ['name', 'Név'], ['mech', 'Mechanika'], ['res', 'Erőforrás']];
const refLinks = (r: string) => r.split(/,\s*/).filter(Boolean).map((x) => <a key={x} href={refHash(x)} data-ref={x}>{x}</a>);

/** "Együtt működik": a lap kapcsolatai más lapokkal (token, tag, név, mechanika, erőforrás), a lapszövegből gépi elemzéssel,
    alapból csak a közös legendben játszható lapok, súly szerint; a tiltott lapok jelölve, a lista végén. */
export function Synergy({ card, onPick }: { card: Card; onPick: (c: Card) => void }) {
  const [G, setG] = useState<SynGraph | null>(null);
  const [all, setAll] = useState(false);
  const [more, setMore] = useState(false);
  useEffect(() => { let on = true; loadSynergy().then((g) => on && setG(g)); return () => { on = false; }; }, []);
  useEffect(() => setMore(false), [card, all]);
  const i = useMemo(() => CARDS.indexOf(card), [card]);
  const ps = useMemo(() => (G && i >= 0 ? G.partners(i, !all) : null), [G, i, all]);
  if (!G || !ps) return <section className="syn" aria-busy="true"><h3>Együtt működik</h3><p className="note">Betöltés...</p></section>;
  const strong = ps.filter((p) => p.links[0].w >= 2);
  const shown = more ? ps : strong.slice(0, TOP);
  const rest = ps.length - shown.length;
  const tile = (p: Partner) => {
    const l = p.links[0]; const f = G.feat(l.f); const q = G.quote(p, l);
    return (
      <li key={p.c.n} className={p.banned ? 'ban' : undefined}>
        <button type="button" className="syn-open" onClick={() => onPick(p.c)} title={p.c.n + ' megnyitása'}>
          {p.c.img ? <img loading="lazy" src={IMGBASE + p.c.img + '?w=160'} alt="" /> : <span className="lfit-noimg" />}
          <span className="syn-n">{p.c.n}</span>
        </button>
        <div className="syn-why">
          <p>{G.reason(l)}</p>
          {q && <p className="syn-q">{typeof l.q === 'number' ? '"' + q + '"' : q}</p>}
          <p className="syn-meta">
            <span className="lfit-ref">{refLinks(f.refs)}</span>
            {p.links.length > 1 && <span className="syn-chip">+{p.links.length - 1} kapcsolat</span>}
            {p.lg && <span className="syn-chip">deck-legalitás</span>}
            {l.w < 2 && <span className="syn-chip">gyenge</span>}
            {p.banned && <span className="syn-chip ban">tiltott</span>}
          </p>
        </div>
      </li>
    );
  };
  return (
    <section className="syn" aria-label="Együtt működik">
      <h3>Együtt működik<span className="n">{ps.length ? ps.length + ' lap' + (all ? ', minden legend' : ', közös legenddel') : 'nincs kapcsolat'}</span></h3>
      <label className="chk"><input type="checkbox" checked={!all} onChange={(e) => setAll(!e.target.checked)} /> csak a közös legendben játszható lapok (mint a "Melyik legenddel játszható" blokk)</label>
      {!ps.length && <p className="note">A lap szövegéből nem igazolható kapcsolat más lappal{all ? '.' : ' a közös legendekben. A kapcsolóval minden legend lapja látszik.'}</p>}
      {GROUPS.map(([g, label]) => {
        const list = shown.filter((p) => p.g === g); if (!list.length) return null;
        return <div key={g} className="syn-g"><h4>{label}</h4><ul className="syn-grid">{list.map(tile)}</ul></div>;
      })}
      {!!ps.length && !more && rest > 0 && <button type="button" className="btn sec sm syn-more" onClick={() => setMore(true)}>Több ({rest} lap, a gyenge kapcsolatokkal)</button>}
      {!!ps.length && <p className="note">A kapcsolat a lap hatályos (errata utáni) szövegéből és adataiból gépi elemzéssel készül: az egyik lap létrehozza vagy adja, amire a másik épít. Tájékoztatás, nem deckjavaslat.</p>}
    </section>
  );
}
