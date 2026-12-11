import { GEO, trussMembers, trussNodes, type TrussMember, type TrussNode } from './geometry';

/**
 * 2-D pin-jointed truss (direct stiffness method) of ONE side truss.
 * The bridge has two identical trusses, so a total load is shared between them.
 * Units: mm, N, MPa.
 */

/** Joint stiffness calibration: pin-jointed model is 21 % too flexible versus the class FEM (1.638 → 1.35 mm at 15 kg). */
export const JOINT_FACTOR = 1.2133;

export interface NodalLoad {
  node: number;
  /** downward force, N (positive = down) */
  fz: number;
}

export interface TrussResult {
  nodes: TrussNode[];
  members: TrussMember[];
  /** displacements per node [ux, uz] in mm (uz positive up) */
  u: Array<[number, number]>;
  /** axial force per member, N (positive = tension) */
  N: number[];
  /** axial stress per member, MPa */
  sigma: number[];
  maxAbsN: number;
  /** vertical deflection at the central bottom node, mm (positive = down) */
  midDeflectionMm: number;
  reactions: { left: number; right: number };
}

/** Spread a vertical load at x (mm along the span) between the two neighbouring bottom nodes. */
export function distributeLoad(xMm: number, fz: number): NodalLoad[] {
  const x = Math.min(Math.max(xMm, 0), GEO.spanMm);
  const i = Math.min(Math.floor(x / GEO.panelMm), GEO.panels - 1);
  const t = (x - i * GEO.panelMm) / GEO.panelMm;
  return [
    { node: i, fz: fz * (1 - t) },
    { node: i + 1, fz: fz * t },
  ];
}

function solveLinear(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12) throw new Error('singular truss');
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      if (f === 0) continue;
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k];
    x[r] = s / M[r][r];
  }
  return x;
}

export interface SolveOptions {
  /** Young's modulus in MPa (N/mm²); PETG as printed ≈ 1800 */
  E: number;
  /** loads on ONE truss */
  loads: NodalLoad[];
  jointFactor?: number;
  /** multiplies every member area (e.g. scaled bridge) */
  areaScale?: number;
}

export function solveTruss(opts: SolveOptions): TrussResult {
  const nodes = trussNodes();
  const members = trussMembers();
  const n = nodes.length;
  const dof = 2 * n;
  const jf = opts.jointFactor ?? JOINT_FACTOR;
  const as = opts.areaScale ?? 1;
  const K = Array.from({ length: dof }, () => new Array<number>(dof).fill(0));
  const geo = members.map((m) => {
    const a = nodes[m.a];
    const b = nodes[m.b];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const L = Math.hypot(dx, dz);
    return { c: dx / L, s: dz / L, L };
  });
  members.forEach((m, i) => {
    const { c, s, L } = geo[i];
    const k = (opts.E * jf * m.areaMm2 * as) / L;
    const idx = [2 * m.a, 2 * m.a + 1, 2 * m.b, 2 * m.b + 1];
    const kk = [
      [c * c, c * s],
      [c * s, s * s],
    ];
    for (let p = 0; p < 4; p++)
      for (let q = 0; q < 4; q++) {
        const sign = p >> 1 === q >> 1 ? 1 : -1;
        K[idx[p]][idx[q]] += sign * k * kk[p & 1][q & 1];
      }
  });
  const f = new Array<number>(dof).fill(0);
  for (const l of opts.loads) f[2 * l.node + 1] -= l.fz;
  const fixed = new Set([0, 1, 2 * 6 + 1]); // left pin (ux,uz) + right roller (uz)
  const free = Array.from({ length: dof }, (_, i) => i).filter((i) => !fixed.has(i));
  const Kff = free.map((r) => free.map((c) => K[r][c]));
  const uf = solveLinear(Kff, free.map((r) => f[r]));
  const uAll = new Array<number>(dof).fill(0);
  free.forEach((d, i) => (uAll[d] = uf[i]));
  const u: Array<[number, number]> = nodes.map((_, i) => [uAll[2 * i], uAll[2 * i + 1]]);
  const N = members.map((m, i) => {
    const { c, s, L } = geo[i];
    const du = uAll[2 * m.b] - uAll[2 * m.a];
    const dw = uAll[2 * m.b + 1] - uAll[2 * m.a + 1];
    return ((opts.E * jf * m.areaMm2 * as) / L) * (du * c + dw * s);
  });
  const sigma = N.map((v, i) => v / (members[i].areaMm2 * as));
  const total = opts.loads.reduce((a, l) => a + l.fz, 0);
  // reactions from moment equilibrium about the left support
  const mom = opts.loads.reduce((a, l) => a + l.fz * nodes[l.node].x, 0);
  const right = mom / GEO.spanMm;
  return {
    nodes,
    members,
    u,
    N,
    sigma,
    maxAbsN: Math.max(...N.map(Math.abs)),
    midDeflectionMm: -u[3][1],
    reactions: { left: total - right, right },
  };
}

/** Convenience: total load (N) at x (mm) shared between the two trusses (share = fraction on the worse truss, 0.5 = centred). */
export function solveBridge(totalN: number, xMm: number, E: number, share = 0.5, areaScale = 1): TrussResult {
  return solveTruss({ E, loads: distributeLoad(xMm, totalN * share), areaScale });
}

/** Largest member force per newton of total load at x — used to scale capacity with load position. */
export function peakForcePerNewton(xMm: number, share = 0.5): number {
  const r = solveBridge(1, xMm, 1800, share);
  return r.maxAbsN;
}
