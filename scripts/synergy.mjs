#!/usr/bin/env node
// A lapok közötti kapcsolatok (szinergia) gráfja build időben: web/src/generated/synergy.json.
// A kigyűjtés TypeScriptben van (web/src/domain/synergy/features.ts, a Chain elemző mintáival); a Vite runnerImport tölti be,
// így ugyanaz a kód fut itt, a unit tesztekben és (a graph.ts-en át) a böngészőben.
// Bemenet: web/src/generated/cards.json és rules.json (npm run data vagy a pytest állítja elő). Futtatás: cd web && npm run synergy
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..', 'web');
const GEN = join(WEB, 'src', 'generated');
const { runnerImport } = await import(pathToFileURL(join(WEB, 'node_modules', 'vite', 'dist', 'node', 'index.js')).href);
const { module: F } = await runnerImport(join(WEB, 'src', 'domain', 'synergy', 'features.ts'), { configFile: false, root: WEB, logLevel: 'error' });
const cards = JSON.parse(readFileSync(join(GEN, 'cards.json'), 'utf8'));
const rules = JSON.parse(readFileSync(join(GEN, 'rules.json'), 'utf8'));
const data = F.buildGraph(cards, rules);
const out = JSON.stringify(data);
writeFileSync(join(GEN, 'synergy.json'), out);
console.log('synergy.json', out.length, 'bájt, gzip', gzipSync(out, { level: 9 }).length, 'bájt,', data.f.length, 'jellemző');
