import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { GEO, G, trussMembers, trussNodes } from './geometry';
import { solveBridge, distributeLoad } from './truss';
import { ladder, positionFactor, maxSelfSupportingScale, FEA } from './capacity';
import { getMaterial, massSameGeometryG, thermalRetention, MATERIALS } from './materials';
import { chordForceN, diagonalForceN, diagonalLengthMm, eulerN, massG, panelAngleDeg, stressMPa, findleyStrain } from './formulas';

const E_PRINTED = 1800; // MPa — E_eff = 0.9 · 2 GPa

describe('geometry (from the STL)', () => {
  it('has 13 nodes and 23 members, Warren pattern', () => {
    expect(trussNodes()).toHaveLength(13);
    expect(trussMembers()).toHaveLength(23);
  });
  it('panel angle is 60° and diagonal ≈ panel length (equilateral triangles)', () => {
    expect(panelAngleDeg()).toBeCloseTo(60, 0);
    expect(diagonalLengthMm()).toBeCloseTo(41.6, 0);
  });
  it('model mass from volume is 55.7 g', () => {
    expect(massG(GEO.volumeMm3, GEO.rhoGcm3)).toBeCloseTo(55.7, 1);
    expect(GEO.massPrintedG).toBe(50);
  });
  it('agrees with the pipeline analysis.json', () => {
    const a = JSON.parse(readFileSync('public/models/analysis.json', 'utf8'));
    expect(a.bounds.extents[0]).toBeCloseTo(GEO.lengthMm, 1);
    expect(a.bounds.extents[1]).toBeCloseTo(GEO.widthMm, 1);
    expect(a.bounds.extents[2]).toBeCloseTo(GEO.heightMm, 1);
    expect(a.mass_model_g).toBeCloseTo(GEO.massModelG, 1);
    const nodes = trussNodes();
    a.bottom_nodes.forEach(([x]: number[], i: number) => expect(x).toBeCloseTo(nodes[i].x, 3));
    a.top_nodes.forEach(([x]: number[], k: number) => expect(x).toBeCloseTo(nodes[7 + k].x, 3));
    expect(a.members).toHaveLength(23);
  });
});

describe('truss solver reproduces the class presentation numbers (15 kg at midspan)', () => {
  const F = 15 * G;
  const r = solveBridge(F, 125, E_PRINTED);
  it('diagonal force ≈ 42.5 N', () => {
    const d = r.N[11];
    expect(Math.abs(d)).toBeGreaterThan(41.5);
    expect(Math.abs(d)).toBeLessThan(43.5);
    expect(Math.abs(d)).toBeCloseTo(diagonalForceN(F), 0);
  });
  it('top chord force ≈ 128 N (compression) and σ ≈ 6.6 MPa', () => {
    const topMax = Math.min(...r.N.slice(6, 11));
    expect(-topMax).toBeGreaterThan(126);
    expect(-topMax).toBeLessThan(130);
    expect(chordForceN(F)).toBeCloseTo(-topMax, 0);
    expect(stressMPa(-topMax, GEO.sections.topChord.areaMm2)).toBeCloseTo(6.6, 1);
  });
  it('mid deflection is calibrated to the FEM value 1.35 mm', () => {
    expect(r.midDeflectionMm).toBeGreaterThan(1.32);
    expect(r.midDeflectionMm).toBeLessThan(1.38);
  });
  it('bottom chord is in tension, equilibrium holds', () => {
    expect(r.N.slice(0, 6).every((v) => v > 0)).toBe(true);
    expect(r.reactions.left + r.reactions.right).toBeCloseTo(F / 2, 6);
  });
  it('FEA peak at 500 N is ≈ 1.4× the nominal chord stress', () => {
    const s = solveBridge(FEA.loadN, 125, E_PRINTED);
    const nominal = Math.max(...s.sigma.map(Math.abs));
    expect(FEA.sigmaPeak500N / nominal).toBeGreaterThan(1.3);
    expect(FEA.sigmaPeak500N / nominal).toBeLessThan(1.6);
  });
  it('distributes an off-node load between neighbours', () => {
    const l = distributeLoad(62.5, 100);
    expect(l[0].fz + l[1].fz).toBeCloseTo(100, 9);
    expect(l[0].node).toBe(1);
    expect(l[0].fz).toBeCloseTo(l[1].fz, 6);
  });
});

describe('capacity ladder', () => {
  it('reproduces the FEA numbers for PETG (rounded)', () => {
    const p = ladder('petg');
    expect([p.linear, p.fail, p.short, p.long].map(Math.round)).toEqual([61, 49, 22, 15]);
    const b = ladder('petg', { bracing: true });
    expect([b.linear, b.fail, b.short, b.long].map(Math.round)).toEqual([97, 63, 30, 20]);
  });
  it('bracing helps and stiffer materials carry more', () => {
    expect(ladder('petg', { bracing: true }).short).toBeGreaterThan(ladder('petg').short);
    expect(ladder('steel').fail).toBeGreaterThan(ladder('petg').fail);
    expect(ladder('pa12').linear).toBeLessThan(ladder('petg').linear);
  });
  it('heat weakens PETG strongly near the glass transition', () => {
    expect(thermalRetention(20, getMaterial('petg'))).toBeGreaterThan(0.95);
    expect(thermalRetention(80, getMaterial('petg'))).toBeLessThan(0.15);
    expect(ladder('petg', { tempC: 70 }).short).toBeLessThan(ladder('petg').short * 0.55);
  });
  it('position factor: centre = 1, edge load halves capacity, near support is stronger', () => {
    expect(positionFactor(125, 0.5)).toBeCloseTo(1, 6);
    expect(positionFactor(125, 1)).toBeCloseTo(0.5, 2);
    expect(positionFactor(30, 0.5)).toBeGreaterThan(1.5);
  });
  it('same geometry masses scale with density', () => {
    expect(massSameGeometryG(getMaterial('petg'))).toBeCloseTo(50, 6);
    expect(massSameGeometryG(getMaterial('alu'))).toBeGreaterThan(100);
    expect(massSameGeometryG(getMaterial('petg'), true)).toBeCloseTo(53.7, 6);
  });
  it('every material has sane properties', () => {
    for (const m of MATERIALS) {
      expect(m.E).toBeGreaterThan(0);
      expect(m.creep).toBeGreaterThan(0);
      expect(m.creep).toBeLessThanOrEqual(1);
    }
  });
  it('square–cube law limits the self-supporting scale', () => {
    const s = maxSelfSupportingScale(22, 50, 1);
    expect(s).toBeGreaterThan(100);
    expect(maxSelfSupportingScale(22, 50, 4)).toBeCloseTo(s / 4, 6);
  });
});

describe('formulas', () => {
  it('Euler load of a 4.4×4.4 mm chord (K=0.78, L=41.67 mm) is in the FEA range', () => {
    const I = (4.4 * 4.4 ** 3) / 12;
    const pcr = eulerN(E_PRINTED, I, GEO.panelMm, 0.78);
    expect(pcr / 0.868).toBeGreaterThan(560); // total load at which the chord reaches Euler
    expect(pcr / 0.868).toBeLessThan(640); // FEA: 600 N
  });
  it('creep strain grows with time', () => {
    expect(findleyStrain(0.01, 0.002, 0.2, 1000)).toBeGreaterThan(findleyStrain(0.01, 0.002, 0.2, 1));
  });
});
