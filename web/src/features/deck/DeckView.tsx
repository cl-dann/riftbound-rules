import { FileDown, Link2, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BF, CARDS, IMGBASE, META, TOPICS } from '../../domain/data/store';
import { DECK, anyCopies, setDeck } from '../../domain/deck/legality';
import { FORMAT, parseDeck } from '../../domain/deck/parse';
import { b64e } from '../../domain/text/b64';
import { buildPDF } from './pdf';
import { cardHeadHTML, cardRulesHTML, domDots } from '../../render/html/card';
import { curveHTML, interactionHTML, legalityHTML } from '../../render/html/deck';
import { esc } from '../../domain/text/norm';
import { typeLine } from '../../domain/data/cards';
import type { Card } from '../../domain/data/schema';
import type { DeckRow } from '../../domain/deck/types';
import { Html } from '../../shared/ui/Html';
import { loadFonts, loadSynergy } from '../../domain/data/load';
import type { SynGraph } from '../../domain/synergy/graph';
import { deckTotals, editDeck, eur, fixName, legendOf, listName, priceOf, rowPrice, searchCards, setPrinting, targetSec, validPr } from '../../domain/deck/edit';
import { secKind } from '../../domain/deck/sections';
import { prPrice } from '../../domain/deck/printing';
import type { Prices } from '../../domain/deck/prices';
import { openCard } from '../../shared/lib/events';
import { deckFromHash } from '../../domain/deck/link';
import { hasDeck, readDeck, writeDeck } from '../../shared/lib/storage';
import { loadPrices } from '../../shared/lib/prices';


function priceHTML(P: Prices | null): string {
  if (!P) return '<div class="prices"><h3>Cardmarket ár</h3><p class="note">Az árak még nem érhetők el. A Cardmarket publikus árlistájából töltődnek be, a frissítés dátuma a fejlécben látszik.</p></div>';
  const { a1, a7, n, miss } = deckTotals(P, DECK);
  return '<div class="prices"><h3>Cardmarket ár<span class="n">' + n + ' lap, sideboard nélkül, a választott nyomat, ennek hiányában névenként a legolcsóbb</span></h3><div class="ptot"><div><span>1 napos átlag</span><b>' + eur(a1) + '</b></div><div><span>7 napos átlag</span><b>' + eur(a7) + '</b></div></div><p class="note">Frissítve: ' + esc(P.updated.slice(0, 10)) + '. A listaár naponta változik, a pontos ár a Cardmarket termékoldalán ellenőrizhető.' + (miss.length ? ' Ár nélkül: ' + [...new Set(miss)].map(esc).join(', ') + '.' : '') + '</p></div>';
}

/** Nyomat választó a deck sorában: alapérték névenként a legolcsóbb nyomat (normál, ha van), utána nyomatonként normál és foil, áraival. */
function prSelect(c: Card, r: DeckRow, sec: string, nth: number, P: Prices | null): string {
  const pr = c.pr || []; if (!pr.length) return '';
  const cur = r.pr && validPr(c, r.pr) ? r.pr + (r.foil ? ' foil' : '') : '';
  const opt = (v: string, l: string) => '<option value="' + esc(v) + '"' + (cur === v ? ' selected' : '') + '>' + esc(l) + '</option>';
  const o = [opt('', 'Nyomat: alapérték (legolcsóbb' + (priceOf(c, P)?.f ? ', csak foil' : ', normál') + ')')];
  pr.forEach(([code, , set, num, rar]) => [false, true].forEach((foil) => {
    const p = prPrice(P, code, foil); if (foil && !p) return;
    o.push(opt(code + (foil ? ' foil' : ''), set + ' ' + num + ', ' + rar + (foil ? ', foil' : ', normál') + (p ? ', ' + eur(p.a7 ?? p.a1) : '')));
  }));
  return '<select class="prsel" data-prsec="' + esc(sec) + '" data-nth="' + nth + '" data-card="' + esc(c.n) + '" aria-label="' + esc(c.n) + ' nyomata">' + o.join('') + '</select>';
}

function deckHTML(P: Prices | null, iso: Set<Card>): string {
  if (!DECK.length) return '<div class="panel pad"><h2>Decklista formátum</h2><p class="note" style="margin:8px 0">Illeszd be a decket a bal oldali mezőbe ebben a formában, aztán nyomd meg a Deck feldolgozása gombot. Szekciónként fejléc kettősponttal, alatta soronként darabszám és pontos angol kártyanév. A legend neve Champion, Legend cím alakban szerepel.</p><pre class="fmt">' + esc(FORMAT) + '</pre></div>';
  const warns: string[] = [], tot: Record<string, number> = {}, byN: Record<string, Card> = {};
  DECK.forEach((s) => s.rows.forEach((r) => {
    if (!r.card) { warns.push('Ismeretlen kártyanév a(z) ' + esc(s.name) + ' szekcióban: <b>' + esc(r.name) + '</b>.' + (r.sug.length ? ' Erre gondoltál? ' + r.sug.map((c) => '<button data-fix="' + esc(r.name) + '" data-to="' + esc(listName(c)) + '">' + esc(c.n) + '</button>').join('') : '')); return; }
    if (r.card.ban === 1) warns.push('<b>' + esc(r.card.n) + '</b> tiltott Constructedben (' + (r.card.banNew ? r.card.banf : META.ban_updated) + ').');
    else if (r.card.banf) warns.push('<b>' + esc(r.card.n) + '</b> ' + r.card.banf + '-tól tiltott lesz (<a href="' + BF.url + '">Radiance ban list</a>).');
    if (r.card.ban === 2) warns.push('<b>' + esc(r.card.n) + '</b> a 2v2 Constructed formátumban tiltott (' + META.ban_updated + ').');
    const k = secKind(s.name);
    if (k === 'main' || k === 'champion') { tot[r.card.n] = (tot[r.card.n] || 0) + r.qty; byN[r.card.n] = r.card; }
  }));
  Object.keys(tot).forEach((n) => { if (tot[n] > 3 && !anyCopies(byN[n])) warns.push('<b>' + esc(n) + '</b>: ' + tot[n] + ' példány a Main Deckben (Champion zónával együtt). A 103.3.b szabály névenként legfeljebb 3 példányt enged.'); });
  const uniq = new Set<Card>(); DECK.forEach((s) => s.rows.forEach((r) => r.card && uniq.add(r.card)));
  const ec = [...uniq].filter((c) => c.err != null).length;
  const T = deckTotals(P, DECK);
  let h = '<div class="panel pad"><div class="sum">' + (P && T.n ? '<span class="chip price" title="Cardmarket, a választott nyomat (alapból névenként a legolcsóbb), sideboard nélkül. 1 napos átlag: ' + eur(T.a1) + '">Deck ár <b>' + eur(T.a7) + '</b> <small>7 napos átlag' + (T.miss.length ? ', ' + new Set(T.miss).size + ' lap ár nélkül' : '') + '</small></span>' : '') + DECK.map((s) => '<span class="chip">' + esc(s.name) + ' <b>' + s.rows.reduce((a: number, r: DeckRow) => a + r.qty, 0) + '</b></span>').join('')
    + '<span class="chip okc">' + uniq.size + ' egyedi kártya</span>' + (ec ? '<span class="chip err">' + ec + ' kártyán errata</span>' : '') + '</div>';
  if (warns.length) h += '<ul class="warns">' + warns.map((w) => '<li>' + w + '</li>').join('') + '</ul>';
  h += legalityHTML() + priceHTML(P) + curveHTML() + interactionHTML();
  DECK.forEach((s, si) => {
    h += '<div class="sec-title">' + esc(s.name) + '<span class="count">' + s.rows.reduce((a: number, r) => a + r.qty, 0) + ' lap</span></div>';
    s.rows.forEach((r, ri) => {
      const c = r.card;
      const nth = s.rows.slice(0, ri).filter((x) => x.card && x.card === c).length;
      if (!c) { h += '<div class="drow unk"><details class="drow-d"><summary><span class="q">' + r.qty + '</span><span class="nm">' + esc(r.name) + '</span><span class="ty">ismeretlen</span><span class="rs"></span></summary></details></div>'; return; }
      const rs = c.tp.map((p) => '<span title="' + esc(TOPICS[p[0]].title) + '">' + TOPICS[p[0]].refs[0] + '</span>').join('');
      h += '<div class="drow"><span class="ctl">' + prSelect(c, r, s.name, nth, P) + (() => { const p = rowPrice(P, r); return p ? '<span class="pr" title="7 napos átlag, darabár ' + eur(p.a7 ?? p.a1) + '">' + eur(r.qty * (p.a7 ?? p.a1 ?? 0)) + '</span>' : ''; })()
        + '<button class="qb" data-inc="-1" data-sec="' + esc(s.name) + '" data-card="' + esc(c.n) + '" aria-label="Egy példánnyal kevesebb">\u2212</button><button class="qb" data-inc="1" data-sec="' + esc(s.name) + '" data-card="' + esc(c.n) + '" aria-label="Egy példánnyal több">+</button></span><details class="drow-d" data-s="' + si + '" data-r="' + ri + '"><summary><span class="q">' + r.qty + '</span><span class="nm">' + domDots(c) + ' ' + esc(c.n)
        + (c.err != null ? ' <span class="chip err mini">errata</span>' : '') + (iso.has(c) ? ' <span class="chip mini nosyn" title="Ennek a lapnak a szövege alapján nincs kapcsolata a deck többi lapjával (Együtt működik). Tájékoztatás, nem hiba.">nincs kapcsolat</span>' : '') + (c.ban === 2 ? ' <span class="chip ban mini">2v2 ban</span>' : c.ban ? ' <span class="chip ban mini">ban</span>' : c.banf ? ' <span class="chip ban mini">ban ' + c.banf.slice(5) + '</span>' : '')
        + '</span><span class="ty">' + esc(typeLine(c)) + '</span><span class="rs">' + rs + '</span></summary><div class="body"></div></details></div>';
    });
  });
  return h + '</div>';
}

/** A deck lapjai a kapcsolatgráfban: az ajánlott lapok (a legend Domain Identity-jén belül, tiltott lap nélkül) és a deck
    lapjai, amelyeknek nincs kapcsolata a deck többi lapjával (Main Deck, Champion, Battlefields, a legenddel együtt nézve). */
function deckSynergy(G: SynGraph | null) {
  const iso = new Set<Card>();
  if (!G) return { iso, recs: null as ReturnType<SynGraph['recommend']> | null, legend: null as Card | null };
  const rows: [string, Card][] = DECK.flatMap((s) => { const k = secKind(s.name); return k === 'main' || k === 'champion' || k === 'battlefield' || k === 'legend' ? s.rows.flatMap((r): [string, Card][] => (r.card ? [[k, r.card]] : [])) : []; });
  const L = rows.find(([k, c]) => k === 'legend' && c.t === 'Legend')?.[1] || null;
  const idx = [...new Set(rows.filter(([k]) => k !== 'legend').map(([, c]) => CARDS.indexOf(c)))].filter((i) => i >= 0);
  const li = L ? CARDS.indexOf(L) : null;
  if (idx.length > 1 || li != null) G.isolated(li != null ? idx.concat(li) : idx).forEach((i) => { if (i !== li) iso.add(CARDS[i]); });
  return { iso, recs: idx.length || li != null ? G.recommend(idx, li) : null, legend: L };
}

/** Ajánlott lapok a deckhez: súly szerint, a deck lapjaival való kapcsolat okával, "Hozzáadás" gombbal. */
function DeckRecs({ G, recs, legend, onAdd }: { G: SynGraph; recs: ReturnType<SynGraph['recommend']>; legend: Card | null; onAdd: (c: Card) => void }) {
  const [more, setMore] = useState(false);
  const list = recs.slice(0, more ? 40 : 10);
  return (
    <section className="drecs" aria-label="Ajánlott lapok a deckhez">
      <h3>Ajánlott lapok a deckhez<span className="n">{recs.length ? recs.length + ' lap' + (legend ? ', ' + (legend.d || []).join(' + ') : '') : 'nincs'}</span></h3>
      {!recs.length && <p className="note">A deck lapjainak szövegéből nem adódik legálisan hozzáadható, kapcsolódó lap.</p>}
      {!!recs.length && <p className="note">A deck lapjaival való kapcsolatok (Együtt működik) összesített súlya szerint, {legend ? 'a legend Domain Identity-jén belül' : 'a deck lapjaival közös legendben'}, tiltott lap nélkül.</p>}
      <ul>{list.map((r) => { const [d, l] = r.by[0]; return (
        <li key={r.c.n}>
          {r.c.img ? <img loading="lazy" src={IMGBASE + r.c.img + '?w=120'} alt="" /> : <span className="lfit-noimg" />}
          <div><button type="button" className="nm" onClick={() => openCard(r.c.n)}>{r.c.n}</button>
            <p className="why">{G.reasonWith(l, CARDS[d].n)}{r.by.length > 1 ? ' (+' + (r.by.length - 1) + ' lap a deckből)' : ''}</p></div>
          <button type="button" className="btn sec sm" onClick={() => onAdd(r.c)} aria-label={'Hozzáadás: ' + r.c.n}><Plus size={13} aria-hidden /> Hozzáadás</button>
        </li>); })}</ul>
      {recs.length > list.length && !more && <button type="button" className="linkbtn" onClick={() => setMore(true)}>Több ({Math.min(40, recs.length) - list.length})</button>}
    </section>
  );
}

export function DeckView() {
  const [text, setText] = useState(() => deckFromHash(location.hash) ?? '');
  const [ver, setVer] = useState(0);
  const [status, setStatus] = useState('');
  const [link, setLink] = useState('');
  const [rel, setRel] = useState(false);
  const [gen, setGen] = useState(false);
  const hasLast = useMemo(() => hasDeck(), []);
  const [P, setP] = useState<Prices | null>(null);
  useEffect(() => { loadPrices().then((j) => j && j.cards && setP(j)); }, []);
  const [q, setQ] = useState('');
  const [ty, setTy] = useState('');
  const [legalOnly, setLegalOnly] = useState(true);
  const tmr = useRef<number>(0);
  const changeRef = useRef<(t: string) => void>(() => {});
  const change = (t: string) => { setText(t); clearTimeout(tmr.current); tmr.current = window.setTimeout(() => run(t), 250); };
  changeRef.current = change;
  const legend = useMemo(() => legendOf(text), [text]);
  const hits = useMemo(() => (q.trim() || ty ? searchCards(q, legend, legalOnly, ty) : []), [q, ty, legend, legalOnly]);
  const add = (c: Card) => change(editDeck(text, targetSec(c, text), c, 1));
  const run = (t = text) => { setDeck(parseDeck(t)); if (t.trim()) writeDeck(t); setVer((v) => v + 1); };
  useEffect(() => { run(); }, []);
  useEffect(() => {
    const on = () => { const t = deckFromHash(location.hash); if (t != null) { setText(t); run(t); } };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const [G, setG] = useState<SynGraph | null>(null);
  useEffect(() => { let on = true; loadSynergy().then((g) => on && setG(g)); return () => { on = false; }; }, []);
  const [html, syn] = useMemo(() => { const sy = deckSynergy(G); return [deckHTML(P, sy.iso), sy] as const; }, [ver, P, G]);
  const outRef = useRef<HTMLDivElement>(null);
  // A deck sorai lenyitáskor töltik be a kártya teljes adatlapját.
  useEffect(() => {
    const el = outRef.current!;
    const on = (e: Event) => {
      const d = e.target as HTMLDetailsElement;
      if (!d.classList?.contains('drow-d') || !d.open) return;
      const b = d.querySelector('.body') as HTMLElement; if (!b || b.dataset.done) return;
      const c = DECK[+d.dataset.s!].rows[+d.dataset.r!].card;
      b.innerHTML = cardHeadHTML(c!, 'h3') + cardRulesHTML(c!); b.dataset.done = '1';
    };
    el.addEventListener('toggle', on, true);
    return () => el.removeEventListener('toggle', on, true);
  }, []);
  // Nyomat választás a deck sorában: a decklista szövegébe kerül ("[kód foil]"), így a link, a mentés és a PDF is látja.
  const textRef = useRef(text); textRef.current = text;
  useEffect(() => {
    const el = outRef.current!;
    const on = (e: Event) => {
      const s = e.target as HTMLSelectElement;
      if (!s.classList?.contains('prsel')) return;
      const c = DECK.flatMap((x) => x.rows).find((r) => r.card && r.card.n === s.dataset.card)?.card; if (!c) return;
      const [code, foil] = s.value.split(' ');
      changeRef.current(setPrinting(textRef.current, s.dataset.prsec!, c, code || null, foil === 'foil', +(s.dataset.nth || 0)));
    };
    el.addEventListener('change', on);
    return () => el.removeEventListener('change', on);
  }, []);

  const pdf = async () => {
    run();
    if (!DECK.some((s) => s.rows.some((r) => r.card))) { setStatus('Nincs felismert kártya a listában, nincs miből PDF-et készíteni.'); return; }
    try {
      setStatus('PDF készítése...');
      const [fonts, { jsPDF }] = await Promise.all([loadFonts(), import('jspdf')]);
      const res = buildPDF(rel, gen, fonts, jsPDF);
      // claude.ai artifactként a böngészős letöltés tiltott, ott a downloads képesség ment.
      const cl = (window as unknown as { claude?: { use?: (cap: string) => Promise<{ save: (o: { filename: string; data: Blob }) => Promise<void> }> } }).claude;
      if (cl && typeof cl.use === 'function') {
        try { const dl = await cl.use('downloads'); await dl.save({ filename: res.name, data: res.blob }); setStatus('Kész: ' + res.name + ', ' + res.pages + ' oldal.'); return; }
        catch (e) { if ((e as { code?: string } | null)?.code === 'declined') { setStatus('A mentést elutasítottad, a PDF nem lett letöltve.'); return; } }
      }
      const u = URL.createObjectURL(res.blob), a = document.createElement('a');
      a.href = u; a.download = res.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000);
      setStatus('PDF elkészült (' + res.pages + ' oldal): ' + res.name);
    } catch (err) { setStatus('A PDF készítése nem sikerült: ' + (err as Error).message); }
  };
  const share = async () => {
    if (!text.trim()) { setStatus('Nincs decklista, amiből link készülhetne.'); return; }
    const url = location.origin + location.pathname + '#d=' + b64e(text.trim());
    setLink(url);
    try { await navigator.clipboard.writeText(url); setStatus('A link a vágólapra került. Megnyitva betölti a decket.'); }
    catch { setStatus('A vágólap nem érhető el, a link a lenti mezőben van, onnan másolható.'); }
  };

  return (
    <div className="cols">
      <div className="panel pad">
        <div className="builder">
          <label htmlFor="dq" className="note">Lap hozzáadása. A lap a típusa szerinti szekcióba kerül, a legalitás és az ár azonnal frissül.</label>
          <div className="bq">
            <input id="dq" type="search" placeholder="Kártyanév, pl. Jinx" value={q} onChange={(e) => setQ(e.target.value)} />
            <select value={ty} onChange={(e) => setTy(e.target.value)} aria-label="Típus">
              <option value="">Minden típus</option>{['Legend', 'Unit', 'Spell', 'Gear', 'Battlefield', 'Rune'].map((t) => <option key={t}>{t}</option>)}
            </select>
          </div>
          <label className="chk"><input type="checkbox" checked={legalOnly} onChange={(e) => setLegalOnly(e.target.checked)} /> csak a legend Domain Identity-jébe illő és nem tiltott lapok{legend ? ' (' + (legend.d || []).join(' + ') + ')' : ''}</label>
          {!!hits.length && <ul className="bres">{hits.map((c) => { const p = priceOf(c, P); return (
            <li key={c.n}><button onClick={() => add(c)} title="Hozzáadás a deckhez"><Plus size={13} /><span className="nm" dangerouslySetInnerHTML={{ __html: domDots(c) + ' ' + esc(c.n) }} /><span className="ty">{typeLine(c)}{c.e != null ? ' · ' + c.e : ''}</span><span className="pr">{p ? eur(p.a7 ?? p.a1) : ''}</span></button></li>); })}</ul>}
          {G && syn.recs && <DeckRecs key={syn.legend?.n || ''} G={G} recs={syn.recs} legend={syn.legend} onAdd={add} />}
        </div>
        <label htmlFor="deckin" className="note">Decklista. Szekciófejléc (<code>Legend:</code>, <code>Champion:</code>, <code>MainDeck:</code>, <code>Battlefields:</code>, <code>Rune Pool:</code>, <code>Sideboard:</code>), alatta soronként darabszám és kártyanév.</label>
        <textarea id="deckin" spellCheck={false} style={{ marginTop: 8 }} value={text} placeholder={FORMAT} onChange={(e) => change(e.target.value)} />
        <div className="btnrow">
          <button className="btn sec" onClick={pdf}><FileDown size={15} /> PDF letöltése</button>
          <button className="btn sec" onClick={share}><Link2 size={15} /> Megosztható link</button>
        </div>
        <div className="btnrow">
          {hasLast && <button className="linkbtn" onClick={() => { const t = readDeck(); setText(t); run(t); }}><RotateCcw size={13} /> Legutóbbi deck visszatöltése</button>}
          <button className="linkbtn danger" onClick={() => { setText(''); run(''); }}><Trash2 size={13} /> Mező törlése</button>
        </div>
        <div className="btnrow">
          <label className="chk"><input type="checkbox" checked={rel} onChange={(e) => setRel(e.target.checked)} /> kapcsolódó szabályok szövege is a PDF-ben</label>
          <label className="chk"><input type="checkbox" checked={gen} onChange={(e) => setGen(e.target.checked)} /> általános szabályok is (Golden/Silver, Playing Cards, Costs)</label>
        </div>
        <div className="status" role="status">{status}</div>
        {link && <input type="text" readOnly value={link} aria-label="Megosztható link" className="mono" style={{ marginTop: 8, fontSize: 12 }} onFocus={(e) => e.currentTarget.select()} />}
      </div>
      <div
        ref={outRef}
        onClick={(e) => {
          const t = e.target as HTMLElement;
          const sm = t.closest('button[data-sim]') as HTMLElement | null;
          const qb = t.closest('button[data-inc]') as HTMLElement | null;
          if (t.closest('select.prsel')) { e.preventDefault(); return; }
          if (qb) { e.preventDefault(); e.stopPropagation(); const c = DECK.flatMap((s) => s.rows).find((r) => r.card && r.card.n === qb.dataset.card)?.card; if (c) change(editDeck(text, qb.dataset.sec!, c, +qb.dataset.inc!)); return; }
          if (sm) { openCard(sm.dataset.sim as string); return; }
          const b = t.closest('button[data-fix]') as HTMLElement | null;
          if (b) { const nt = fixName(text, b.dataset.fix!, b.dataset.to!); setText(nt); run(nt); }
        }}
      >
        <Html html={html} />
      </div>
    </div>
  );
}
