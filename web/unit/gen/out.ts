/* Working files of the generators (statistics, debug output, probe input): tools/review/out/gen, not versioned. */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const DIR = join(import.meta.dirname, '../../../tools/review/out/gen');

export function genOut(name: string): string {
  mkdirSync(DIR, { recursive: true });
  return join(DIR, name);
}
