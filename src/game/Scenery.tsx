import { useMemo } from 'react';
import * as THREE from 'three';
import type { Scenery as Kind } from './cities';

/** Small deterministic random generator: the scenery looks the same on every visit. */
const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

type V3 = [number, number, number];

function Box({ p, s, c, glow = 0, rough = 0.85, ry = 0 }: { p: V3; s: V3; c: string; glow?: number; rough?: number; ry?: number }) {
  return (
    <mesh position={p} rotation-y={ry}>
      <boxGeometry args={s} />
      <meshStandardMaterial color={c} emissive={glow ? c : '#000000'} emissiveIntensity={glow} roughness={rough} />
    </mesh>
  );
}

function Cone({ p, r, h, c, seg = 6, glow = 0 }: { p: V3; r: number; h: number; c: string; seg?: number; glow?: number }) {
  return (
    <mesh position={[p[0], p[1] + h / 2, p[2]]}>
      <coneGeometry args={[r, h, seg]} />
      <meshStandardMaterial color={c} emissive={glow ? c : '#000000'} emissiveIntensity={glow} roughness={0.9} flatShading />
    </mesh>
  );
}

/** Tapered lattice tower made of lines: legs and X-bracing. */
function Lattice({ p, h, base, top, color, levels = 6 }: { p: V3; h: number; base: number; top: number; color: string; levels?: number }) {
  const geo = useMemo(() => {
    const pts: number[] = [];
    const corner = (k: number, i: number): V3 => {
      const t = k / levels;
      const w = (base + (top - base) * t ** 0.8) / 2;
      const sx = i < 2 ? -1 : 1;
      const sz = i % 2 ? -1 : 1;
      return [sx * w, h * t, sz * w];
    };
    const seg = (a: V3, b: V3) => pts.push(...a, ...b);
    for (let k = 0; k < levels; k++) {
      for (let i = 0; i < 4; i++) {
        const j = [1, 3, 0, 2][i];
        seg(corner(k, i), corner(k + 1, i));
        seg(corner(k, i), corner(k + 1, j));
        seg(corner(k + 1, i), corner(k + 1, j));
      }
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  }, [h, base, top, levels]);
  return (
    <lineSegments position={p} geometry={geo}>
      <lineBasicMaterial color={color} />
    </lineSegments>
  );
}

function Banks({ rock, top, depth = 8 }: { rock: string; top: string; depth?: number }) {
  return (
    <>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 3.8, -1.5, -1.5]}>
          <mesh>
            <boxGeometry args={[5.2, 3, depth]} />
            <meshStandardMaterial color={rock} roughness={0.95} />
          </mesh>
          <mesh position={[0, 1.48, 0]}>
            <boxGeometry args={[5.2, 0.04, depth]} />
            <meshStandardMaterial color={top} roughness={0.9} />
          </mesh>
        </group>
      ))}
    </>
  );
}

function Water({ color, y = -2.4 }: { color: string; y?: number }) {
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, y, 0]}>
      <planeGeometry args={[90, 90]} />
      <meshStandardMaterial color={color} roughness={0.18} metalness={0.55} />
    </mesh>
  );
}

function Lab() {
  // a 25 cm ruler on the desk under the bridge and two stacks of books as abutments
  const ticks = useMemo(() => {
    const pts: number[] = [];
    for (let i = 0; i <= 25; i++) {
      const x = -1.25 + i * 0.1;
      const l = i % 5 === 0 ? 0.1 : 0.05;
      pts.push(x, 0, 0.12, x, 0, 0.12 - l);
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  }, []);
  const books = ['#c0392b', '#2e6f9e', '#d6a73a', '#3f7f5b', '#7b4a9e'];
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.9, 0]}>
        <planeGeometry args={[60, 40]} />
        <meshStandardMaterial color="#8b6a46" roughness={0.65} />
      </mesh>
      {[-1, 1].map((s) =>
        books.map((c, i) => (
          <Box key={`${s}${i}`} p={[s * (1.95 + (i % 2) * 0.05), -0.81 + i * 0.18, -0.05 + (i % 2) * 0.07]} s={[1.5, 0.18, 1.1]} c={c} rough={0.7} ry={s * (i % 2 ? 0.05 : -0.03)} />
        )),
      )}
      <Box p={[0, -0.895, 0.0]} s={[2.7, 0.012, 0.28]} c="#f0e6c8" rough={0.6} />
      <lineSegments geometry={ticks} position={[0, -0.888, 0.0]}>
        <lineBasicMaterial color="#222" />
      </lineSegments>
    </>
  );
}

function Steppe() {
  return (
    <>
      <Banks rock="#5a4b3a" top="#8a9a4a" />
      <Water color="#2c6f8f" />
      {/* Baiterek-like tower: a slim stem and a golden sphere */}
      <mesh position={[-4.4, 1.9, -3.4]}>
        <cylinderGeometry args={[0.07, 0.16, 3.8, 14]} />
        <meshStandardMaterial color="#cfd6df" metalness={0.5} roughness={0.3} />
      </mesh>
      <mesh position={[-4.4, 4.1, -3.4]}>
        <sphereGeometry args={[0.55, 28, 20]} />
        <meshStandardMaterial color="#ffcf5a" emissive="#ff9f1a" emissiveIntensity={0.55} metalness={0.7} roughness={0.25} />
      </mesh>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <Box key={i} p={[3.2 + i * 0.7, 0.2 + (i % 3) * 0.15, -3 - (i % 2) * 1.2]} s={[0.5, 0.4 + (i % 3) * 0.3, 0.5]} c={i % 2 ? '#b7c4d4' : '#8da3bd'} rough={0.3} />
      ))}
    </>
  );
}

function Mountain() {
  const r = rng(11);
  const peaks = useMemo(() => Array.from({ length: 9 }, (_, i) => ({ x: -9 + i * 2.3 + r() * 0.8, z: -8 - r() * 3, h: 3.2 + r() * 2.6, w: 1.8 + r() * 1.2 })), []); // eslint-disable-line react-hooks/exhaustive-deps
  const pines = useMemo(() => Array.from({ length: 16 }, () => ({ x: (r() < 0.5 ? -1 : 1) * (1.8 + r() * 4), z: -3.5 + r() * 4, h: 0.28 + r() * 0.3 })), []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <Banks rock="#4a4f5a" top="#5e7a52" />
      <Water color="#1f5f7a" />
      {peaks.map((p, i) => (
        <group key={i}>
          <Cone p={[p.x, -0.4, p.z]} r={p.w} h={p.h} c="#56627a" seg={5} />
          <Cone p={[p.x, -0.4 + p.h * 0.62, p.z]} r={p.w * 0.4} h={p.h * 0.38} c="#f2f6fb" seg={5} />
        </group>
      ))}
      {pines.map((p, i) => (
        <group key={i}>
          <Cone p={[p.x, 0, p.z]} r={0.12} h={p.h} c="#2f5b3b" seg={7} />
          <Cone p={[p.x, p.h * 0.45, p.z]} r={0.09} h={p.h * 0.7} c="#3a7048" seg={7} />
        </group>
      ))}
    </>
  );
}

function Canal() {
  const cols = ['#d49a6a', '#c9744f', '#e6c58f', '#b9835a', '#dcb27c', '#a95f45'];
  return (
    <>
      <Banks rock="#7a5a45" top="#a08a70" />
      <Water color="#2b6b6e" y={-1.9} />
      {[-1, 1].map((s) =>
        [0, 1, 2, 3, 4].map((i) => (
          <group key={`${s}${i}`} position={[s * (2.0 + i * 0.95), 0, -2.2 - (i % 2) * 0.4]}>
            <Box p={[0, 0.5 + (i % 3) * 0.1, 0]} s={[0.9, 1 + (i % 3) * 0.2, 0.9]} c={cols[(i + (s > 0 ? 2 : 0)) % cols.length]} rough={0.9} />
            <Cone p={[0, 1 + (i % 3) * 0.2, 0]} r={0.66} h={0.32} c="#8b3a2b" seg={4} />
            {[-0.25, 0.25].map((x) => (
              <Box key={x} p={[x, 0.55 + (i % 3) * 0.1, 0.455]} s={[0.16, 0.28, 0.02]} c="#3a2a1a" />
            ))}
          </group>
        ))
      )}
      {/* campanile */}
      <Box p={[-5.6, 1.6, -4.4]} s={[0.7, 3.2, 0.7]} c="#b5533c" />
      <Cone p={[-5.6, 3.2, -4.4]} r={0.52} h={0.9} c="#4a8a78" seg={4} />
      {/* gondola */}
      <mesh position={[0.2, -1.84, 0.9]} rotation-y={0.12}>
        <boxGeometry args={[0.9, 0.1, 0.2]} />
        <meshStandardMaterial color="#111" roughness={0.3} metalness={0.4} />
      </mesh>
    </>
  );
}

function Seine() {
  return (
    <>
      <Banks rock="#8a8578" top="#a39c8a" />
      <Water color="#27485c" />
      <Lattice p={[-4.6, 0, -4.2]} h={5.2} base={1.8} top={0.12} color="#e3b673" levels={7} />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <group key={i} position={[3.0 + i * 0.95, 0, -2.8 - (i % 2) * 0.5]}>
          <Box p={[0, 0.55, 0]} s={[0.9, 1.1, 0.9]} c="#e1d6bd" rough={0.9} />
          <Box p={[0, 1.18, 0]} s={[0.95, 0.16, 0.95]} c="#6c7886" rough={0.5} />
          {[-0.28, 0, 0.28].map((x) => (
            <Box key={x} p={[x, 0.5, 0.455]} s={[0.12, 0.4, 0.02]} c="#2c3a4a" />
          ))}
        </group>
      ))}
    </>
  );
}

function Tokyo() {
  const r = rng(5);
  const blds = useMemo(
    () =>
      Array.from({ length: 34 }, (_, i) => ({
        x: -9 + (i % 17) * 1.1 + r() * 0.3,
        z: -4 - Math.floor(i / 17) * 2.4 - r() * 1.4,
        w: 0.55 + r() * 0.5,
        h: 1.2 + r() * 4.2,
        c: ['#35e0ff', '#ff3fd0', '#ffb347', '#7b5cff'][Math.floor(r() * 4)],
      })),
    [], // eslint-disable-line react-hooks/exhaustive-deps
  );
  return (
    <>
      <Banks rock="#2c3140" top="#3a4052" />
      <Water color="#10203a" />
      {blds.map((b, i) => (
        <group key={i} position={[b.x, 0, b.z]}>
          <Box p={[0, b.h / 2, 0]} s={[b.w, b.h, b.w]} c="#121827" rough={0.4} />
          {[0.25, 0.5, 0.75].map((f) => (
            <Box key={f} p={[0, b.h * f, b.w / 2 + 0.005]} s={[b.w * 0.8, 0.045, 0.01]} c={b.c} glow={1.8} />
          ))}
        </group>
      ))}
      <Lattice p={[-5.2, 0, -3.2]} h={4.6} base={1.1} top={0.08} color="#ff5a2a" levels={8} />
    </>
  );
}

function Desert() {
  const r = rng(21);
  const dunes = useMemo(() => Array.from({ length: 9 }, (_, i) => ({ x: -10 + i * 2.6 + r(), z: -5 - r() * 5, s: 1.6 + r() * 1.6 })), []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <Banks rock="#b88a55" top="#e0b878" />
      <Water color="#2a8fa5" />
      {dunes.map((d, i) => (
        <mesh key={i} position={[d.x, -0.2, d.z]} scale={[d.s * 1.6, d.s * 0.45, d.s]}>
          <sphereGeometry args={[1, 24, 12]} />
          <meshStandardMaterial color="#e6c286" roughness={0.95} />
        </mesh>
      ))}
      {/* a tapering glass spire */}
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <Box key={i} p={[4.8, 0.5 + i * 0.62, -3.6]} s={[1 - i * 0.12, 0.6, 1 - i * 0.12]} c="#c9e3f2" rough={0.12} ry={i * 0.18} />
      ))}
      <Cone p={[4.8, 4.8, -3.6]} r={0.07} h={1.1} c="#dfe7ee" seg={6} />
      {[0, 1, 2].map((i) => (
        <Box key={i} p={[-4 - i * 0.9, 0.6 + i * 0.25, -3.2 - i * 0.5]} s={[0.6, 1.2 + i * 0.5, 0.6]} c="#d9e6f0" rough={0.15} />
      ))}
    </>
  );
}

function Bay() {
  const r = rng(8);
  const hills = useMemo(() => Array.from({ length: 8 }, (_, i) => ({ x: -10 + i * 2.8, z: -7 - r() * 3, s: 2 + r() * 2 })), []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <Banks rock="#4d5a46" top="#6f7f58" />
      <Water color="#1d4a68" />
      {hills.map((h, i) => (
        <mesh key={i} position={[h.x, -0.6, h.z]} scale={[h.s * 1.5, h.s * 0.7, h.s]}>
          <sphereGeometry args={[1, 18, 10]} />
          <meshStandardMaterial color="#38503a" roughness={1} />
        </mesh>
      ))}
      {/* two orange-red suspension towers far away */}
      {[-3.6, 3.6].map((x) => (
        <group key={x} position={[x, 0, -5.4]}>
          {[-0.28, 0.28].map((dx) => (
            <Box key={dx} p={[dx, 2.2, 0]} s={[0.14, 4.4, 0.14]} c="#d9482b" rough={0.5} />
          ))}
          {[1.2, 2.4, 3.6].map((y) => (
            <Box key={y} p={[0, y, 0]} s={[0.7, 0.1, 0.12]} c="#d9482b" rough={0.5} />
          ))}
        </group>
      ))}
      {[-2.2, 0.6, 3.4].map((z, i) => (
        <mesh key={i} position={[0, 0.5 + i * 0.4, z - 2]} rotation-x={0}>
          <planeGeometry args={[34, 2.6]} />
          <meshBasicMaterial color="#cfd9e6" transparent opacity={0.16} depthWrite={false} />
        </mesh>
      ))}
    </>
  );
}

export function Scenery({ kind }: { kind: Kind }) {
  switch (kind) {
    case 'lab':
      return <Lab />;
    case 'steppe':
      return <Steppe />;
    case 'mountain':
      return <Mountain />;
    case 'canal':
      return <Canal />;
    case 'seine':
      return <Seine />;
    case 'tokyo':
      return <Tokyo />;
    case 'desert':
      return <Desert />;
    case 'bay':
      return <Bay />;
  }
}
