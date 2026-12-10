// Core Rules as short lines, readable and searchable without a shell: src/data/rules.json (one long line) -> tools/review/out/rules.txt
//   103.1 <text>       the rule, exactly one such line per rule
//   103.1+ <text>      continuation of the line above
//   103.1 EX <text>    an example of the rule, 103.1 EX+ its continuation
// Run: node tools/review/rules-txt.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { wrap } from './wrap.mjs';

export const rulesLines = (rules) => rules.flatMap((r) => [
  ...wrap(r.id + ' ' + r.t, r.id + '+ '),
  ...(r.ex || []).flatMap((e) => wrap(r.id + ' EX ' + e, r.id + ' EX+ ')),
]);

/** The number of rules in the text, from the lines alone. */
export const countRules = (text) => text.split('\n').filter((l) => /^\d{3}[^ +]* (?!EX\+? )/.test(l)).length;

/** Writes the file and compares the rule count read back from it with rules.json. */
export function writeRulesTxt(root) {
  const rules = JSON.parse(readFileSync(join(root, 'src/data/rules.json'), 'utf8'));
  const dir = join(root, 'tools/review/out');
  mkdirSync(dir, { recursive: true });
  const file = join(dir, 'rules.txt');
  writeFileSync(file, rulesLines(rules).join('\n') + '\n');
  const count = countRules(readFileSync(file, 'utf8'));
  if (count !== rules.length) throw new Error(`rules.txt has ${count} rules, rules.json has ${rules.length}`);
  return { file, count };
}

if (process.argv[1] === import.meta.filename) {
  const { file, count } = writeRulesTxt(join(import.meta.dirname, '../..'));
  console.log(`${file}: ${count} rules, same as rules.json`);
}
