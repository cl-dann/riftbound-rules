// Card review export: everything the card dialog says about a card, one text file per card, as the user sees it, with every
// collapsible part open. Normally started by tools/review/export.mjs, which builds and serves the site first.
// By hand: vite preview on port 4179 (or BASE=<url>), then node scripts/export-cards.mjs [output dir] [first index] [count]
// The order is that of src/data/cards.json (the generated cards.json is the same). Left out: printings, prices, similar cards and
// the text of the Core Rules sections. PW_CHROME=<path> selects another browser than Playwright's own Chromium.
// "Mi történik, ha..." tables: one line per cell. A cell text is written out once per file with a number (#12), later only "= #12".
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { wrap } from '../tools/review/wrap.mjs';

const req = createRequire(new URL('../web/package.json', import.meta.url));
const { chromium } = req('playwright');
const CARDS = req('./src/generated/cards.json');
const [out = join(import.meta.dirname, '../tools/review/out/cards'), from = '0', n = String(CARDS.length)] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['\u2019]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const base = process.env.BASE || 'http://localhost:4179/';
const b = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const p = await b.newPage({ viewport: { width: 1300, height: 900 } });
// Only the local site: card images and web fonts are not needed for the text.
await p.route((u) => u.origin !== new URL(base).origin, (r) => r.abort());

/** In the page: the dialog without the parts that are not reviewed; tables and synergy tiles as plain lines. */
function readDialog() {
  const one = (x) => (x ? x.textContent.replace(/\s+/g, ' ').trim() : '');
  const refs = (x) => [...(x?.querySelectorAll('a[data-ref]') || [])].map((a) => a.dataset.ref).join(', ');
  const par = (r) => (r ? ' (' + r + ')' : '');
  const dlg = document.querySelector('.rb-modal').cloneNode(true);
  const pre = (el, lines) => { const x = document.createElement('pre'); x.textContent = lines.join('\n'); el.replaceWith(x); };
  dlg.querySelectorAll('.prints, .rb-share, .cardtop img, .syn button.syn-more, .syn label, .mt-head label, .sr-only, .mt-legend [aria-hidden]').forEach((x) => x.remove());
  // From the similar cards on: Core Rules sections and links.
  const end = [...dlg.querySelectorAll('h3')].find((h) => h.parentElement.querySelector('.rb-sep') && !/^(Erre a kártyára|Gyakori kérdések|Hogyan érinti)/.test(one(h)));
  if (end) { while (end.nextSibling) end.nextSibling.remove(); end.remove(); }
  // What the layout separates (chips, counters, list items, neighbouring rule links) needs a separator in plain text.
  dlg.querySelectorAll('.cardtop .meta').forEach((x) => { x.textContent = [...x.children].map(one).join(' | '); });
  dlg.querySelectorAll('h3 .n').forEach((x) => { x.textContent = '\u00a0(' + one(x) + ')'; });
  dlg.querySelectorAll('.how-b li').forEach((x) => x.prepend(x.parentElement.tagName === 'OL' ? [...x.parentElement.children].indexOf(x) + 1 + '. ' : '- '));
  dlg.querySelectorAll('.how-r, .lfit-ref, dl.qa .r, table.nt td.r').forEach((x) => { const r = refs(x); if (r) x.textContent = '\u00a0(' + r + ')'; });
  const seen = new Map();
  dlg.querySelectorAll('table.mt-t').forEach((t) => {
    const cols = [...t.querySelectorAll('thead th')].slice(1).map(one);
    const lines = cols.map((c, i) => i + 1 + '. oszlop: ' + c);
    t.querySelectorAll('tbody tr').forEach((tr) => {
      lines.push('* ' + one(tr.querySelector('th')));
      tr.querySelectorAll('td').forEach((td, i) => {
        const s = td.querySelector('summary'); const k = s.querySelector('.mt-k'); k.querySelector('[aria-hidden]').remove();
        const r = one(s.querySelector('b')); const l = one(td.querySelector('.mt-l')); const f = one(td.querySelector('.how-r'));
        const txt = '[' + one(k) + '] ' + (r ? r + ': ' : '') + one(s.querySelector('.mt-w')) + (f ? ' ' + f : '') + (l ? ' Részletek: ' + l : '');
        const no = seen.get(txt);
        if (!no) seen.set(txt, seen.size + 1);
        lines.push('  ' + (i + 1) + '. ' + (no ? '= #' + no : '#' + seen.size + ' ' + txt));
      });
    });
    pre(t, lines);
  });
  dlg.querySelectorAll('table.nt').forEach((t) => pre(t, [...t.querySelectorAll('tr')].map((tr) => '- [' + one(tr.querySelector('.f')) + '] ' + one(tr.children[1]) + ' ' + one(tr.querySelector('.r')))));
  dlg.querySelectorAll('.lfit-grid').forEach((u) => pre(u, [[...u.querySelectorAll('li')].map((li) => one(li.querySelector('.lfit-n')) + (li.querySelector('.lfit-tag') ? ' [Chosen Champion]' : '')).join('; ')]));
  dlg.querySelectorAll('.syn-grid').forEach((u) => pre(u, [...u.querySelectorAll('li')].map((li) => {
    const w = li.querySelector('.syn-why'); const q = w.querySelector('.syn-q');
    return '- ' + one(li.querySelector('.syn-n')) + ': ' + one(w.querySelector('p')) + ' ' + one(w.querySelector('.lfit-ref')) + (q ? ' Idézet: ' + one(q) : '') + [...w.querySelectorAll('.syn-chip')].map((x) => ' [' + one(x) + ']').join('');
  })));
  document.body.appendChild(dlg); dlg.style.cssText = 'position:static;max-height:none';
  const s = dlg.innerText; dlg.remove();
  return s;
}

/** In the page: every synergy partner with its reason, after "Több" and with the cards of all legends. */
const readSynergy = () => [...document.querySelectorAll('.rb-modal .syn-grid > li')].map((li) => [
  li.querySelector('.syn-n').textContent, li.querySelector('.syn-why p').textContent, [...li.querySelectorAll('.lfit-ref a')].map((a) => a.dataset.ref).join(', ')]);

async function exportCard(c) {
  // A full load per card, so nothing of the previous card can remain in the dialog.
  await p.goto('about:blank');
  await p.goto(base + '#kartya/' + slug(c.n), { waitUntil: 'networkidle' });
  await p.waitForFunction((name) => document.querySelector('.rb-modal h2:not(.sr-only)')?.textContent === name, c.n);
  await p.waitForSelector('.rb-modal .syn:not([aria-busy])');
  if (c.txt) await p.waitForSelector('.rb-modal details.inter', { state: 'attached' });
  await p.evaluate(() => document.querySelectorAll('.rb-modal details').forEach((d) => { d.open = true; }));
  const page = await p.evaluate(readDialog);
  const top = await p.evaluate(readSynergy);
  await p.evaluate(() => document.querySelector('.rb-modal .syn .chk input').click());
  const more = p.locator('.rb-modal .syn-more');
  if (await more.count()) await more.evaluate((x) => x.click());
  await p.waitForFunction(() => !document.querySelector('.rb-modal .syn-more'));
  const shown = new Set(top.map((x) => x[0])); const by = new Map();
  for (const [name, why, r] of await p.evaluate(readSynergy)) if (!shown.has(name)) { const k = why + (r ? ' (' + r + ')' : ''); by.set(k, [...(by.get(k) || []), name]); }
  const raw = (title, t) => (t ? title + ':\n' + t + '\n\n' : '');
  return c.n + '\n\n' + raw('HIVATALOS SZÖVEG (txt)', c.txt || 'nincs szabályszöveg') + raw(/^https?:/.test(c.effsrc || '') ? 'PÓTOLT EFFECT TEXT (eff, közösségi forrás: ' + c.effsrc + ')' : 'HIVATALOS EFFECT TEXT (eff' + (c.effsrc ? ', ' + c.effsrc : '') + ')', c.eff) + raw('NYOMTATOTT SZÖVEG ERRATA ELŐTT (old)', c.old)
    + 'A KÁRTYA-ABLAK SZÖVEGE:\n' + page.trim() + '\n'
    + (by.size ? '\nEGYÜTT MŰKÖDIK, A TOVÁBBI LAPOK (Több gomb, minden legend), okonként:\n' + [...by].map(([k, v]) => '- ' + k + ' [' + v.length + ' lap] ' + v.join('; ')).join('\n') + '\n' : '');
}

for (let i = +from; i < Math.min(CARDS.length, +from + +n); i++) {
  const txt = (await exportCard(CARDS[i])).replace(/\u00a0/g, ' ').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n');
  writeFileSync(join(out, String(i).padStart(4, '0') + '_' + slug(CARDS[i].n) + '.txt'), txt.split('\n').flatMap((l) => wrap(l, '    ')).join('\n'));
}
await b.close();
