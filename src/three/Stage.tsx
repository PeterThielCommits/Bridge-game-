import { useEffect, type MutableRefObject, type ReactNode } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';

export type EnvId = 'studio' | 'sunset' | 'neon' | 'day' | 'night';

export const ENVS: Record<EnvId, { bg: string; gradient: string; ring: string; floor: string }> = {
  studio: { bg: '#080b11', gradient: 'radial-gradient(120% 90% at 50% 20%, #17202e 0%, #080b11 62%)', ring: '#ff7a1a', floor: '#0c1119' },
  sunset: { bg: '#150c16', gradient: 'radial-gradient(120% 90% at 50% 100%, #ff7a3d55 0%, #2a1230 45%, #0d0912 100%)', ring: '#ffb066', floor: '#1a0f1c' },
  neon: { bg: '#04050d', gradient: 'radial-gradient(100% 80% at 20% 10%, #1a0f4a 0%, #04050d 60%)', ring: '#ff2bd6', floor: '#080818' },
  day: { bg: '#cfe0f1', gradient: 'linear-gradient(180deg, #9ec7ee 0%, #dcebf8 62%, #f4f8fc 100%)', ring: '#2b7bd6', floor: '#c7d3df' },
  night: { bg: '#02030a', gradient: 'radial-gradient(120% 90% at 50% 0%, #0b1330 0%, #02030a 66%)', ring: '#3ad0ff', floor: '#05070f' },
};

function EnvLights({ id }: { id: EnvId }) {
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

export interface StageApi {
  shot: () => string;
}

function Probe({ api }: { api: MutableRefObject<StageApi | null> }) {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    api.current = {
      shot: () => {
        gl.render(scene, camera);
        return gl.domElement.toDataURL('image/png');
      },
    };
    return () => {
      api.current = null;
    };
  }, [api, gl, scene, camera]);
  return null;
}

export interface StageProps {
  env?: EnvId;
  children?: ReactNode;
  controls?: boolean;
  autoRotate?: boolean;
  pan?: boolean;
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
        camera={{ position: p.camera ?? [2.6, 1.35, 3.3], fov: p.fov ?? 32, near: 0.05, far: 80 }}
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
              <circleGeometry args={[3.4, 96]} />
              <meshStandardMaterial color={cfg.floor} roughness={0.38} metalness={0.5} envMapIntensity={0.6} />
            </mesh>
            <mesh rotation-x={-Math.PI / 2} position-y={0.0}>
              <ringGeometry args={[3.36, 3.4, 128]} />
              <meshBasicMaterial color={cfg.ring} />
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
            minDistance={p.minDistance ?? 0.9}
            maxDistance={p.maxDistance ?? 9}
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
