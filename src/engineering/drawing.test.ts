import { describe, expect, it } from 'vitest';
import bp from '../data/blueprint.json';
import { buildDxf, parsePath } from './dxf';
import { FEA, ladder } from './capacity';
import { GEO } from './geometry';

describe('drawing data', () => {
  it('outline extents match the STL bounding box', () => {
    expect(bp.front.w).toBeCloseTo(GEO.lengthMm, 0);
    expect(bp.front.h).toBeCloseTo(GEO.heightMm, 0);
    expect(bp.top.h).toBeCloseTo(GEO.widthMm, 1);
    expect(bp.end.w).toBeCloseTo(GEO.widthMm, 1);
  });

  it('parses M/L/Z sub-paths', () => {
    const rings = parsePath('M0,0 L10,0 L10,5Z M1,1 L2,1 L2,2 L1,2Z');
    expect(rings).toHaveLength(2);
    expect(rings[0]).toEqual([[0, 0], [10, 0], [10, 5]]);
    expect(rings[1]).toHaveLength(4);
  });

  it('parses every ring of the real front outline', () => {
    const rings = parsePath(bp.front.d);
    expect(rings.length).toBeGreaterThan(5); // outer contour + the triangular windows
    for (const r of rings) for (const [x, y] of r) expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
  });
});

describe('DXF export', () => {
  const dxf = buildDxf();
  const lines = dxf.split('\n');

  it('is a well-formed R12 file ending in EOF', () => {
    expect(lines[0]).toBe('0');
    expect(lines[1]).toBe('SECTION');
    expect(dxf.trim().endsWith('EOF')).toBe(true);
  });

  it('has balanced POLYLINE / SEQEND records on the five layers', () => {
    const count = (w: string) => lines.filter((l) => l === w).length;
    expect(count('POLYLINE')).toBe(count('SEQEND'));
    expect(count('POLYLINE')).toBeGreaterThan(20);
    for (const layer of ['FRONT', 'TOP', 'LEFT', 'SECTION_A', 'SECTION_B']) expect(lines).toContain(layer);
  });

  it('keeps all vertices inside the expected drawing area (mm, y up)', () => {
    const ys: number[] = [];
    for (let i = 0; i < lines.length - 1; i++) if (lines[i] === '20' && lines[i - 1] !== undefined && /^-?\d/.test(lines[i + 1])) ys.push(parseFloat(lines[i + 1]));
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(-0.5);
    expect(Math.max(...ys)).toBeLessThan(130);
  });
});

describe('PETG capacity ladder', () => {
  it('returns the supplied FEA numbers exactly at 20 °C', () => {
    expect(ladder('petg')).toEqual(FEA.plain);
    expect(ladder('petg', { bracing: true })).toEqual(FEA.braced);
  });

  it('gets weaker when hot and never stronger', () => {
    const hot = ladder('petg', { tempC: 60 });
    expect(hot.short).toBeLessThan(FEA.plain.short);
    expect(hot.linear).toBeLessThan(FEA.plain.linear);
  });
});
