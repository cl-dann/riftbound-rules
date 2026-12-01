import { it } from 'vitest';
import { writeFileSync } from 'fs';
import { HARD_EXAMPLES } from '../../src/domain/chain/hardExamples';
it('hx', () => { const m: Record<string, string[]> = {};
  HARD_EXAMPLES.forEach((e) => { const cs: any = e.cs(); const ns = new Set<string>([cs.lg.A, cs.lg.B, ...cs.bd.map((b: any) => b.n), ...cs.steps.map((s: any) => s.n)].filter(Boolean)); ns.forEach((n) => (m[n] = [...(m[n] || []), e.id])); });
  writeFileSync('/tmp/syn/hx.json', JSON.stringify(m)); });
