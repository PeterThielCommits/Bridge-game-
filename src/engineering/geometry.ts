/**
 * Geometry and reference data of the printed Warren truss.
 * Everything here is measured from Bridge_truss_55g_PETG.stl (see public/models/analysis.json)
 * or taken from the class presentation video / FEA figures supplied with the project.
 */

export const G = 9.80665; // m/s²

export const GEO = {
  lengthMm: 270,
  widthMm: 54.4,
  heightMm: 44,
  spanMm: 250,
  panels: 6,
  panelMm: 250 / 6,
  clearHeightMm: 36, // between chord inner faces (video: h = 36 mm)
  angleDeg: 60,
  zBottomMm: 3.6, // working points of the diagonals (chord inner faces)
  zTopMm: 39.6,
  volumeMm3: 43866.49,
  rhoGcm3: 1.27,
  massModelG: 55.71, // ρ·V from the STL
  massPrintedG: 50.0, // weighed after printing (under-extrusion ≈ −10 %)
  sections: {
    topChord: { wMm: 4.4, hMm: 4.4, areaMm2: 19.36 },
    bottomChord: { wMm: 4.4, hMm: 3.6, areaMm2: 15.84 },
    diagonal: { wMm: 4.4, hMm: 3.46, areaMm2: 15.22 },
  },
  braceMassG: 3.7, // top-plane bracing proposed in the FEA study
} as const;

export const TEST_SETUP = {
  /** deflection per kilogram at midspan from the class FEM (0.09 mm/kg), mm */
  femDeflectionPerKgMm: 0.09,
  femSigmaAt15kgMPa: 11.2,
  femDeflectionAt15kgMm: 1.35,
  handSigmaAt15kgMPa: 6.6,
  handChordForceAt15kgN: 128,
  handDiagonalForceAt15kgN: 42.5,
  eEffFactor: 0.9, // E_eff = 0.9·E because the print weighs 50 g instead of 55.7 g
};

export type MemberKind = 'bottom_chord' | 'top_chord' | 'diagonal';

export interface TrussNode {
  id: number;
  x: number; // mm from left bottom node
  z: number; // mm
  top: boolean;
}

export interface TrussMember {
  id: number; // matches the id baked into the GLB (0–5 bottom, 6–10 top, 11–22 diagonals)
  kind: MemberKind;
  a: number;
  b: number;
  areaMm2: number;
  /** second moment of area for the weaker axis, mm⁴ */
  iMm4: number;
}

/** 7 bottom nodes (ids 0..6) then 6 top nodes (ids 7..12). */
export function trussNodes(): TrussNode[] {
  const out: TrussNode[] = [];
  for (let i = 0; i <= 6; i++) out.push({ id: i, x: i * GEO.panelMm, z: GEO.zBottomMm, top: false });
  for (let k = 0; k < 6; k++) out.push({ id: 7 + k, x: GEO.panelMm / 2 + k * GEO.panelMm, z: GEO.zTopMm, top: true });
  return out;
}

const I = (w: number, h: number) => (h * w ** 3) / 12; // about the axis giving the smaller stiffness (thickness w)

export function trussMembers(): TrussMember[] {
  const s = GEO.sections;
  const out: TrussMember[] = [];
  for (let i = 0; i < 6; i++)
    out.push({ id: i, kind: 'bottom_chord', a: i, b: i + 1, areaMm2: s.bottomChord.areaMm2, iMm4: I(s.bottomChord.wMm, s.bottomChord.hMm) });
  for (let k = 0; k < 5; k++)
    out.push({ id: 6 + k, kind: 'top_chord', a: 7 + k, b: 8 + k, areaMm2: s.topChord.areaMm2, iMm4: I(s.topChord.wMm, s.topChord.hMm) });
  for (let k = 0; k < 6; k++) {
    out.push({ id: 11 + 2 * k, kind: 'diagonal', a: k, b: 7 + k, areaMm2: s.diagonal.areaMm2, iMm4: I(s.diagonal.hMm, s.diagonal.wMm) });
    out.push({ id: 12 + 2 * k, kind: 'diagonal', a: 7 + k, b: k + 1, areaMm2: s.diagonal.areaMm2, iMm4: I(s.diagonal.hMm, s.diagonal.wMm) });
  }
  return out;
}

export const MEMBER_COUNT = 23;
/** Cross-member ids start after the truss members (pipeline: 23 + cluster index). */
export const CROSS_X_MM = [0, 20.83, 62.5, 83.33, 104.17, 125, 145.83, 166.67, 187.5, 229.17, 250];
