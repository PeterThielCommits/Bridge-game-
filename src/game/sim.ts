import { getMaterial, massSameGeometryG, type Material } from '../engineering/materials';
import { ladder, type Ladder } from '../engineering/capacity';
import { loadCase, type LoadCase } from '../three/loadCase';
import { GEO } from '../engineering/geometry';
import type { City } from './cities';

/**
 * Game model. Everything is built on the real model of the 50 g print:
 *  - the bridge is scaled by s in every dimension (span = 0.25 m · s),
 *  - the stress state of the scaled bridge under load F equals the state of the printed
 *    one under F / s² (area ∝ s²), so the capacity ladder of the print is simply multiplied by s²,
 *  - the mass grows with s³ → the square–cube law.
 * Hazards (wind, quake, marching crowd, heat) are simple, documented multipliers.
 */

export interface Build {
  material: string;
  /** scale factor relative to the 270 mm print */
  scale: number;
  bracing: boolean;
}

export const PERSON_KG = 70;
export const SPAN_M = GEO.spanMm / 1000;
/** marching crowd: dynamic amplification of the crowd load */
export const MARCH_FACTOR = 1.35;

/** the gap fixes the scale: the bridge spans it exactly */
export const scaleFor = (c: City) => Math.max(1, c.gapM / SPAN_M);

export function massKg(b: Build): number {
  return (massSameGeometryG(getMaterial(b.material), b.bracing) / 1000) * b.scale ** 3;
}
export function costUsd(b: Build): number {
  return massKg(b) * getMaterial(b.material).priceKg;
}
export const spanM = (b: Build) => SPAN_M * b.scale;
/** deck area, m² (deck width of the print is 54.4 mm) */
export const deckAreaM2 = (b: Build) => spanM(b) * (GEO.widthMm / 1000) * b.scale;

/** quake: dynamic load factor on everything that has mass */
export const quakeFactor = (pga: number) => 1 + 2.5 * pga;
/** wind: knock-down of the capacity (lateral sway of the top chords); top-plane bracing halves it */
export const windKnock = (v: number, bracing: boolean) => 1 - 0.55 * (v / 45) ** 2 * (bracing ? 0.45 : 1);

/** wood and nylon are hygroscopic: they lose strength in humid air */
export const moistureKnock = (materialId: string, humidity: number) =>
  materialId === 'wood' ? 1 - 0.6 * humidity : materialId === 'pa12' ? 1 - 0.35 * humidity : 1;

/** effective lateral excitation: gusts plus a crowd walking in step (Millennium-Bridge effect), m/s of equivalent wind */
export const swayWind = (c: City) => c.hazards.windMs + (c.hazards.march ? 26 : 0);

export interface Demand {
  selfKg: number;
  deadKg: number;
  crowdKg: number;
  payloadKg: number;
  walkerKg: number;
  /** midspan-equivalent total load, kg (with the dynamic factors) */
  totalKg: number;
  quake: number;
  march: number;
}

/** Worst moment of the crossing: the crowd fills the deck while the player is in the middle. */
export function demand(c: City, b: Build, crowdShare = 1): Demand {
  const selfKg = massKg(b) / 2;
  const deadKg = (c.hazards.deadKgPerM * spanM(b)) / 2;
  const march = c.hazards.march ? MARCH_FACTOR : 1;
  // a uniform load W is equivalent to W/2 at midspan
  const crowdKg = ((c.density * PERSON_KG * deckAreaM2(b)) / 2) * crowdShare * march;
  const quake = quakeFactor(c.hazards.pga);
  const totalKg = (selfKg + deadKg + (crowdKg + c.payloadKg + c.walkerKg)) * quake;
  return { selfKg, deadKg, crowdKg, payloadKg: c.payloadKg, walkerKg: c.walkerKg, totalKg, quake, march };
}

export type Cause = 'buckling' | 'self' | 'heat' | 'quake' | 'crowd' | 'wind' | 'dead' | 'moisture';

export interface Evaluation {
  material: Material;
  massKg: number;
  cost: number;
  inBudget: boolean;
  demand: Demand;
  /** capacity ladder of the scaled bridge in real kg (heat and wind included) */
  cap: Ladder;
  /** model-equivalent load on the printed bridge, kg */
  kgModel: number;
  wind: number;
  moisture: number;
  heat: number;
  /** capacity.fail / demand */
  safety: number;
  cross: boolean;
  safe: boolean;
  long: boolean;
  stars: 0 | 1 | 2 | 3;
  cause: Cause | null;
}

export function evaluate(c: City, b: Build): Evaluation {
  const m = getMaterial(b.material);
  const s2 = b.scale ** 2;
  const d = demand(c, b);
  const base = ladder(m, { bracing: b.bracing, tempC: c.hazards.tempC });
  const cool = ladder(m, { bracing: b.bracing, tempC: 20 });
  const heat = cool.fail > 0 ? base.fail / cool.fail : 1;
  const wind = windKnock(swayWind(c), b.bracing);
  const moisture = moistureKnock(b.material, c.hazards.humidity);
  const k = wind * moisture * s2;
  const cap: Ladder = { linear: base.linear * k, fail: base.fail * k, short: base.short * k, long: base.long * k };
  const cost = costUsd(b);
  const inBudget = cost <= c.budget;
  const cross = d.totalKg <= cap.fail;
  const safe = d.totalKg <= cap.short;
  const long = d.totalKg <= cap.long;
  const stars = (cross ? (safe ? (long && inBudget ? 3 : 2) : 1) : 0) as 0 | 1 | 2 | 3;
  return {
    material: m,
    massKg: massKg(b),
    cost,
    inBudget,
    demand: d,
    cap,
    kgModel: d.totalKg / s2,
    wind,
    moisture,
    heat,
    safety: d.totalKg > 0 ? cap.fail / d.totalKg : Infinity,
    cross,
    safe,
    long,
    stars,
    cause: cross ? null : causeOfFailure(c, d, heat, wind, moisture),
  };
}

/** What to blame: the factor with the biggest knock-down; self weight when it carries most of the load. */
export function causeOfFailure(c: City, d: Demand, heat: number, wind: number, moisture = 1): Cause {
  if (heat < 0.6) return 'heat';
  if (moisture < 0.7) return 'moisture';
  if (d.selfKg > 0.5 * d.totalKg / d.quake) return 'self';
  if (c.hazards.pga >= 0.2 && d.quake >= 1.5) return 'quake';
  if (wind < 0.85) return c.hazards.march ? 'crowd' : 'wind';
  if (c.hazards.deadKgPerM > 0 && d.deadKg > 0.25 * d.totalKg / d.quake) return 'dead';
  return 'buckling';
}

/** Equivalent midspan load while the player is at x (0…1 along the span): the crowd gathers around the middle. */
export function crowdShareAt(x: number): number {
  const t = (a: number, b: number, v: number) => Math.min(1, Math.max(0, (v - a) / (b - a)));
  const up = t(0.3, 0.5, x);
  const down = 1 - t(0.62, 0.92, x);
  const k = Math.min(up, down);
  return k * k * (3 - 2 * k);
}

export interface RunState {
  /** midspan-equivalent load, kg real */
  kg: number;
  lc: LoadCase;
  /** load as a share of the failure load, 0…1.2 */
  ratio: number;
  creaking: boolean;
  broken: boolean;
}

/** Load case of the printed-model equivalent while the player is at `x` and `extraKg` are added in the test. */
export function runAt(c: City, b: Build, x: number, extraKg = 0, imperfection = 1): RunState {
  const ev = evaluate(c, b);
  const d = demand(c, b, crowdShareAt(x));
  const peakQuake = Math.min(1, crowdShareAt(x) * 1.1);
  const quake = 1 + (d.quake - 1) * peakQuake;
  const kg = ((d.selfKg + d.deadKg + d.crowdKg + d.payloadKg + d.walkerKg) * quake + extraKg) * 1;
  const s2 = b.scale ** 2;
  const lc = loadCase({ kg: Math.max(kg / s2 / (ev.wind * ev.moisture), 1e-3), xMm: GEO.spanMm / 2, bracing: b.bracing, material: b.material, tempC: c.hazards.tempC });
  const failKg = ev.cap.fail * imperfection;
  return { kg, lc, ratio: Math.min(1.2, kg / failKg), creaking: kg > ev.cap.short, broken: kg > failKg };
}
