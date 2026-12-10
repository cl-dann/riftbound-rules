// Completeness of an exported card: every text the data files hold for the card has to be in its file.
// The texts computed in the page (the generated "Működés lépésenként", "Melyik legenddel játszható", "Együtt működik") have no
// data file; for those only the section heading is checked, a lost section body is not detected.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const norm = (s) => s.replace(/\s+/g, ' ').trim();
let data;
function load(root) {
  const json = (p) => JSON.parse(readFileSync(join(root, 'web/src', p), 'utf8'));
  const dir = (p, re) => readdirSync(join(root, 'web/src', p)).filter((f) => re.test(f)).map((f) => json(p + '/' + f));
  return { cards: json('generated/cards.json'), details: json('generated/cards-detail.json'), mt: dir('domain/chain/mitortenik', /^mt_\d+\.json$/), sc: dir('domain/chain/scenarios', /^sc_\d+\.json$/).flat() };
}

/** The texts of card `i` that are not in `text`, with the name of the field. */
export function missingTexts(root, i, text) {
  data ??= load(root);
  const c = { ...data.cards[i], ...data.details[i] };
  const want = [['txt', c.txt], ['eff', c.eff], ['old', c.old], ['sh', c.sh]];
  for (const [r, , t] of c.nt || []) want.push(['nt', t], ['nt refs', r]);
  for (const [q, a, r] of c.qa || []) want.push(['qa', q], ['qa', a], ['qa refs', r]);
  for (const [t, r] of c.ws || []) want.push(['ws', t], ['ws refs', r]);
  for (const ch of data.mt) for (const b of ch.C[c.n] || []) {
    want.push(['mt block', b.ab]);
    for (const [, , cells] of b.rows) cells.forEach((x, k) => {
      if (b.nc && k === 1) return; // this column is not shown
      const [, r, w, f] = ch.D[x.i];
      want.push(['mt', w], ['mt refs', f], ['mt details', x.l]);
      if (ch.D[x.i][0] === 'h') want.push(['mt result', r]);
    });
  }
  for (const s of data.sc) if (s.c === c.n) want.push(['scenario', s.q], ['scenario', s.a], ['scenario', s.cs ? '' : s.why]);
  if (c.txt) want.push(['section', 'Működés lépésenként'], ['section', 'Interakciók']);
  want.push(['section', 'Együtt működik']);
  const have = norm(text); const tight = have.replace(/, /g, ',');
  return [...new Set(want.filter(([k, t]) => t && !(k.endsWith('refs') ? tight.includes(norm(t).replace(/, /g, ',')) : have.includes(norm(t)))).map(([k, t]) => k + ': ' + norm(t).slice(0, 120)))];
}
