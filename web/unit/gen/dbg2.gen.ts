import { it } from 'vitest';
import { writeFileSync } from 'fs';
import { analyze } from '../../src/render/html/chainReport';
import { genCs } from '../../src/domain/chain/genScenarios';
import S2 from '../../src/domain/chain/scenarios/sc_2.json';
it('d', () => { const s: any = (S2 as any[]).find((x) => x.id === process.env.ID); const r: any = analyze(genCs(s.cs) as any);
  writeFileSync('/tmp/syn/dbg2.txt', r.rows.map((x: any) => x[0] + ' | ' + String(x[1]).replace(/<[^>]+>/g, '')).join('\n')); });
