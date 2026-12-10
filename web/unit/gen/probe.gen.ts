/* Kézi próba az elemzőn (nem része a tesztkörnek): tools/review/out/gen/in.json {cards, specs} -> out.txt ugyanott.
   Futtatás: npx vitest run --config unit/gen/vitest.config.ts unit/gen/probe.gen.ts */
import { it } from 'vitest'; import { appendFileSync, readFileSync, writeFileSync } from 'fs';
import { genOut } from './out';
import { analyze } from '../../src/render/html/chainReport';
import { genCs } from '../../src/domain/chain/genScenarios';
import { triggersOf, abilitiesOf } from '../../src/domain/chain/parser';
import { findCard } from '../../src/domain/data/store';
const L = (...a: any[]) => appendFileSync(genOut('out.txt'), a.map((x) => typeof x === 'string' ? x : JSON.stringify(x)).join(' ') + '\n');
it('x', () => {
  writeFileSync(genOut('out.txt'), '');
  const inp = JSON.parse(readFileSync(genOut('in.json'), 'utf8'));
  for (const n of inp.cards || []) { const c: any = findCard(n); L('CARD', n, c.t, JSON.stringify(c.txt)); L(' trig', (triggersOf(c) as any[]).map((t) => ({ why: t.why, eff: t.eff, opts: t.opts, modal: t.modal })));
    L(' ab', (abilitiesOf(c) as any[]).map((a) => ({ label: a.label, cost: a.cost, eff: a.eff, add: a.add }))); }
  for (const sp of inp.specs || []) {
    const r: any = analyze(JSON.parse(JSON.stringify(genCs(sp))));
    L('== ' + (sp.name || ''));
    if (inp.rows !== false) r.rows.forEach((x: any) => L('  ', x[0], '|', String(x[1]).slice(0, inp.w || 300)));
    L('  items', r.items.map((i: any) => i.name + ':' + i.res + ':' + i.instr.map((x: any) => x.st).join(',')).join(' ; '));
    const ids = sp.ids === 'all' ? Object.keys(r.objs).filter((k) => /^(b8|n|t)/.test(k) || /Eclipse|Lee|Peak|Teemo/.test(r.objs[k].name)) : sp.ids || ['b8']; L('  objs', ids.map((id: string) => { const o = r.objs[id]; return o ? id + '=' + [o.name, o.zone, o.loc, 'm' + o.m, 'd' + o.dmg, o.ex ? 'EX' : '', o.st ? 'ST' : '', o.bu ? 'BU' : '', 'c' + o.ctrl, 'g' + (o.gen || 0), o.on ? 'on' + o.on : ''].join('/') : id + '=none'; }).join(' '));
  }
});
