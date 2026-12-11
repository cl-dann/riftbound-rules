// A gyűjtött analyze() bemenetekből (npm run golden:capture) rendezett, ismétlés nélküli unit/golden/cases.json.
import { readFileSync, writeFileSync } from 'node:fs';
const src = process.env.GOLDEN_CAPTURE || 'golden-capture.jsonl';
const lines = [...new Set(readFileSync(src, 'utf8').split('\n').filter(Boolean))].sort();
// Dash characters from card text are written as JSON escapes (the repo's dash check); the parsed value is the same.
const esc = (s) => s.replace(/[\u2010-\u2015\u2212]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
writeFileSync(new URL('./cases.json', import.meta.url), esc('[\n' + lines.join(',\n') + '\n]\n'));
console.log('cases.json:', lines.length, 'eset');
