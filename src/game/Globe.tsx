import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Line, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { GlBoundary, GlHealth } from '../three/health';
import { isLowEnd, prefersReducedMotion } from '../three/webgl';
import { earthCanvas } from './earth';

export type PinState = 'locked' | 'open' | 'done';

export interface Pin {
  id: string;
  lat: number;
  lon: number;
  label: string;
  state: PinState;
  stars: number;
}

/** Same mapping as THREE.SphereGeometry, so that an equirectangular texture lines up. */
export function toVec(lat: number, lon: number, r = 1): THREE.Vector3 {
  const phi = ((90 - lat) * Math.PI) / 180;
  const th = ((lon + 180) * Math.PI) / 180;
  return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(th), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(th));
}

// Rim glow. pow() of a negative number is undefined in GLSL (NaN on many phone GPUs), and values above 1 are clamped
// differently from GPU to GPU, so both are kept in range explicitly.
const ATMO_VS = 'varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const ATMO_FS =
  'varying vec3 vN; void main(){ float d = clamp(0.72 - dot(normalize(vN), vec3(0.0, 0.0, 1.0)), 0.0, 1.0); float i = clamp(d * d * d * 1.6, 0.0, 1.0); gl_FragColor = vec4(0.23 * i, 0.72 * i, 1.0 * i, i); }';

/** A plain star field: ordinary points of a fixed pixel size (the shader based one misbehaved on some phones). */
function StarField({ count }: { count: number }) {
  const geo = useMemo(() => {
    const pos = new Float32Array(count * 3);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (let i = 0; i < count; i++) {
      const u = rnd() * 2 - 1;
      const a = rnd() * Math.PI * 2;
      const r = 14 + rnd() * 16;
      const s = Math.sqrt(1 - u * u);
      pos.set([r * s * Math.cos(a), r * u, r * s * Math.sin(a)], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return g;
  }, [count]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <points geometry={geo}>
      <pointsMaterial color="#cfe6ff" size={1.6} sizeAttenuation={false} transparent opacity={0.75} depthWrite={false} />
    </points>
  );
}

function Planet({ small }: { small: boolean }) {
  const tex = useMemo(() => {
    const t = new THREE.CanvasTexture(earthCanvas(small ? 1024 : 2048));
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [small]);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <group>
      <mesh>
        <sphereGeometry args={[1, 96, 64]} />
        <meshStandardMaterial map={tex} emissiveMap={tex} emissive="#ffffff" emissiveIntensity={0.55} roughness={0.85} metalness={0.05} />
      </mesh>
      <mesh scale={1.14}>
        <sphereGeometry args={[1, 64, 48]} />
        <shaderMaterial vertexShader={ATMO_VS} fragmentShader={ATMO_FS} blending={THREE.AdditiveBlending} side={THREE.BackSide} transparent depthWrite={false} depthTest />
      </mesh>
    </group>
  );
}

const COLORS: Record<PinState, string> = { locked: '#5b6578', open: '#ff7a1a', done: '#4ade80' };

function PinMarker({ pin, selected, onSelect }: { pin: Pin; selected: boolean; onSelect: (id: string) => void }) {
  const ring = useRef<THREE.Mesh>(null);
  const pos = useMemo(() => toVec(pin.lat, pin.lon, 1.004), [pin.lat, pin.lon]);
  const quat = useMemo(() => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), pos.clone().normalize()), [pos]);
  useFrame(({ clock }) => {
    if (!ring.current) return;
    const t = (clock.elapsedTime * (selected ? 1.4 : 0.7)) % 1;
    ring.current.scale.setScalar(1 + t * (selected ? 2.4 : 1.4));
    (ring.current.material as THREE.MeshBasicMaterial).opacity = (1 - t) * (selected ? 0.9 : pin.state === 'locked' ? 0.15 : 0.5);
  });
  const col = COLORS[pin.state];
  const r = selected ? 0.022 : 0.015;
  return (
    <group position={pos} quaternion={quat}>
      <mesh position={[0, 0.012, 0]}>
        <sphereGeometry args={[r, 20, 14]} />
        <meshBasicMaterial color={col} />
      </mesh>
      <mesh ref={ring} rotation-x={-Math.PI / 2} position={[0, 0.004, 0]}>
        <ringGeometry args={[0.02, 0.026, 40]} />
        <meshBasicMaterial color={col} transparent opacity={0.5} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh
        position={[0, 0.02, 0]}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(pin.id);
        }}
        onPointerOver={() => (document.body.style.cursor = 'pointer')}
        onPointerOut={() => (document.body.style.cursor = '')}
      >
        <sphereGeometry args={[0.055, 12, 8]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
}

function Arc({ a, b, lit }: { a: Pin; b: Pin; lit: boolean }) {
  const pts = useMemo(() => {
    const va = toVec(a.lat, a.lon).normalize();
    const vb = toVec(b.lat, b.lon).normalize();
    const ang = va.angleTo(vb);
    const out: THREE.Vector3[] = [];
    const n = 56;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const s = Math.sin(ang);
      const v = s < 1e-4 ? va.clone() : va.clone().multiplyScalar(Math.sin((1 - t) * ang) / s).add(vb.clone().multiplyScalar(Math.sin(t * ang) / s));
      out.push(v.normalize().multiplyScalar(1.006 + 0.16 * Math.sin(Math.PI * t) * Math.min(1, ang / 1.2)));
    }
    return out;
  }, [a, b]);
  return <Line points={pts} color={lit ? '#ffb066' : '#5b6578'} lineWidth={lit ? 2 : 1} transparent opacity={lit ? 0.95 : 0.35} dashed={!lit} dashSize={0.02} gapSize={0.02} />;
}

/** Flies the camera above the selected city; stops as soon as the player drags the globe. */
function Rig({ target, flying }: { target: Pin | null; flying: React.MutableRefObject<boolean> }) {
  const { camera } = useThree();
  const goal = useMemo(() => (target ? toVec(target.lat, target.lon).normalize().multiplyScalar(3.0) : null), [target]);
  useEffect(() => {
    flying.current = !!goal;
  }, [goal, flying]);
  useFrame((_, dt) => {
    if (!goal || !flying.current) return;
    if (prefersReducedMotion()) {
      camera.position.copy(goal);
      flying.current = false;
      return;
    }
    camera.position.lerp(goal, 1 - Math.exp(-dt * 3.2));
    if (camera.position.distanceTo(goal) < 0.01) flying.current = false;
  });
  return null;
}

export interface GlobeProps {
  pins: Pin[];
  selected: string | null;
  onSelect: (id: string) => void;
  /** called when the 3D view cannot be shown on this device (context lost, blank canvas, creation error) */
  onFail?: (why: string) => void;
}

type LabelRefs = React.MutableRefObject<Map<string, HTMLElement>>;

/** Projects every pin to the screen each frame and moves its DOM label; hides labels on the far side of the planet. */
function LabelProjector({ pins, labels }: { pins: Pin[]; labels: LabelRefs }) {
  const { camera, size } = useThree();
  const v = useMemo(() => new THREE.Vector3(), []);
  const n = useMemo(() => new THREE.Vector3(), []);
  const cam = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    cam.copy(camera.position).normalize();
    for (const p of pins) {
      const el = labels.current.get(p.id);
      if (!el) continue;
      v.copy(toVec(p.lat, p.lon, 1.0));
      n.copy(v).normalize();
      const facing = n.dot(cam) > 1 / camera.position.length() + 0.06; // beyond the horizon cosine = hidden
      v.multiplyScalar(1.05).project(camera);
      const x = (v.x * 0.5 + 0.5) * size.width;
      const y = (-v.y * 0.5 + 0.5) * size.height;
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      el.style.opacity = facing ? '1' : '0';
    }
  });
  return null;
}

/** Keeps the planet in the free part of the screen, beside the side panel on wide windows. */
function Framing() {
  const { camera, size } = useThree();
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    if (size.width > 860) cam.setViewOffset(size.width, size.height, -190, 0, size.width, size.height);
    else cam.setViewOffset(size.width, size.height, 0, size.height * 0.2, size.width, size.height); // bottom sheet on phones
    cam.updateProjectionMatrix();
    return () => {
      cam.clearViewOffset();
      cam.updateProjectionMatrix();
    };
  }, [camera, size.width, size.height]);
  return null;
}

export function Globe({ pins, selected, onSelect, onFail }: GlobeProps) {
  const small = useMemo(isLowEnd, []);
  const flying = useRef(false);
  const labels = useRef<Map<string, HTMLElement>>(new Map());
  const sel = pins.find((p) => p.id === selected) ?? null;
  const start = useMemo(() => toVec(38, 62).normalize().multiplyScalar(4.1).toArray() as [number, number, number], []);
  return (
    <div className="globe-wrap">
      <GlBoundary onError={() => onFail?.('error')}>
        <Canvas
          dpr={[1, small ? 1.25 : 1.75]}
          camera={{ position: start, fov: 34, near: 0.1, far: 60 }}
          // opaque canvas: a transparent WebGL canvas is composited differently on every phone and was the source of a blank screen
          gl={{ antialias: !small, alpha: false, powerPreference: 'high-performance' }}
        >
          <color attach="background" args={['#050910']} />
          <ambientLight intensity={0.9} />
          <directionalLight position={[3, 2, 4]} intensity={1.4} />
          <StarField count={small ? 700 : 1400} />
          <Planet small={small} />
          {pins.slice(1).map((p, i) => (
            <Arc key={p.id} a={pins[i]} b={p} lit={pins[i].state === 'done'} />
          ))}
          {pins.map((p) => (
            <PinMarker key={p.id} pin={p} selected={p.id === selected} onSelect={onSelect} />
          ))}
          <Framing />
          <LabelProjector pins={pins} labels={labels} />
          <Rig target={sel} flying={flying} />
          <GlHealth checkWhite onBad={(why) => onFail?.(why)} />
          <OrbitControls
            makeDefault
            enablePan={false}
            enableDamping
            dampingFactor={0.08}
            minDistance={1.9}
            maxDistance={5.4}
            rotateSpeed={0.55}
            autoRotate={!sel && !prefersReducedMotion()}
            autoRotateSpeed={0.35}
            onStart={() => (flying.current = false)}
          />
        </Canvas>
      </GlBoundary>
      <div className="globe-vignette" aria-hidden="true" />
      <div className="g-labels" aria-hidden="true">
        {pins.map((p) => (
          <div
            key={p.id}
            ref={(el) => {
              if (el) labels.current.set(p.id, el);
              else labels.current.delete(p.id);
            }}
            className={`g-pin-label ${p.id === selected ? 'is-sel' : ''} is-${p.state}`}
          >
            {p.state === 'locked' ? '🔒 ' : ''}
            {p.label}
            {p.state === 'done' && <span className="g-pin-stars">{'★'.repeat(p.stars)}</span>}
          </div>
        ))}
      </div>
    </div>
  );
}
