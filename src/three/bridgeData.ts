import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { trussMembers, trussNodes, MEMBER_COUNT } from '../engineering/geometry';

/** 1 scene unit = 10 cm; the span is centred on x = 0, Y is up (see scripts/pipeline). */
export const SCALE = 0.01;
const CX = 125;

/** Node (truss node id) that each cross member follows: pipeline cluster order [0, 20.8 top, 62.5 top, 83.3 rib, …]. */
const CROSS_NODE = [0, 7, 8, 2, 9, 3, 10, 4, 11, 12, 6];

export const PART = { topChord: 0, bottomChord: 1, diagonal: 2, topBeam: 3, bottomBeam: 4, loadRib: 5 } as const;
export const PART_COUNT = 6;

export interface BridgeData {
  /** float32 geometry (position, normal, index) in scene units */
  geometry: THREE.BufferGeometry;
  count: number;
  rest: Float32Array;
  memA: Uint8Array;
  memB: Uint8Array;
  /** blend weight towards member A, 0..1 */
  w: Float32Array;
  cls: Uint8Array;
  /** position (0..1) along member A / B */
  tA: Float32Array;
  tB: Float32Array;
}

const cache = new Map<string, Promise<BridgeData>>();

export function loadBridge(url: string): Promise<BridgeData> {
  let p = cache.get(url);
  if (!p) {
    p = build(url);
    cache.set(url, p);
  }
  return p;
}

async function build(url: string): Promise<BridgeData> {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(url);
  let mesh: THREE.Mesh | null = null;
  gltf.scene.traverse((o) => {
    if (!mesh && (o as THREE.Mesh).isMesh) mesh = o as THREE.Mesh;
  });
  if (!mesh) throw new Error('bridge mesh not found');
  const src = mesh as THREE.Mesh;
  src.updateWorldMatrix(true, false);
  const g = src.geometry;
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const col = g.getAttribute('color');
  const n = pos.count;
  const rest = new Float32Array(n * 3);
  const normals = new Float32Array(n * 3);
  const v = new THREE.Vector3();
  const nm = new THREE.Matrix3().getNormalMatrix(src.matrixWorld);
  const nv = new THREE.Vector3();
  const memA = new Uint8Array(n);
  const memB = new Uint8Array(n);
  const w = new Float32Array(n);
  const cls = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    v.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(src.matrixWorld);
    rest[3 * i] = v.x;
    rest[3 * i + 1] = v.y;
    rest[3 * i + 2] = v.z;
    nv.set(nor.getX(i), nor.getY(i), nor.getZ(i)).applyMatrix3(nm).normalize();
    normals[3 * i] = nv.x;
    normals[3 * i + 1] = nv.y;
    normals[3 * i + 2] = nv.z;
    memA[i] = Math.round(col.getX(i) * 255);
    memB[i] = Math.round(col.getY(i) * 255);
    w[i] = col.getZ(i);
    cls[i] = Math.round(col.getW(i) * 255);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(rest.slice(), 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(g.index!.array as ArrayLike<number>), 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  // parametric position along each vertex's nearest members
  const nodes = trussNodes();
  const members = trussMembers();
  const nx = nodes.map((nd) => (nd.x - CX) * SCALE);
  const ny = nodes.map((nd) => nd.z * SCALE);
  const param = (id: number, x: number, y: number) => {
    if (id >= MEMBER_COUNT) return 0;
    const m = members[id];
    const ax = nx[m.a], ay = ny[m.a], bx = nx[m.b], by = ny[m.b];
    const dx = bx - ax, dy = by - ay;
    return Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  };
  const tA = new Float32Array(n);
  const tB = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    tA[i] = param(memA[i], rest[3 * i], rest[3 * i + 1]);
    tB[i] = param(memB[i], rest[3 * i], rest[3 * i + 1]);
  }
  return { geometry, count: n, rest, memA, memB, w, cls, tA, tB };
}

export interface DeformOpts {
  /** node displacements in mm [ux, uz] from the truss solver */
  u?: Array<[number, number]> | null;
  /** visual exaggeration of the displacement */
  exaggeration?: number;
  /** lateral sway amplitude of the top chords, mm (buckling mode 1) */
  buckle?: number;
  /** 0..1 exploded-view factor */
  explode?: number;
}

/** [dx, dy, dz] per part class when fully exploded (scene units; Y up, Z across the width). Everything lifts clear of the floor. */
const EXPLODE: Array<[number, number, number]> = [
  [0, 0.4, 0.14], // top chord
  [0, 0.07, 0.14], // bottom chord
  [0, 0.2, 0.36], // diagonals
  [0, 0.52, 0], // top beams
  [0, 0.0, 0], // bottom (end) beams
  [0, 0.12, 0], // load ribs
];

export function deform(d: BridgeData, out: Float32Array, o: DeformOpts) {
  const { rest, memA, memB, w, cls, tA, tB, count } = d;
  const u = o.u;
  const ex = o.exaggeration ?? 1;
  const buckle = (o.buckle ?? 0) * SCALE;
  const explode = o.explode ?? 0;
  const memberNodes = trussMembers();
  for (let i = 0; i < count; i++) {
    const i3 = 3 * i;
    let x = rest[i3], y = rest[i3 + 1], z = rest[i3 + 2];
    if (u) {
      const a = memA[i], b = memB[i];
      let ax = 0, ay = 0, bx = 0, by = 0;
      if (a < MEMBER_COUNT) {
        const m = memberNodes[a];
        const t = tA[i];
        ax = u[m.a][0] + (u[m.b][0] - u[m.a][0]) * t;
        ay = u[m.a][1] + (u[m.b][1] - u[m.a][1]) * t;
      } else {
        const nd = CROSS_NODE[a - MEMBER_COUNT];
        ax = u[nd][0];
        ay = u[nd][1];
      }
      if (b < MEMBER_COUNT) {
        const m = memberNodes[b];
        const t = tB[i];
        bx = u[m.a][0] + (u[m.b][0] - u[m.a][0]) * t;
        by = u[m.a][1] + (u[m.b][1] - u[m.a][1]) * t;
      } else {
        const nd = CROSS_NODE[b - MEMBER_COUNT];
        bx = u[nd][0];
        by = u[nd][1];
      }
      const ww = w[i];
      x += (ax * ww + bx * (1 - ww)) * SCALE * ex;
      y += (ay * ww + by * (1 - ww)) * SCALE * ex;
    }
    if (buckle !== 0) {
      const xmm = rest[i3] / SCALE + CX;
      const g = Math.exp(-(((xmm - 108) / 45) ** 2));
      const h = (rest[i3 + 1] / SCALE / 44) ** 2;
      z -= buckle * g * h;
    }
    if (explode > 0) {
      const e = EXPLODE[cls[i]];
      const side = rest[i3 + 2] >= 0 ? 1 : -1;
      x += e[0] * explode;
      y += e[1] * explode;
      z += (e[2] === 0 ? 0 : side * e[2]) * explode;
    }
    out[i3] = x;
    out[i3 + 1] = y;
    out[i3 + 2] = z;
  }
}

const splitCache = new WeakMap<BridgeData, THREE.BufferAttribute>();

/** Index buffer without triangles that join different part classes (they would stretch across the gap in an exploded view). */
export function getSplitIndex(d: BridgeData): THREE.BufferAttribute {
  let a = splitCache.get(d);
  if (!a) {
    const src = d.geometry.index!.array as ArrayLike<number>;
    const keep: number[] = [];
    for (let i = 0; i < src.length; i += 3) {
      const c = d.cls[src[i]];
      if (c === d.cls[src[i + 1]] && c === d.cls[src[i + 2]]) keep.push(src[i], src[i + 1], src[i + 2]);
    }
    a = new THREE.BufferAttribute(new Uint32Array(keep), 1);
    splitCache.set(d, a);
  }
  return a;
}

const halfCache = new Map<string, THREE.BufferAttribute>();

/** Triangles on one side of the fracture line x = `at` (scene units), for the collapse animation. */
export function getHalfIndex(d: BridgeData, side: 'left' | 'right', at = 0.1): THREE.BufferAttribute {
  const key = `${side}@${at}`;
  let byData = halfCache.get(key + String(d.count));
  if (!byData) {
    const src = d.geometry.index!.array as ArrayLike<number>;
    const keep: number[] = [];
    const r = d.rest;
    for (let i = 0; i < src.length; i += 3) {
      const cx = (r[3 * src[i]] + r[3 * src[i + 1]] + r[3 * src[i + 2]]) / 3;
      if ((cx < at) === (side === 'left')) keep.push(src[i], src[i + 1], src[i + 2]);
    }
    byData = new THREE.BufferAttribute(new Uint32Array(keep), 1);
    halfCache.set(key + String(d.count), byData);
  }
  return byData;
}
