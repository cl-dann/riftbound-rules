/* A golden kimenetek szöveges alakja: esetenként egy fejléc, utána kulcsonként egy sor tömör JSON-nal,
   így egy eltérés a diffben a kulcsnál látszik. */
import { createHash } from 'node:crypto';

export const hash = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 16);

/** one hash line per case: the whole block, then every output key on its own, so a changed case shows which field changed */
export function hashLine(out: Record<string, unknown>) {
  const keys = Object.keys(out).sort();
  return hash(block('', out)) + ' | ' + keys.map((k) => k + ':' + hash(JSON.stringify(out[k])).slice(0, 8)).join(' ');
}

export function block(label: string, out: Record<string, unknown>) {
  const keys = Object.keys(out).sort();
  return '### ' + label + '\n' + keys.map((k) => k + ': ' + JSON.stringify(out[k])).join('\n') + '\n';
}
