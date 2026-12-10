/* Forgatókönyv résztvevők felmérése és a part.json kiírása (nem része a tesztkörnek). */
import { it } from 'vitest'; import { writeFileSync } from 'fs';
import { genOut } from './out';
import { participants } from '../resztvevok';
import { SCENARIOS } from '../../src/domain/chain/scenarios';
import { HARD_EXAMPLES } from '../../src/domain/chain/hardExamples';
import { genCs } from '../../src/domain/chain/genScenarios';
import g1 from '../../src/domain/chain/scenarios/sc_1.json'; import g2 from '../../src/domain/chain/scenarios/sc_2.json'; import g3 from '../../src/domain/chain/scenarios/sc_3.json';
it('part', () => {
  const lines: string[] = []; const part: Record<string, string[]> = {};
  SCENARIOS.forEach((s) => { const p = participants(s.cs()); lines.push('SC ' + s.id + ' listed=' + s.cards.join('|') + ' part=' + p.join('|') + ' MISSING=' + s.cards.filter((c) => !p.includes(c)).join('|')); });
  HARD_EXAMPLES.forEach((h: any) => { const cs = h.cs(); const p = participants(cs); part[h.id] = p.sort();
    const names = [cs.lg.A, cs.lg.B, ...cs.bd.map((b: any) => b.n), ...cs.steps.map((s: any) => s.n)].filter(Boolean);
    lines.push('HE ' + h.id + ' dropped=' + [...new Set(names)].filter((n) => !p.includes(n)).join('|')); });
  let bad = 0; [...(g1 as any[]), ...(g2 as any[]), ...(g3 as any[])].forEach((x) => { if (!x.cs) return; const p = participants(genCs(x.cs)); if (!p.includes(x.c)) { bad++; lines.push('GEN ' + x.id + ' c=' + x.c + ' part=' + p.join('|')); } });
  lines.push('GENBAD ' + bad);
  writeFileSync(genOut('part.txt'), lines.join('\n'));
  writeFileSync('src/domain/chain/scenarios/part.json', JSON.stringify(part));
});
it('mention', () => {
  const lines: string[] = [];
  HARD_EXAMPLES.forEach((h: any) => { const cs = h.cs(); const p = participants(cs);
    const names = [...new Set([cs.lg.A, cs.lg.B, ...cs.bd.map((b: any) => b.n), ...cs.steps.map((s: any) => s.n)].filter(Boolean))].filter((n: any) => !p.includes(n));
    names.forEach((n: any) => { const short = n.split(',')[0]; const m = (h.q + ' ' + h.a); if (m.includes(n) || m.includes(short)) lines.push(h.id + ' :: ' + n + ' :: Q=' + h.q.slice(0, 250)); }); });
  [...(g1 as any[])].slice(0, 0);
  const x = [...(g1 as any[]), ...(g2 as any[]), ...(g3 as any[])].find((y) => y.id === 'ancient-henge-add-0'); lines.push(JSON.stringify(x).slice(0, 900));
  writeFileSync(genOut('mention.txt'), lines.join('\n'));
});
