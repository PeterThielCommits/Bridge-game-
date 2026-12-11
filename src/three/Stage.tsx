import { useEffect, useMemo, useRef, type MutableRefObject, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { prefersReducedMotion } from './webgl';

export type EnvId = 'studio' | 'sunset' | 'neon' | 'day' | 'night';

export const ENVS: Record<EnvId, { bg: string; gradient: string; ring: string; floor: string }> = {
  studio: { bg: '#080b11', gradient: 'radial-gradient(120% 90% at 50% 20%, #17202e 0%, #080b11 62%)', ring: '#ff7a1a', floor: '#0c1119' },
  sunset: { bg: '#150c16', gradient: 'radial-gradient(120% 90% at 50% 100%, #ff7a3d55 0%, #2a1230 45%, #0d0912 100%)', ring: '#ffb066', floor: '#1a0f1c' },
  neon: { bg: '#04050d', gradient: 'radial-gradient(100% 80% at 20% 10%, #1a0f4a 0%, #04050d 60%)', ring: '#ff2bd6', floor: '#080818' },
  day: { bg: '#cfe0f1', gradient: 'linear-gradient(180deg, #9ec7ee 0%, #dcebf8 62%, #f4f8fc 100%)', ring: '#2b7bd6', floor: '#c7d3df' },
  night: { bg: '#02030a', gradient: 'radial-gradient(120% 90% at 50% 0%, #0b1330 0%, #02030a 66%)', ring: '#3ad0ff', floor: '#05070f' },
};

export function EnvLights({ id }: { id: EnvId }) {
  switch (id) {
    case 'sunset':
      return (
        <>
          <Lightformer form="rect" intensity={6} position={[-6, 2.5, 3]} rotation-y={Math.PI / 2.2} scale={[8, 4, 1]} color="#ff9a55" />
          <Lightformer form="rect" intensity={2} position={[5, 3, -4]} scale={[8, 3, 1]} color="#ff4d8d" />
          <Lightformer form="rect" intensity={1.2} position={[0, 7, 0]} rotation-x={Math.PI / 2} scale={[10, 10, 1]} color="#6a5acd" />
        </>
      );
    case 'neon':
      return (
        <>
          <Lightformer form="rect" intensity={5} position={[-5, 1.5, 2]} rotation-y={Math.PI / 2} scale={[8, 0.7, 1]} color="#ff2bd6" />
          <Lightformer form="rect" intensity={5} position={[5, 2.2, 1]} rotation-y={-Math.PI / 2} scale={[8, 0.7, 1]} color="#2bd9ff" />
          <Lightformer form="rect" intensity={3} position={[0, 4, -5]} scale={[10, 0.8, 1]} color="#7b4bff" />
        </>
      );
    case 'day':
      return (
        <>
          <Lightformer form="rect" intensity={3} position={[0, 8, 0]} rotation-x={Math.PI / 2} scale={[16, 16, 1]} color="#ffffff" />
          <Lightformer form="rect" intensity={1.6} position={[-6, 2, 3]} rotation-y={Math.PI / 2} scale={[8, 5, 1]} color="#cfe6ff" />
          <Lightformer form="rect" intensity={1.4} position={[6, 2, -2]} rotation-y={-Math.PI / 2} scale={[8, 5, 1]} color="#fff0d8" />
        </>
      );
    case 'night':
      return (
        <>
          <Lightformer form="rect" intensity={1.6} position={[0, 6, -4]} scale={[10, 3, 1]} color="#6aa7ff" />
          <Lightformer form="ring" intensity={2.4} position={[0, 1, 6]} scale={3} color="#3ad0ff" />
        </>
      );
    default:
      return (
        <>
          <Lightformer form="rect" intensity={4.5} position={[0, 5, -4]} scale={[12, 4, 1]} />
          <Lightformer form="rect" intensity={2.8} position={[-5, 2, 2]} rotation-y={Math.PI / 2} scale={[7, 3, 1]} color="#bcd7ff" />
          <Lightformer form="rect" intensity={2.4} position={[5, 1.5, 3]} rotation-y={-Math.PI / 2} scale={[7, 3, 1]} color="#ffd9b0" />
          <Lightformer form="ring" intensity={2.2} position={[0, 0.8, 6]} scale={3} />
        </>
      );
  }
}

export type CamPreset = 'iso' | 'front' | 'top' | 'end';

const CAM: Record<CamPreset, { pos: [number, number, number]; target: [number, number, number] }> = {
  iso: { pos: [3.0, 1.55, 3.9], target: [0, 0.2, 0] },
  front: { pos: [0, 0.28, 4.4], target: [0, 0.22, 0] },
  top: { pos: [0, 4.6, 0.02], target: [0, 0.2, 0] },
  end: { pos: [4.2, 0.4, 0], target: [0, 0.22, 0] },
};

export interface StageApi {
  /** PNG data URL of the current frame */
  shot: () => string;
  /** fly the camera to a preset (jumps when reduced motion is requested) */
  view: (p: CamPreset) => void;
}

function Probe({ api }: { api: MutableRefObject<StageApi | null> }) {
  const { gl, scene, camera, get } = useThree();
  const goal = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  useEffect(() => {
    api.current = {
      shot: () => {
        gl.render(scene, camera);
        return gl.domElement.toDataURL('image/png');
      },
      view: (p) => {
        const c = CAM[p];
        const g = { pos: new THREE.Vector3(...c.pos), target: new THREE.Vector3(...c.target) };
        const ctl = get().controls as unknown as { target: THREE.Vector3; update: () => void } | null;
        if (prefersReducedMotion() || !ctl) {
          camera.position.copy(g.pos);
          if (ctl) {
            ctl.target.copy(g.target);
            ctl.update();
          }
          return;
        }
        goal.current = g;
      },
    };
    return () => {
      api.current = null;
    };
  }, [api, gl, scene, camera, get]);
  useFrame((_, dt) => {
    const g = goal.current;
    if (!g) return;
    const ctl = get().controls as unknown as { target: THREE.Vector3; update: () => void } | null;
    const k = 1 - Math.exp(-dt * 6);
    camera.position.lerp(g.pos, k);
    ctl?.target.lerp(g.target, k);
    ctl?.update();
    if (camera.position.distanceTo(g.pos) < 0.004) goal.current = null;
  });
  return null;
}

/** Soft round pedestal: lit in the middle, fading into the background at the rim. */
function FloorMaterial({ color }: { color: string }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uColor: { value: new THREE.Color(color) } },
        vertexShader: 'varying vec2 vP; void main(){ vP = position.xy / 3.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform vec3 uColor; varying vec2 vP;
void main() {
  float r = length(vP);
  float a = 1.0 - smoothstep(0.55, 1.0, r);
  vec3 c = uColor * (1.0 + 2.2 * (1.0 - smoothstep(0.0, 0.8, r))) + 0.012;
  gl_FragColor = vec4(c, a);
  #include <colorspace_fragment>
}`,
      }),
    [], // eslint-disable-line react-hooks/exhaustive-deps
  );
  useEffect(() => {
    mat.uniforms.uColor.value.set(color);
  }, [mat, color]);
  useEffect(() => () => mat.dispose(), [mat]);
  return <primitive object={mat} attach="material" />;
}

export interface StageProps {
  env?: EnvId;
  children?: ReactNode;
  controls?: boolean;
  autoRotate?: boolean;
  pan?: boolean;
  /** allow wheel / pinch zoom (off on scrolling pages so the wheel keeps scrolling) */
  zoom?: boolean;
  floor?: boolean;
  camera?: [number, number, number];
  target?: [number, number, number];
  fov?: number;
  minDistance?: number;
  maxDistance?: number;
  apiRef?: MutableRefObject<StageApi | null>;
  className?: string;
  /** use a transparent canvas so CSS gradients show through */
  transparent?: boolean;
}

export function Stage(p: StageProps) {
  const env = p.env ?? 'studio';
  const cfg = ENVS[env];
  return (
    <div className={p.className} style={{ position: 'absolute', inset: 0, background: cfg.gradient }}>
      <Canvas
        dpr={[1, 2]}
        gl={{ antialias: true, alpha: true, toneMapping: THREE.ACESFilmicToneMapping, preserveDrawingBuffer: false }}
        camera={{ position: p.camera ?? [3.0, 1.55, 3.9], fov: p.fov ?? 32, near: 0.05, far: 80 }}
        onCreated={({ gl }) => {
          gl.localClippingEnabled = true;
          gl.toneMappingExposure = env === 'day' ? 0.95 : 1.05;
        }}
      >
        <Environment resolution={256} frames={1}>
          <EnvLights id={env} />
        </Environment>
        <directionalLight position={[3, 5, 2.5]} intensity={env === 'day' ? 1.6 : 1.0} color={env === 'sunset' ? '#ffd2a8' : '#ffffff'} />
        <hemisphereLight args={['#bcd7ff', cfg.floor, 0.25]} />
        {p.floor !== false && (
          <group>
            <mesh rotation-x={-Math.PI / 2} position-y={-0.004}>
              <circleGeometry args={[3, 96]} />
              <FloorMaterial color={cfg.floor} />
            </mesh>
            <mesh rotation-x={-Math.PI / 2} position-y={0.0}>
              <ringGeometry args={[1.74, 1.76, 128]} />
              <meshBasicMaterial color={cfg.ring} transparent opacity={0.7} />
            </mesh>
            <ContactShadows position={[0, 0.001, 0]} opacity={env === 'day' ? 0.35 : 0.7} scale={9} blur={2.6} far={1.4} resolution={512} />
          </group>
        )}
        {p.children}
        {p.controls !== false && (
          <OrbitControls
            makeDefault
            enableDamping
            dampingFactor={0.08}
            enablePan={p.pan ?? false}
            enableZoom={p.zoom ?? true}
            minDistance={p.minDistance ?? 0.9}
            maxDistance={p.maxDistance ?? 10}
            maxPolarAngle={Math.PI / 2 - 0.03}
            autoRotate={p.autoRotate}
            autoRotateSpeed={0.9}
            target={p.target ?? [0, 0.2, 0]}
          />
        )}
        {p.apiRef && <Probe api={p.apiRef} />}
      </Canvas>
    </div>
  );
}
