// Lapátnézéshez: a kártya-ablak teljes tartalma laponként szöveges fájlba, ahogy a felhasználó látja (minden lenyitható rész nyitva).
// Előtte a web/ alatt: npm run build és npx vite preview --port 4179. Futtatás a repó gyökeréből: node scripts/export-cards.mjs <kimeneti mappa> [első index] [db]
// A sorrend a src/data/cards.json sorrendje (a generált cards.json ugyanez). A "Mi történik, ha..." táblázat soronként egy sor:
// "effekt | előtte | chainen | utána", a cellában a fajta és az ok.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const req = createRequire(new URL('../web/package.json', import.meta.url));
const { chromium } = req('playwright');
const CARDS = req('./src/generated/cards.json');
const [out = '/tmp/lapok', from = '0', n = String(CARDS.length)] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/['\u2019]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const b = await chromium.launch({ executablePath: process.env.PW_CHROME || '/usr/bin/google-chrome' });
const p = await b.newPage({ viewport: { width: 1300, height: 900 } });
const base = process.env.BASE || 'http://localhost:4179/';
for (let i = +from; i < Math.min(CARDS.length, +from + +n); i++) {
  const c = CARDS[i];
  await p.goto(base + '#kartya/' + slug(c.n));
  await p.waitForSelector('[role="dialog"]');
  await p.waitForTimeout(400);
  /* minden details nyitva, a lusta blokkok betöltéséig */
  for (let k = 0; k < 4; k++) { await p.evaluate(() => document.querySelectorAll('[role="dialog"] details').forEach((d) => { d.open = true; })); await p.waitForTimeout(250); }
  const txt = await p.evaluate(() => {
    const dlg = document.querySelector('[role="dialog"]'); const clone = dlg.cloneNode(true);
    clone.querySelectorAll('table.mt-t').forEach((t) => {
      const rows = [...t.querySelectorAll('tr')].map((tr) => [...tr.children].map((x) => {
        const s = x.querySelector('summary'); return (s ? s.innerText : x.innerText).replace(/\s+/g, ' ').trim();
      }).join(' | '));
      const pre = document.createElement('pre'); pre.textContent = rows.join('\n'); t.replaceWith(pre);
    });
    document.body.appendChild(clone); clone.style.position = 'static';
    const s = clone.innerText; clone.remove(); return s;
  });
  /* az átnézés tárgya: Röviden, jegyzetek, Gyakori kérdések, Működés lépésenként, Melyik legenddel játszható, Interakciók,
     Együtt működik; a nyomatok, árak és a Core Rules szakaszok szövege kimarad */
  const cut = txt.replace(/\nLink másolása\n[\s\S]*?\n(?=Melyik legenddel játszható\n|Interakciók\n|Együtt működik\n)/, '\n').replace(/\n(?:Példák ezzel a kártyával|A szabályzat név szerint említi|A szövegből következő további szabályok|Kártyatípus szabályai|Hasonló lapok)[\s\S]*$/, '\n');
  writeFileSync(out + '/' + String(i).padStart(4, '0') + '_' + slug(c.n) + '.txt', c.n + '\n' + cut.replace(/\n{3,}/g, '\n\n'));
}
await b.close();
