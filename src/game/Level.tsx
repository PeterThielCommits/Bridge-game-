import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { ENVS, EnvLights } from '../three/Stage';
import { BridgeMesh, type Finish } from '../three/BridgeMesh';
import { useBridge } from '../three/useBridge';
import { GlHealth } from '../three/health';
import { useT } from '../i18n';
import { isLowEnd, prefersReducedMotion } from '../three/webgl';
import { loadCase } from '../three/loadCase';
import type { BridgeData } from '../three/bridgeData';
import { ladder } from '../engineering/capacity';
import { getMaterial } from '../engineering/materials';
import { GEO } from '../engineering/geometry';
import { Loader } from '../components/Loader';
import { Scenery } from './Scenery';
import { sfx } from './audio';
import { crowdShareAt, evaluate, runAt, type Build, type RunState } from './sim';
import type { City } from './cities';

export type Phase = 'build' | 'run' | 'test';

/** what the HUD reads (polled, never causes a React render of the scene) */
export interface Live {
  x01: number;
  /** midspan-equivalent load, real kg */
  kg: number;
  /** load / failure load */
  ratio: number;
  creaking: boolean;
  deflMm: number;
  exag: number;
  extraKg: number;
}

export interface Input {
  dir: number;
  auto: boolean;
  hold: boolean;
}

export interface LevelProps {
  city: City;
  build: Build;
  color: string;
  finish: Finish;
  phase: Phase;
  /** bumps to restart the run / test from the start */
  attempt: number;
  stress: boolean;
  input: MutableRefObject<Input>;
  live: MutableRefObject<Live>;
  onEvent: (key: string) => void;
  onFinish: () => void;
  onBreak: (kg: number) => void;
  onSettled: () => void;
}

const SC = 0.01; // mm → scene units
const SPEED = 0.2; // walking speed, scene units per second
const X0 = -1.75;
const X_END = 1.62;
const DECK_Y = 3.6 * SC;
const WATER: Record<string, number> = { lab: -0.9, canal: -1.9 };

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** deterministic 0…1 hash */
const hash = (i: number) => {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

interface BreakState {
  x: number;
  walk: number;
  t: number;
  collapse: number;
  broken: boolean;
  finished: boolean;
  settled: boolean;
  extra: number;
  imp: number;
  seen: Set<string>;
  gust: number;
  creak: number;
  stepAcc: number;
}

const freshState = (): BreakState => ({
  x: X0,
  walk: 0,
  t: 0,
  collapse: 0,
  broken: false,
  finished: false,
  settled: false,
  extra: 0,
  imp: 0.92 + Math.random() * 0.16,
  seen: new Set(),
  gust: 2.5,
  creak: 0,
  stepAcc: 0,
});

/** The bridge, re-deformed at ≈15 Hz from the latest run state. */
function BridgeLive(p: { data: BridgeData; lod: BridgeData | null; rs: MutableRefObject<(RunState & { sway: number }) | null>; exag: number; color: string; finish: Finish; stress: boolean; bracing: boolean; half?: 'left' | 'right'; frozen: boolean }) {
  const [snap, setSnap] = useState<{ u: Array<[number, number]>; buckle: number; util: number[] } | null>(null);
  const acc = useRef(0);
  const last = useRef({ kg: -1, sway: 0 });
  useFrame((_, dt) => {
    acc.current += dt;
    if (acc.current < 1 / 15) return;
    acc.current = 0;
    const r = p.rs.current;
    if (!r || p.frozen) return;
    if (Math.abs(r.kg - last.current.kg) < 1e-4 * Math.max(1, r.kg) && Math.abs(r.sway - last.current.sway) < 0.01 && snap) return;
    last.current = { kg: r.kg, sway: r.sway };
    setSnap({ u: r.lc.res.u, buckle: r.lc.buckleMm + r.sway, util: r.lc.util });
  });
  return (
    <BridgeMesh
      data={p.data}
      lod={p.lod}
      color={p.color}
      finish={p.finish}
      paintMode={p.stress ? 'stress' : 'plain'}
      util={snap?.util}
      deform={{ u: snap?.u ?? null, exaggeration: p.exag, buckle: snap?.buckle ?? 0 }}
      bracing={p.bracing}
      half={p.half}
    />
  );
}

/** Streaks that show the wind. */
function WindStreaks({ wind }: { wind: number }) {
  const N = 90;
  const ref = useRef<THREE.LineSegments>(null);
  const pos = useMemo(() => {
    const a = new Float32Array(N * 6);
    for (let i = 0; i < N; i++) {
      const x = -3 + hash(i) * 6;
      const y = 0.05 + hash(i + 99) * 1.2;
      const z = -1.4 + hash(i + 7) * 2.8;
      a.set([x, y, z, x + 0.18, y, z], i * 6);
    }
    return a;
  }, []);
  useFrame((_, dt) => {
    const g = ref.current?.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!g) return;
    const v = (0.4 + wind / 6) * dt;
    for (let i = 0; i < N; i++) {
      let x = g.getX(i * 2) + v;
      if (x > 3.2) x = -3.2;
      g.setX(i * 2, x);
      g.setX(i * 2 + 1, x + 0.1 + wind / 90);
    }
    g.needsUpdate = true;
  });
  if (wind <= 0) return null;
  return (
    <lineSegments ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[pos, 3]} />
      </bufferGeometry>
      <lineBasicMaterial color="#d8ecff" transparent opacity={Math.min(0.5, 0.12 + wind / 90)} />
    </lineSegments>
  );
}

function World(p: LevelProps & { data: BridgeData; lod: BridgeData | null }) {
  const { city, build, phase, input, live } = p;
  const s = useRef<BreakState>(freshState());
  const rsRef = useRef<(RunState & { sway: number }) | null>(null);
  const [broken, setBroken] = useState(false);
  const scale = build.scale;
  // walker height in scene units: true scale 1.7 m ↔ 17/scale, but never smaller than a readable figure
  const H = clamp(17 / scale, 0.12, 0.3);
  const crowdN = city.density > 0 ? Math.min(24, Math.round(6 + city.density * 4)) : 0;
  const ev = useMemo(() => evaluate(city, build), [city, build]);
  const waterY = WATER[city.scenery] ?? -2.4;

  // exaggeration: at the failure load the deck sags by ≈ 0.22 scene units whatever the material
  const exag = useMemo(() => {
    const base = ladder(getMaterial(build.material), { bracing: build.bracing, tempC: city.hazards.tempC });
    const lc = loadCase({ kg: base.fail, xMm: GEO.spanMm / 2, bracing: build.bracing, material: build.material, tempC: city.hazards.tempC });
    return clamp(0.22 / Math.max(lc.maxDeflMm * SC, 1e-4), 1, 120);
  }, [build.material, build.bracing, city.hazards.tempC]);

  // restart on a new attempt / phase / build
  useEffect(() => {
    s.current = freshState();
    rsRef.current = null;
    setBroken(false);
  }, [p.attempt, phase, build, city]);

  const root = useRef<THREE.Group>(null);
  const bridgeGrp = useRef<THREE.Group>(null);
  const fallGrp = useRef<THREE.Group>(null);
  const player = useRef<THREE.Group>(null);
  const legL = useRef<THREE.Mesh>(null);
  const legR = useRef<THREE.Mesh>(null);
  const beacon = useRef<THREE.Mesh>(null);
  const bodies = useRef<THREE.InstancedMesh>(null);
  const heads = useRef<THREE.InstancedMesh>(null);
  const crates = useRef<THREE.InstancedMesh>(null);
  const crateGrp = useRef<THREE.Group>(null);
  const splash = useRef<THREE.Mesh>(null);
  const leftHalf = useRef<THREE.Group>(null);
  const rightHalf = useRef<THREE.Group>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const { camera, get } = useThree();
  const look = useRef(new THREE.Vector3(0, 0.2, 0));

  // camera placement when the phase changes
  useEffect(() => {
    const ctl = get().controls as unknown as { target: THREE.Vector3; update: () => void } | null;
    if (phase === 'build') camera.position.set(3.3, 1.3, 4.5);
    if (phase === 'test') camera.position.set(0.9, 0.8, 3.5);
    if (phase !== 'run' && ctl) {
      ctl.target.set(0, 0.22, 0);
      ctl.update();
    }
  }, [phase, camera, get, p.attempt]);

  // instance colours
  useLayoutEffect(() => {
    const c = new THREE.Color();
    const pal = ['#e9eef6', '#3ad0ff', '#ffd23f', '#4ade80', '#c792ea', '#ff6b8b', '#9fb2c8'];
    for (let i = 0; i < crowdN; i++) {
      c.set(pal[i % pal.length]);
      bodies.current?.setColorAt(i, c);
    }
    if (bodies.current?.instanceColor) bodies.current.instanceColor.needsUpdate = true;
  }, [crowdN]);

  // fixed instances: padlocks on the rails (Paris)
  const padlocks = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = padlocks.current;
    if (!m) return;
    const o = new THREE.Object3D();
    let k = 0;
    for (let i = 0; i < 64; i++) {
      o.position.set(-1.2 + (i % 32) * 0.075 + hash(i) * 0.02, 0.37 + hash(i + 40) * 0.05, i < 32 ? 0.285 : -0.285);
      o.rotation.set(0, 0, (hash(i + 5) - 0.5) * 0.5);
      o.updateMatrix();
      m.setMatrixAt(k++, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  }, []);

  // crate positions (test phase)
  useLayoutEffect(() => {
    const m = crates.current;
    if (!m) return;
    const o = new THREE.Object3D();
    for (let i = 0; i < 16; i++) {
      o.position.set(i % 2 ? 0.07 : -0.07, 0.0425 + Math.floor(i / 4) * 0.085, (Math.floor(i / 2) % 2 ? 1 : -1) * 0.1);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  }, []);

  const deckY = (x: number, r: RunState | null) => {
    if (x < -1.3 || x > 1.3) return 0;
    const ramp = smooth(-1.3, -1.2, x) * (1 - smooth(1.2, 1.3, x));
    let y = DECK_Y;
    if (r) {
      // interpolate the bottom-chord displacement between the 7 nodes
      const f = clamp((x * 100 + 125) / (GEO.panelMm), 0, 6);
      const i = Math.min(5, Math.floor(f));
      const u = r.lc.res.u;
      y += (u[i][1] * (1 - (f - i)) + u[i + 1][1] * (f - i)) * exag * SC;
    }
    return y * ramp;
  };

  useFrame((state, dt0) => {
    const dt = Math.min(dt0, 0.05);
    const st = s.current;
    st.t += dt;
    const haz = city.hazards;
    const walking = phase !== 'test';

    // ── input & simulation ──────────────────────────────────────────────
    if (phase === 'run' && !st.broken && !st.finished) {
      const dir = input.current.auto ? 1 : input.current.dir;
      if (dir !== 0) {
        st.x = Math.max(X0, st.x + dir * SPEED * dt);
        st.walk += Math.abs(dir) * SPEED * dt;
        st.stepAcc += SPEED * dt;
        if (st.stepAcc > 0.09) {
          st.stepAcc = 0;
          sfx.step();
        }
      }
    }
    const rate = ev.cap.fail * 1.25 * 0.09; // reaches the failure load in ≈ 11 s of holding
    if (phase === 'test' && !st.broken && input.current.hold) st.extra += rate * dt * (0.4 + 0.6 * Math.min(1, st.t / 3));
    const x01 = phase === 'test' ? 0.5 : clamp((st.x + 1.25) / 2.5, 0, 1);

    if (!st.broken) {
      const r = runAt(city, build, phase === 'build' ? 0 : x01, st.extra, st.imp);
      const sway = (haz.windMs > 0 ? (haz.windMs / 30) * 1.6 * Math.sin(st.t * 1.9) : 0) * (1 + r.ratio);
      rsRef.current = Object.assign(r, { sway });
    }
    const rs = rsRef.current!;
    if (!st.broken || !st.settled) {
      live.current = {
        x01,
        kg: rs.kg,
        ratio: rs.ratio,
        creaking: rs.creaking,
        deflMm: rs.lc.maxDeflMm,
        exag,
        extraKg: st.extra,
      };
    }

    // ── events ──────────────────────────────────────────────────────────
    const fire = (k: string, once = true) => {
      if (once && st.seen.has(k)) return;
      st.seen.add(k);
      p.onEvent(k);
    };
    if (phase === 'run' && !st.broken && !st.finished) {
      if (haz.tempC > 45 && x01 > 0.02) fire('heat');
      if (city.density > 0 && x01 > 0.4) fire('gather');
      if (haz.pga > 0 && x01 > 0.43 && !st.seen.has('quake')) {
        fire('quake');
        sfx.rumble();
      }
      if (haz.march && x01 > 0.18) fire('march');
      if (haz.windMs > 0 && x01 > 0.1) {
        st.gust -= dt;
        if (st.gust < 0) {
          st.gust = 6 + hash(Math.floor(st.t)) * 3;
          fire('gust', false);
          sfx.gust();
        }
      }
      if (rs.creaking) {
        fire('creak');
        st.creak -= dt;
        if (st.creak < 0) {
          st.creak = 1.1;
          sfx.creak();
        }
      }
      if (st.x >= X_END) {
        st.finished = true;
        p.onFinish();
      }
    }
    if (phase === 'test' && !st.broken && rs.creaking) {
      st.creak -= dt;
      if (st.creak < 0) {
        st.creak = 0.9;
        sfx.creak();
      }
    }
    if (!st.broken && phase !== 'build' && rs.broken) {
      st.broken = true;
      setBroken(true);
      sfx.crack();
      p.onBreak(rs.kg);
    }
    if (st.broken) {
      const was = st.collapse;
      st.collapse = Math.min(1, st.collapse + dt / 1.7);
      if (was < 0.45 && st.collapse >= 0.45) sfx.splash();
      if (!st.settled && st.collapse >= 0.55) {
        st.settled = true;
        p.onSettled();
      }
    }

    // ── scene objects ───────────────────────────────────────────────────
    const quakeZone = haz.pga > 0 && phase === 'run' && x01 > 0.42 && x01 < 0.72 && !st.broken;
    const shake = (quakeZone ? haz.pga * 0.05 : 0) + (st.broken && st.collapse < 0.4 ? 0.035 * (1 - st.collapse / 0.4) : 0) + (haz.march && phase === 'run' && x01 > 0.18 ? 0.004 : 0);
    if (root.current) {
      root.current.position.x = shake ? (Math.random() - 0.5) * shake : 0;
      root.current.position.y = shake ? (Math.random() - 0.5) * shake : 0;
    }

    const c = st.collapse;
    const e = c * c;
    if (leftHalf.current) {
      leftHalf.current.rotation.z = -e * 1.25;
      leftHalf.current.position.set(-1.25, -e * 0.9, 0);
    }
    if (rightHalf.current) {
      rightHalf.current.rotation.z = e * 1.25;
      rightHalf.current.position.set(1.25, -e * 0.9, 0);
    }
    if (fallGrp.current) fallGrp.current.position.y = -((c * 1.7) ** 2) * 3.4;
    if (splash.current) {
      const k = smooth(0.42, 1, c);
      splash.current.visible = k > 0;
      splash.current.scale.setScalar(0.2 + k * 3);
      (splash.current.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.7;
    }

    // player
    const py = deckY(st.x, rs);
    if (player.current) {
      player.current.visible = walking;
      const stride = Math.sin(st.walk * 90);
      const bob = Math.abs(stride) * 0.06 * H * (input.current.dir !== 0 || input.current.auto ? 1 : 0);
      player.current.position.set(st.x, py + bob, 0);
      if (legL.current && legR.current) {
        legL.current.rotation.z = stride * 0.7;
        legR.current.rotation.z = -stride * 0.7;
      }
      if (beacon.current) {
        const k = 0.5 + 0.5 * Math.sin(st.t * 3);
        beacon.current.scale.set(1, 0.7 + k * 0.5, 1);
        (beacon.current.material as THREE.MeshBasicMaterial).opacity = 0.35 + k * 0.35;
      }
    }

    // crowd: queue behind the player, fills the deck while the player is in the middle
    if (bodies.current && heads.current) {
      const g = crowdShareAt(x01);
      const sync = haz.march;
      bodies.current.count = crowdN;
      heads.current.count = crowdN;
      const gather = phase === 'test' ? 1 : g;
      for (let i = 0; i < crowdN; i++) {
        const behind = st.x - 0.1 - i * (0.07 + hash(i) * 0.03);
        const mid = (hash(i + 3) - 0.5) * 1.5;
        let x = behind + (mid - behind) * gather;
        if (phase === 'build') x = X0 - 0.15 - i * 0.07;
        const z = (hash(i + 9) - 0.5) * 0.34;
        const y = deckY(x, rs);
        const ph = sync ? 0 : hash(i) * 6.28;
        const bob = phase === 'run' && !st.broken ? Math.abs(Math.sin(st.t * 7 + ph)) * 0.05 * H * (1 - gather * 0.8) : 0;
        dummy.position.set(x, y + 0.42 * H + bob, z);
        dummy.scale.set(H, H, H);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        bodies.current.setMatrixAt(i, dummy.matrix);
        dummy.position.set(x, y + 0.98 * H + bob, z);
        dummy.updateMatrix();
        heads.current.setMatrixAt(i, dummy.matrix);
      }
      bodies.current.instanceMatrix.needsUpdate = true;
      heads.current.instanceMatrix.needsUpdate = true;
    }

    // crates
    if (crates.current && crateGrp.current) {
      const n = phase === 'test' ? Math.min(16, Math.ceil((16 * st.extra) / Math.max(ev.cap.fail * 1.05, 1e-9))) : 0;
      crates.current.count = n;
      crateGrp.current.position.set(0, deckY(0, rs), 0);
    }

    // camera
    const ctl = get().controls as unknown as { target: THREE.Vector3; enabled: boolean; update: () => void } | null;
    if (phase === 'run' && !prefersReducedMotion() && !st.broken) {
      if (ctl) ctl.enabled = false;
      const dist = clamp(H * 9, 0.8, 2.4);
      const goal = new THREE.Vector3(st.x - 0.25 * dist, py + 0.7 * dist, 1.05 * dist);
      const tgt = new THREE.Vector3(st.x + 0.12 * dist, py + 0.08, 0);
      camera.position.lerp(goal, 1 - Math.exp(-dt * 3));
      look.current.lerp(tgt, 1 - Math.exp(-dt * 4));
      camera.lookAt(look.current);
      if (shake) camera.position.add(new THREE.Vector3((Math.random() - 0.5) * shake * 1.4, (Math.random() - 0.5) * shake * 1.4, 0));
    } else if (phase === 'run' && !st.broken) {
      if (ctl) ctl.enabled = false;
      const dist = clamp(H * 9, 0.8, 2.4);
      camera.position.set(st.x - 0.25 * dist, py + 0.7 * dist, 1.05 * dist);
      camera.lookAt(st.x + 0.12 * dist, py + 0.08, 0);
    } else if (ctl) {
      ctl.enabled = true;
      if (st.broken && st.collapse < 0.4) camera.position.add(new THREE.Vector3((Math.random() - 0.5) * 0.02, (Math.random() - 0.5) * 0.02, 0));
    }
    state.invalidate();
  });

  const bracing = build.bracing;
  const common = { data: p.data, lod: p.lod, rs: rsRef, exag, color: p.color, finish: p.finish, stress: p.stress, bracing };
  const playerColor = '#ff7a1a';

  return (
    <>
      <group ref={root}>
        <Scenery kind={city.scenery} />
        <mesh ref={splash} rotation-x={-Math.PI / 2} position={[0, waterY + 0.02, 0]} visible={false}>
          <ringGeometry args={[0.85, 1, 48]} />
          <meshBasicMaterial color="#cfe8ff" transparent opacity={0.6} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>

        <group ref={bridgeGrp}>
          {!broken && <BridgeLive {...common} frozen={false} />}
          {broken && (
            <>
              <group ref={leftHalf}>
                <group position={[1.25, 0, 0]}>
                  <BridgeLive {...common} half="left" frozen />
                </group>
              </group>
              <group ref={rightHalf}>
                <group position={[-1.25, 0, 0]}>
                  <BridgeLive {...common} half="right" frozen />
                </group>
              </group>
            </>
          )}
          {city.hazards.deadKgPerM > 0 && (
            <instancedMesh ref={padlocks} args={[undefined, undefined, 64]} frustumCulled={false}>
              <boxGeometry args={[0.03, 0.04, 0.012]} />
              <meshStandardMaterial color="#ffcf5a" metalness={0.8} roughness={0.25} emissive="#ff9f1a" emissiveIntensity={0.25} />
            </instancedMesh>
          )}
        </group>

        <group ref={fallGrp}>
          <group ref={player}>
            <mesh position={[0, 0.42 * H, 0]} scale={H}>
              <capsuleGeometry args={[0.17, 0.5, 4, 10]} />
              <meshStandardMaterial color={playerColor} roughness={0.5} emissive="#ff5a00" emissiveIntensity={0.25} />
            </mesh>
            <mesh position={[0, 0.98 * H, 0]} scale={H}>
              <sphereGeometry args={[0.14, 16, 12]} />
              <meshStandardMaterial color="#f3dcc3" roughness={0.6} />
            </mesh>
            <mesh ref={legL} position={[-0.06 * H, 0.14 * H, 0]} scale={H}>
              <boxGeometry args={[0.08, 0.28, 0.1]} />
              <meshStandardMaterial color="#222a36" />
            </mesh>
            <mesh ref={legR} position={[0.06 * H, 0.14 * H, 0]} scale={H}>
              <boxGeometry args={[0.08, 0.28, 0.1]} />
              <meshStandardMaterial color="#222a36" />
            </mesh>
            <mesh ref={beacon} position={[0, 0.12 + H, 0]}>
              <cylinderGeometry args={[0.006, 0.02, 0.24, 10, 1, true]} />
              <meshBasicMaterial color="#ffb066" transparent opacity={0.6} depthWrite={false} blending={THREE.AdditiveBlending} />
            </mesh>
          </group>
          <instancedMesh ref={bodies} args={[undefined, undefined, 24]} frustumCulled={false}>
            <capsuleGeometry args={[0.15, 0.5, 4, 8]} />
            <meshStandardMaterial roughness={0.6} />
          </instancedMesh>
          <instancedMesh ref={heads} args={[undefined, undefined, 24]} frustumCulled={false}>
            <sphereGeometry args={[0.12, 10, 8]} />
            <meshStandardMaterial color="#f3dcc3" roughness={0.6} />
          </instancedMesh>
          <group ref={crateGrp}>
            <instancedMesh ref={crates} args={[undefined, undefined, 16]} frustumCulled={false}>
              <boxGeometry args={[0.12, 0.08, 0.16]} />
              <meshStandardMaterial color="#d9a066" roughness={0.7} />
            </instancedMesh>
          </group>
        </group>
        <WindStreaks wind={city.hazards.windMs} />
      </group>
    </>
  );
}

/** Moves the picture into the part of the screen that the panels leave free. */
function Framing({ phase }: { phase: Phase }) {
  const { camera, size } = useThree();
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const narrow = size.width <= 860;
    if (narrow) cam.setViewOffset(size.width, size.height, 0, size.height * 0.2, size.width, size.height);
    else if (phase === 'build') cam.setViewOffset(size.width, size.height, -190, 0, size.width, size.height);
    else cam.clearViewOffset();
    cam.updateProjectionMatrix();
    return () => {
      cam.clearViewOffset();
      cam.updateProjectionMatrix();
    };
  }, [camera, size.width, size.height, phase]);
  return null;
}

export function Level(props: LevelProps) {
  const lowEnd = useMemo(isLowEnd, []);
  const { t } = useT();
  const [lost, setLost] = useState(false);
  const { data, lod, error } = useBridge({ fullMesh: !lowEnd });
  const cfg = ENVS[props.city.env];
  // a stable element: a new child on every HUD update would make drei re-render the whole environment cube map
  const envLights = useMemo(() => <EnvLights id={props.city.env} />, [props.city.env]);
  return (
    <div className="game-stage" style={{ background: cfg.gradient }}>
      <Canvas
        dpr={[1, lowEnd ? 1.25 : 1.75]}
        gl={{ antialias: !lowEnd, alpha: true, toneMapping: THREE.ACESFilmicToneMapping }}
        camera={{ position: [3.3, 1.3, 4.5], fov: 34, near: 0.02, far: 90 }}
        frameloop="always"
        onCreated={({ gl, scene }) => {
          gl.toneMappingExposure = props.city.env === 'day' ? 0.95 : 1.05;
          scene.fog = new THREE.Fog(cfg.bg, 12, 38);
        }}
      >
        <Environment resolution={256} frames={1}>
          {envLights}
        </Environment>
        <directionalLight position={[3, 5, 2.5]} intensity={props.city.env === 'day' ? 1.6 : 1.0} />
        <hemisphereLight args={['#bcd7ff', cfg.floor, 0.35]} />
        <Framing phase={props.phase} />
        <GlHealth onBad={() => setLost(true)} />
        {data && <World {...props} data={data} lod={lod} key={props.city.id} />}
        <OrbitControls
          makeDefault
          enableDamping
          dampingFactor={0.08}
          enablePan={false}
          minDistance={0.8}
          maxDistance={12}
          maxPolarAngle={Math.PI / 2 - 0.02}
          autoRotate={props.phase === 'build' && !prefersReducedMotion()}
          autoRotateSpeed={0.5}
          target={[0, 0.22, 0]}
        />
      </Canvas>
      {!data && !error && <Loader />}
      {error && <div className="studio-msg">{error}</div>}
      {lost && (
        <div className="studio-msg" role="alert">
          <p>{t('game.ui.contextLost')}</p>
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
            {t('game.ui.reload')}
          </button>
        </div>
      )}
    </div>
  );
}

