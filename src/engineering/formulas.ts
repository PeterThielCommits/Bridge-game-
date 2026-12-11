import { G, GEO } from './geometry';

/** Language-neutral LaTeX for the Lab page (labels are translated in i18n). */
export const TEX = {
  mass: String.raw`m = \rho \, V`,
  angle: String.raw`\tan\theta = \frac{h}{P/2}`,
  diagonal: String.raw`L_d = \sqrt{(P/2)^2 + h^2}`,
  weight: String.raw`F = m\,g`,
  reaction: String.raw`R = \frac{F}{4}`,
  diagForce: String.raw`N_d = \frac{R}{\sin\theta}`,
  moment: String.raw`M = \frac{F\,L}{4}`,
  chordForce: String.raw`S = \frac{M}{2\,h}`,
  stress: String.raw`\sigma = \frac{N}{A}`,
  vonMises: String.raw`\sigma_v = \sqrt{\sigma^2 + 3\tau^2}`,
  euler: String.raw`P_{cr} = \frac{\pi^2 E I}{(K\,L)^2}`,
  inertia: String.raw`I = \frac{h\,b^3}{12}`,
  deflection: String.raw`\delta = \frac{F\,L^3}{48\,E\,I}`,
  findley: String.raw`\varepsilon(t) = \varepsilon_0 + m\,t^{\,n}`,
  safety: String.raw`n = \frac{F_{\text{fail}}}{F_{\text{work}}}`,
  squareCube: String.raw`m \propto s^3,\quad F_{cap} \propto s^2`,
  specific: String.raw`\frac{\sigma}{\rho}\quad\text{or}\quad \frac{F_{safe}}{m\,g}`,
  thermal: String.raw`E(T) \approx \frac{E_{20}}{1 + e^{(T - T_g + 10)/5}}`,
} as const;

export const massG = (volumeMm3: number, rhoGcm3: number) => (volumeMm3 / 1000) * rhoGcm3;

export function panelAngleDeg(hMm = GEO.clearHeightMm, panelMm = GEO.panelMm): number {
  return (Math.atan(hMm / (panelMm / 2)) * 180) / Math.PI;
}
export const diagonalLengthMm = (hMm = GEO.clearHeightMm, panelMm = GEO.panelMm) => Math.hypot(panelMm / 2, hMm);

export const weightN = (kg: number) => kg * G;
/** reaction at one support of one truss, N (two trusses × two supports) */
export const reactionN = (totalN: number) => totalN / 4;
export const diagonalForceN = (totalN: number, thetaDeg = GEO.angleDeg) => reactionN(totalN) / Math.sin((thetaDeg * Math.PI) / 180);
export const momentNmm = (totalN: number, spanMm = GEO.spanMm) => (totalN * spanMm) / 4;
export const chordForceN = (totalN: number, hMm = GEO.clearHeightMm, spanMm = GEO.spanMm) => momentNmm(totalN, spanMm) / (2 * hMm);
export const stressMPa = (forceN: number, areaMm2: number) => forceN / areaMm2;

export const inertiaMm4 = (bMm: number, hMm: number) => (hMm * bMm ** 3) / 12;
export const eulerN = (EMPa: number, IMm4: number, LMm: number, K = 1) => (Math.PI ** 2 * EMPa * IMm4) / (K * LMm) ** 2;
export const beamDeflectionMm = (F: number, LMm: number, EMPa: number, IMm4: number) => (F * LMm ** 3) / (48 * EMPa * IMm4);

/** Findley power-law creep strain: ε(t) = ε0 + m·t^n, t in hours */
export const findleyStrain = (eps0: number, m: number, n: number, tHours: number) => eps0 + m * Math.pow(Math.max(tHours, 0), n);

export const safetyFactor = (capacity: number, work: number) => (work > 0 ? capacity / work : Infinity);

/** Linear interpolation helper for charts */
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
