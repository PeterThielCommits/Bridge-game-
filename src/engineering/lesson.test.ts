import { describe, expect, it } from 'vitest';
import { DICT, LANGS, type Tree } from '../i18n';
import { QUIZ_OK, variantMass, worksheetAnswers } from './lesson';

const teach = (l: 'ru' | 'en' | 'kk') => DICT[l].teach as Tree;
const at = (t: Tree, ...path: string[]) => path.reduce<unknown>((c, k) => (c as Tree)[k], t);

describe('worksheet answers', () => {
  it('reproduce the numbers of the class video at 15 kg', () => {
    const a = worksheetAnswers(15);
    expect(a.F).toBeCloseTo(147.15, 2);
    expect(a.R).toBeCloseTo(36.8, 1);
    expect(a.N).toBeCloseTo(42.5, 1);
    expect(a.M).toBeCloseTo(9.2, 1); // N·m
    expect(a.S).toBeCloseTo(127.7, 0); // N, chord force
    expect(a.sigma).toBeCloseTo(6.6, 1); // MPa, 19.36 mm² top chord
    expect(a.delta).toBeCloseTo(1.35, 2); // mm, FEM slope 0.09 mm/kg
  });

  it('scale linearly with the load', () => {
    const a = worksheetAnswers(10);
    const b = worksheetAnswers(20);
    for (const k of ['F', 'R', 'N', 'M', 'S', 'sigma', 'delta'] as const) expect(b[k]).toBeCloseTo(2 * a[k], 9);
  });

  it('variants give 25 distinct loads between 6 and 30 kg and are repeatable', () => {
    const loads = Array.from({ length: 25 }, (_, i) => variantMass(i + 1));
    expect(new Set(loads).size).toBe(25);
    expect(Math.min(...loads)).toBe(6);
    expect(Math.max(...loads)).toBe(30);
    expect(variantMass(7)).toBe(variantMass(7));
    expect(variantMass(26)).toBe(variantMass(1)); // period of 25
  });
});

describe('quiz', () => {
  it('has 10 questions, each with 4 options in every language and a valid key', () => {
    expect(QUIZ_OK).toHaveLength(10);
    for (const l of LANGS.map((x) => x.id)) {
      for (let i = 1; i <= 10; i++) {
        const q = at(teach(l), 'quiz', 'items', `q${i}`) as { q: string; o: string[]; why: string };
        expect(q.q.length, `${l} q${i} text`).toBeGreaterThan(5);
        expect(q.o, `${l} q${i} options`).toHaveLength(4);
        expect(q.why.length, `${l} q${i} explanation`).toBeGreaterThan(5);
        expect(QUIZ_OK[i - 1]).toBeGreaterThanOrEqual(0);
        expect(QUIZ_OK[i - 1]).toBeLessThan(4);
      }
    }
  });

  it('does not always put the right answer in the same slot', () => {
    expect(new Set(QUIZ_OK).size).toBeGreaterThanOrEqual(4);
  });

  it('key lines of the worksheet and the tasks have the same count in every language', () => {
    const counts = LANGS.map((x) => [
      (at(teach(x.id), 'sheets', 'tasks') as string[]).length,
      (at(teach(x.id), 'sheets', 'keyLines') as string[]).length,
      (at(teach(x.id), 'glossary', 'terms') as string[]).length,
      (at(teach(x.id), 'glossary', 'defs') as string[]).length,
    ]);
    for (const c of counts) expect(c).toEqual(counts[0]);
    expect(counts[0][2]).toBe(counts[0][3]); // a definition for every term
  });
});
