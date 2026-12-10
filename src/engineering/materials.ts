import { GEO } from './geometry';

export type MaterialKind = 'polymer' | 'composite' | 'wood' | 'metal';

export interface Material {
  id: string;
  kind: MaterialKind;
  /** Young's modulus, GPa (typical datasheet / FDM XY value) */
  E: number;
  /** tensile strength used for ratio scaling, MPa */
  sigma: number;
  /** density, g/cm³ */
  rho: number;
  /** glass transition (polymers) or practical service limit, °C */
  tg: number;
  /** long-term / short-term capacity ratio (creep resistance, 0–1) — model assumption */
  creep: number;
  /** rough filament / stock price, USD per kg */
  priceKg: number;
  color: string;
  /** printable on a desktop FDM printer */
  fdm: boolean;
}

/** Typical values. Printed parts vary with brand, temperature, flow, orientation: treat as order-of-magnitude. */
export const MATERIALS: Material[] = [
  { id: 'petg', kind: 'polymer', E: 2.0, sigma: 45, rho: 1.27, tg: 80, creep: 0.68, priceKg: 20, color: '#ff7a1a', fdm: true },
  { id: 'pla', kind: 'polymer', E: 3.5, sigma: 55, rho: 1.24, tg: 60, creep: 0.55, priceKg: 18, color: '#3ad0ff', fdm: true },
  { id: 'abs', kind: 'polymer', E: 2.2, sigma: 38, rho: 1.04, tg: 100, creep: 0.64, priceKg: 22, color: '#ffd23f', fdm: true },
  { id: 'pa12', kind: 'polymer', E: 1.5, sigma: 45, rho: 1.01, tg: 50, creep: 0.55, priceKg: 45, color: '#9be564', fdm: true },
  { id: 'pc', kind: 'polymer', E: 2.4, sigma: 60, rho: 1.2, tg: 147, creep: 0.72, priceKg: 40, color: '#c792ea', fdm: true },
  { id: 'petgcf', kind: 'composite', E: 4.5, sigma: 55, rho: 1.3, tg: 80, creep: 0.8, priceKg: 40, color: '#8a94a6', fdm: true },
  { id: 'wood', kind: 'wood', E: 10, sigma: 40, rho: 0.45, tg: 200, creep: 0.6, priceKg: 3, color: '#d9a066', fdm: false },
  { id: 'alu', kind: 'metal', E: 69, sigma: 276, rho: 2.7, tg: 400, creep: 0.95, priceKg: 4, color: '#c9d1dc', fdm: false },
  { id: 'steel', kind: 'metal', E: 210, sigma: 235, rho: 7.85, tg: 700, creep: 1, priceKg: 1.2, color: '#7d8a9c', fdm: false },
  { id: 'cfrp', kind: 'composite', E: 70, sigma: 600, rho: 1.6, tg: 120, creep: 0.95, priceKg: 100, color: '#2b2f38', fdm: false },
];

export const PETG = MATERIALS[0];

export function getMaterial(id: string): Material {
  return MATERIALS.find((m) => m.id === id) ?? PETG;
}

/** Mass of the *same geometry* in another material (scaled from the 50 g print), grams. */
export function massSameGeometryG(m: Material, bracing = false): number {
  const k = m.rho / PETG.rho;
  return (GEO.massPrintedG + (bracing ? GEO.braceMassG : 0)) * k;
}

/**
 * Stiffness / strength retention against temperature (model, not a datasheet):
 * logistic drop centred 10 °C below the glass transition.
 */
export function thermalRetention(tempC: number, m: Material): number {
  if (m.kind === 'metal' || m.kind === 'wood') return tempC > m.tg ? 0.2 : 1;
  return 1 / (1 + Math.exp((tempC - (m.tg - 10)) / 5));
}
