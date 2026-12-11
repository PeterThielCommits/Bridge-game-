import { describe, expect, it } from 'vitest';
import { DICT, type Tree } from './index';

/** Strings that are the same in Russian and Kazakh on purpose: names, units, symbols, brand words. */
const SAME_OK = new Set<string>([
  // words that are spelled the same in Kazakh
  'Температура', 'Материал', 'Скриншот', 'Сертификат', 'Масштаб ×{s}', 'Масштаб s', 'деформация ×{n}', 'логарифм.',
  'Нейлон PA12', 'Поликарбонат', 'Алюминий 6061', 'Физика, геометрия', 'Студия, тест', 'Информатика, технология', 'Физика, инженерия',
  // names and brands
  'Bridge Quest', 'Сан-Франциско', 'Telegram', 'Ынтымақтастық үшін', 'Сайт: React, TypeScript, three.js, Vite',
]);

function walk(a: Tree, b: Tree, path: string, out: { path: string; text: string }[]) {
  for (const k of Object.keys(a)) {
    const x = a[k];
    const y = b[k];
    const p = path ? `${path}.${k}` : k;
    if (typeof x === 'string' && typeof y === 'string') {
      const letters = x.replace(/[^\p{L}]/gu, '');
      if (x === y && letters.length >= 8 && !SAME_OK.has(x)) out.push({ path: p, text: x });
    } else if (Array.isArray(x) && Array.isArray(y)) {
      x.forEach((s, i) => {
        const letters = s.replace(/[^\p{L}]/gu, '');
        if (s === y[i] && letters.length >= 8 && !SAME_OK.has(s)) out.push({ path: `${p}[${i}]`, text: s });
      });
    } else if (x && y && typeof x === 'object' && typeof y === 'object') {
      walk(x as Tree, y as Tree, p, out);
    }
  }
}

describe('Kazakh translation', () => {
  it('has no sentence that was simply copied from the Russian text', () => {
    const out: { path: string; text: string }[] = [];
    for (const ns of Object.keys(DICT.ru)) walk(DICT.ru[ns] as Tree, DICT.kk[ns] as Tree, ns, out);
    expect(out, out.map((o) => `${o.path}: ${o.text}`).join('\n')).toEqual([]);
  });
});
