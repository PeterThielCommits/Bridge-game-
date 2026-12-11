import { G, GEO } from './geometry';
import { PETG, getMaterial, massSameGeometryG, thermalRetention, type Material } from './materials';
import { peakForcePerNewton } from './truss';

/**
 * Capacity ladder at midspan. For PETG these are the numbers of the supplied FEA study
 * (E_eff = 1.8 GPa, i.e. the real 50 g print); other materials are *scaled estimates*.
 *
 *  linear   — linear buckling load factor × 500 N (lateral sway of the top chords)
 *  fail     — failure with 0.5–2 mm geometric imperfections = min(0.8·linear, strength limit)
 *  short    — safe for short-term loading
 *  long     — safe for sustained loading (creep)
 */
export interface Ladder {
  linear: number;
  fail: number;
  short: number;
  long: number;
}

export const FEA = {
  plain: { linear: 61, fail: 49, short: 22, long: 15 } as Ladder,
  braced: { linear: 97, fail: 63, short: 30, long: 20 } as Ladder,
  /** peak von Mises at 500 N from the stress figure, MPa */
  sigmaPeak500N: 32,
  loadN: 500,
  imperfectionKnockdown: 0.8,
  braceMassG: GEO.braceMassG,
};

/** strength-limited failure load of the PETG print (identical with and without bracing) */
const P_STR_PETG = FEA.braced.fail; // 63 kg  ⇔  σ_peak ≈ 40.7 MPa

export interface LadderOptions {
  bracing?: boolean;
  /** temperature of use, °C (default 20) */
  tempC?: number;
}

export function ladder(material: Material | string, opts: LadderOptions = {}): Ladder {
  const m = typeof material === 'string' ? getMaterial(material) : material;
  const braced = !!opts.bracing;
  const base = braced ? FEA.braced : FEA.plain;
  const heat = thermalRetention(opts.tempC ?? 20, m) / thermalRetention(20, m);
  if (m.id === PETG.id) {
    // the printed material itself: the FEA numbers as supplied (only temperature scales them)
    return { linear: base.linear * heat, fail: base.fail * heat, short: base.short * heat, long: base.long * heat };
  }
  const linear = base.linear * (m.E / PETG.E) * heat;
  const strength = P_STR_PETG * (m.sigma / PETG.sigma) * heat;
  const fail = Math.min(FEA.imperfectionKnockdown * linear, strength);
  const shortRatio = base.short / base.fail;
  const short = fail * shortRatio;
  const long = short * m.creep;
  return { linear, fail, short, long };
}

export function ladderPetgFea(bracing: boolean): Ladder {
  return bracing ? FEA.braced : FEA.plain;
}

/** Strength-to-weight: how many times its own weight the bridge safely carries (short-term). */
export function loadToWeight(l: Ladder, massG: number): number {
  return (l.short * 1000) / massG;
}

export function ladderWithMass(material: Material | string, opts: LadderOptions = {}) {
  const m = typeof material === 'string' ? getMaterial(material) : material;
  const l = ladder(m, opts);
  const massG = massSameGeometryG(m, opts.bracing);
  return { ladder: l, massG, ratioShort: loadToWeight(l, massG), ratioFail: (l.fail * 1000) / massG };
}

/**
 * How the central capacity changes with load position and eccentricity.
 * Value > 1 means the bridge can carry more than at midspan, < 1 less.
 * `share` is the fraction of the load carried by the more loaded truss (0.5 centred, 1.0 at the very edge).
 */
export function positionFactor(xMm: number, share = 0.5): number {
  const centre = peakForcePerNewton(GEO.spanMm / 2, 0.5);
  const here = peakForcePerNewton(xMm, share);
  return Math.min(centre / Math.max(here, 1e-9), 6);
}

/** Square-cube law: scaling every dimension by s. */
export function squareCube(s: number) {
  return { length: s, area: s * s, mass: s ** 3, capacity: s * s, selfLoadRatio: s };
}

/**
 * Largest scale at which the bridge still carries its own weight with the given safety factor,
 * ignoring everything else (self-weight acts as an equivalent midspan point load of W/2).
 * @param capacityKg capacity at s = 1 (kg), @param massG mass at s = 1 (g)
 */
export function maxSelfSupportingScale(capacityKg: number, massG: number, safety = 1): number {
  const w = (massG / 1000) * 0.5; // kg equivalent at s = 1
  return capacityKg / (w * safety);
}

export const kgToN = (kg: number) => kg * G;
export const nToKg = (n: number) => n / G;
