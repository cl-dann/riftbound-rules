/* The repository scripts outside the site: the review export helpers (tools/review) and the dependency check of verify (scripts/check-deps.mjs). */
import { describe, expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WIDTH, wrap } from '../../tools/review/wrap.mjs';
import { countRules, rulesLines } from '../../tools/review/rules-txt.mjs';
import { depProblems } from '../../scripts/check-deps.mjs';

type Rule = { id: string; t: string; ex?: string[] };
const RULES: Rule[] = JSON.parse(readFileSync(new URL('../../src/data/rules.json', import.meta.url), 'utf8'));

describe('rules.txt', () => {
  const lines = rulesLines(RULES);
  it('one numbered line per rule, the count read back equals rules.json', () => {
    expect(countRules(lines.join('\n'))).toBe(RULES.length);
  });
  it('short lines, and the text and the examples come back unchanged', () => {
    expect(Math.max(...lines.map((l: string) => l.length))).toBeLessThanOrEqual(WIDTH);
    const text = new Map<string, string>(); const ex = new Map<string, string[]>();
    for (const l of lines) {
      const m = /^(\S+?)(\+| EX\+| EX)? (.*)$/.exec(l)!;
      const [, id, kind, t] = m;
      if (!kind) text.set(id, t);
      else if (kind === '+') text.set(id, text.get(id) + ' ' + t);
      else if (kind === ' EX') ex.set(id, [...(ex.get(id) || []), t]);
      else { const a = ex.get(id)!; a[a.length - 1] += ' ' + t; }
    }
    const sp = (s: string) => s.replace(/\s+/g, ' ').trim();
    for (const r of RULES) {
      expect(text.get(r.id)).toBe(sp(r.t));
      expect(ex.get(r.id) || []).toEqual((r.ex || []).map(sp));
    }
  });
});

describe('wrap', () => {
  it('breaks at spaces, continuation lines get the prefix, a single long word stays whole', () => {
    const long = Array.from({ length: 100 }, (_, i) => 'word' + i).join(' ');
    const out = wrap(long, '  ');
    expect(out.length).toBeGreaterThan(1);
    expect(out.every((l: string) => l.length <= WIDTH)).toBe(true);
    expect(out.slice(1).every((l: string) => l.startsWith('  '))).toBe(true);
    expect(out.map((l: string) => l.trim()).join(' ')).toBe(long);
    expect(wrap('x'.repeat(WIDTH + 10))).toEqual(['x'.repeat(WIDTH + 10)]);
  });
});

describe('check-deps', () => {
  const lock = (v: string) => JSON.stringify({ packages: { '': {}, 'node_modules/a': { version: v, integrity: 'sha-a' } } });
  function project(files: Record<string, string>) {
    const dir = mkdtempSync(join(tmpdir(), 'deps-'));
    for (const [p, t] of Object.entries(files)) { mkdirSync(join(dir, p, '..'), { recursive: true }); writeFileSync(join(dir, p), t); }
    return dir;
  }
  const cases: [string, Record<string, string>, RegExp | null][] = [
    ['matching install', { 'package-lock.json': lock('1.0.0'), 'node_modules/.package-lock.json': lock('1.0.0'), 'node_modules/a/package.json': '{"version":"1.0.0"}' }, null],
    ['missing lockfile', { 'node_modules/.package-lock.json': lock('1.0.0') }, /^package-lock\.json is missing or unreadable: restore it from git/],
    ['unreadable lockfile', { 'package-lock.json': '{', 'node_modules/.package-lock.json': lock('1.0.0') }, /^package-lock\.json is missing or unreadable/],
    ['missing node_modules', { 'package-lock.json': lock('1.0.0') }, /^node_modules is missing$/],
    ['unreadable hidden lockfile', { 'package-lock.json': lock('1.0.0'), 'node_modules/.package-lock.json': '' }, /^node_modules\/\.package-lock\.json is missing or unreadable/],
    ['other version', { 'package-lock.json': lock('1.0.0'), 'node_modules/.package-lock.json': lock('1.0.0'), 'node_modules/a/package.json': '{"version":"2.0.0"}' }, /installed 2\.0\.0, lockfile has 1\.0\.0/],
  ];
  for (const [name, files, want] of cases) it(name + ': ' + (want ? 'one line, no exception' : 'no problem'), () => {
    const dir = project(files);
    try {
      const got = depProblems(dir);
      if (want) { expect(got).toHaveLength(1); expect(got[0]).toMatch(want); } else expect(got).toEqual([]);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});
