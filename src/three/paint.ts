import * as THREE from 'three';
import { MEMBER_COUNT } from '../engineering/geometry';
import { PART_COUNT, type BridgeData } from './bridgeData';

/** Google "turbo" colormap — close to the jet-style palette of the supplied FEA figures. */
export function turbo(t: number): [number, number, number] {
  const x = Math.min(1, Math.max(0, t));
  const r = 0.13572138 + x * (4.6153926 + x * (-42.66032258 + x * (132.13108234 + x * (-152.94239396 + x * 59.28637943))));
  const g = 0.09140261 + x * (2.19418839 + x * (4.84296658 + x * (-14.18503333 + x * (4.27729857 + x * 2.82956604))));
  const b = 0.1066733 + x * (12.64194608 + x * (-60.58204836 + x * (110.36276771 + x * (-89.90310912 + x * 27.34824973))));
  return [Math.min(1, Math.max(0, r)), Math.min(1, Math.max(0, g)), Math.min(1, Math.max(0, b))];
}

const lin = (c: number) => Math.pow(c, 2.2);

export const DEFAULT_PART_COLORS = ['#ff7a1a', '#3ad0ff', '#e9eef6', '#ffd23f', '#4ade80', '#ff4d5e'];

export type PaintMode = 'plain' | 'part' | 'stress';

export interface PaintOpts {
  mode: PaintMode;
  partColors?: string[];
  /** utilisation 0..1 per truss member (length MEMBER_COUNT) */
  util?: number[];
  /** utilisation of cross members */
  crossUtil?: number;
}

export function paint(d: BridgeData, attr: THREE.BufferAttribute, o: PaintOpts) {
  const arr = attr.array as Float32Array;
  if (o.mode === 'plain') {
    arr.fill(1);
  } else if (o.mode === 'part') {
    const cols = (o.partColors ?? DEFAULT_PART_COLORS).slice(0, PART_COUNT).map((h) => new THREE.Color(h));
    for (let i = 0; i < d.count; i++) {
      const c = cols[d.cls[i]];
      arr[3 * i] = c.r;
      arr[3 * i + 1] = c.g;
      arr[3 * i + 2] = c.b;
    }
  } else {
    const util = o.util ?? new Array(MEMBER_COUNT).fill(0);
    const cross = o.crossUtil ?? 0.08;
    for (let i = 0; i < d.count; i++) {
      const a = d.memA[i], b = d.memB[i];
      const ua = a < MEMBER_COUNT ? util[a] : cross;
      const ub = b < MEMBER_COUNT ? util[b] : cross;
      const [r, g, bl] = turbo(d.w[i] * ua + (1 - d.w[i]) * ub);
      arr[3 * i] = lin(r);
      arr[3 * i + 1] = lin(g);
      arr[3 * i + 2] = lin(bl);
    }
  }
  attr.needsUpdate = true;
}
