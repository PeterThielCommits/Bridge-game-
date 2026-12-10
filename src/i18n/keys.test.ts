import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DICT, type Lang, type Tree } from './index';

/** `t()` accepts any string, so TypeScript cannot catch a typo in a key. This test does: every literal key used in the source must exist in all three languages. */

const SRC = join(__dirname, '..');
const LANGS: Lang[] = ['ru', 'en', 'kk'];

function walk(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(f) && !/\.test\.ts$/.test(f) && !p.includes(join('i18n', 'ns'))) out.push(p);
  }
  return out;
}

function node(lang: Lang, path: string): string | string[] | Tree | undefined {
  const [first, ...rest] = path.split('.');
  let cur: unknown = DICT[lang][first];
  for (const k of rest) cur = (cur as Tree | undefined)?.[k];
  return cur as string | string[] | Tree | undefined;
}

interface Use {
  file: string;
  key: string;
  dynamic: boolean;
  list: boolean;
}

function collect(): Use[] {
  const uses: Use[] = [];
  const re = /\b(t|list)\(\s*(['"`])((?:(?!\2)[^\\\n])*)\2/g;
  for (const file of walk(SRC)) {
    const text = readFileSync(file, 'utf8');
    if (!/useT|translate|translateList/.test(text)) continue;
    for (const m of text.matchAll(re)) {
      const key = m[3];
      if (!/^[A-Za-z][\w-]*(\.[\w$\-{}.]+)+$/.test(key)) continue;
      const dynamic = key.includes('${');
      uses.push({ file: file.slice(SRC.length + 1), key: dynamic ? key.slice(0, key.indexOf('${')).replace(/\.$/, '') : key, dynamic, list: m[1] === 'list' });
    }
  }
  return uses;
}

describe('i18n keys', () => {
  const uses = collect();

  it('finds the keys used in the source', () => {
    expect(uses.length).toBeGreaterThan(200);
  });

  it('every literal key exists in ru, en and kk', () => {
    const missing: string[] = [];
    for (const u of uses) {
      for (const l of LANGS) {
        const v = node(l, u.key);
        const ok = u.dynamic ? v !== undefined && typeof v === 'object' && !Array.isArray(v) : u.list ? Array.isArray(v) : typeof v === 'string';
        if (!ok) missing.push(`${l}: ${u.key}${u.dynamic ? '.*' : ''}  (${u.file})`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('en and kk have exactly the keys of ru, and no missing translations', () => {
    const bad: string[] = [];
    const walkTree = (a: Tree, b: Tree, path: string, lang: Lang) => {
      for (const k of Object.keys(a)) {
        const x = a[k];
        const y = b?.[k];
        if (y === undefined) bad.push(`${lang} lacks ${path}${k}`);
        else if (typeof x === 'string') {
          if (typeof y !== 'string' || (!y.trim() && x.trim())) bad.push(`${lang} empty ${path}${k}`); // a suffix may be empty in every language
        } else if (Array.isArray(x)) {
          if (!Array.isArray(y) || y.length !== x.length) bad.push(`${lang} list length ${path}${k}`);
        } else walkTree(x, y as Tree, `${path}${k}.`, lang);
      }
    };
    for (const name of Object.keys(DICT.ru)) {
      if (name === 'common') continue; // merged into the root as well
      for (const l of ['en', 'kk'] as Lang[]) walkTree(DICT.ru[name], DICT[l][name], `${name}.`, l);
    }
    expect(bad).toEqual([]);
  });

  it('placeholders {n} are the same in every language', () => {
    const bad: string[] = [];
    const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',');
    const walkTree = (a: Tree, b: Tree, c: Tree, path: string) => {
      for (const k of Object.keys(a)) {
        const x = a[k], y = b?.[k], z = c?.[k];
        if (typeof x === 'string' && typeof y === 'string' && typeof z === 'string') {
          if (ph(x) !== ph(y) || ph(x) !== ph(z)) bad.push(`${path}${k}: ${ph(x)} | ${ph(y)} | ${ph(z)}`);
        } else if (x && typeof x === 'object' && !Array.isArray(x)) walkTree(x, y as Tree, z as Tree, `${path}${k}.`);
      }
    };
    for (const name of Object.keys(DICT.ru)) if (name !== 'common') walkTree(DICT.ru[name], DICT.en[name], DICT.kk[name], `${name}.`);
    expect(bad).toEqual([]);
  });
});
