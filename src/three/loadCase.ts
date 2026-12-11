import { solveBridge, type TrussResult } from '../engineering/truss';
import { ladder, positionFactor, kgToN, type Ladder } from '../engineering/capacity';
import { getMaterial, thermalRetention } from '../engineering/materials';

/** Peak local stress / nominal member stress: FEA peak 32 MPa vs pin-jointed 22.4 MPa at 500 N. */
export const KT = 1.43;
/** Printed parts are ≈10 % softer than the datasheet modulus (50 g print instead of 55.7 g). */
export const PRINT_E_FACTOR = 0.9;

export type Status = 'none' | 'safe' | 'caution' | 'fail';

export interface LoadCaseInput {
  kg: number;
  /** position along the span, mm (0…250) */
  xMm: number;
  bracing: boolean;
  material?: string;
  /** share of the load carried by the more loaded truss (0.5 = on the centre line, 1 = on an edge) */
  share?: number;
  /** service temperature, °C (default 20) */
  tempC?: number;
  /** all dimensions scaled by s (area ∝ s²) — only the stiffness part is used here */
  areaScale?: number;
}

export interface LoadCase {
  res: TrussResult;
  /** largest downward deflection of the bottom chord, mm */
  maxDeflMm: number;
  /** largest member stress (pin-jointed), MPa */
  sigmaNom: number;
  /** sigmaNom × Kt, MPa */
  sigmaPeak: number;
  /** capacity ladder at this load position, kg */
  cap: Ladder;
  /** capacity relative to midspan */
  pf: number;
  status: Status;
  /** utilisation per member, 0…1.2 (1 = failure load) */
  util: number[];
  /** lateral sway of the top chords, mm */
  buckleMm: number;
}

export const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function loadCase(o: LoadCaseInput): LoadCase {
  const m = getMaterial(o.material ?? 'petg');
  const share = o.share ?? 0.5;
  const heat = Math.max(0.05, thermalRetention(o.tempC ?? 20, m) / thermalRetention(20, m));
  const E = m.E * 1000 * (m.fdm ? PRINT_E_FACTOR : 1) * Math.min(1, heat);
  const res = solveBridge(kgToN(Math.max(o.kg, 1e-6)), o.xMm, E, share, o.areaScale ?? 1);
  const base = ladder(m, { bracing: o.bracing, tempC: o.tempC });
  const pf = positionFactor(o.xMm, share);
  const cap: Ladder = { linear: base.linear * pf, fail: base.fail * pf, short: base.short * pf, long: base.long * pf };
  let maxDeflMm = 0;
  for (let i = 0; i <= 6; i++) maxDeflMm = Math.max(maxDeflMm, -res.u[i][1]);
  const sigmaNom = Math.max(...res.sigma.map(Math.abs));
  const status: Status = o.kg <= 0 ? 'none' : o.kg <= cap.short ? 'safe' : o.kg <= cap.fail ? 'caution' : 'fail';
  const k = Math.min(1.2, o.kg / cap.fail);
  const util = res.N.map((n) => (Math.abs(n) / res.maxAbsN) * k);
  const buckleMm = 14 * smoothstep(0.55, 1.0, o.kg / cap.linear);
  return { res, maxDeflMm, sigmaNom, sigmaPeak: sigmaNom * KT, cap, pf, status, util, buckleMm };
}
