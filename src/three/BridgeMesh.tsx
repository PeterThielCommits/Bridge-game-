import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { deform, getHalfIndex, getSplitIndex, SCALE, type BridgeData, type DeformOpts } from './bridgeData';
import { paint, type PaintMode } from './paint';
import { GEO } from '../engineering/geometry';

export type Finish = 'matte' | 'satin' | 'gloss' | 'metal' | 'glass' | 'glow' | 'print';
export type ViewMode = 'solid' | 'wire' | 'xray' | 'blueprint';
export type ClipAxis = 'x' | 'y' | 'z';

const FINISH: Record<Finish, Partial<THREE.MeshPhysicalMaterialParameters> & { lines?: boolean }> = {
  matte: { roughness: 0.9, metalness: 0, clearcoat: 0, envMapIntensity: 0.8 },
  satin: { roughness: 0.46, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.3, envMapIntensity: 1.35 },
  gloss: { roughness: 0.2, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.3 },
  metal: { roughness: 0.26, metalness: 1, clearcoat: 0.3, clearcoatRoughness: 0.2, envMapIntensity: 1.5 },
  glass: { roughness: 0.06, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, transparent: true, opacity: 0.55, envMapIntensity: 2.2 },
  glow: { roughness: 0.5, metalness: 0, clearcoat: 0.2, envMapIntensity: 0.9 },
  print: { roughness: 0.55, metalness: 0, clearcoat: 0.12, clearcoatRoughness: 0.5, envMapIntensity: 1, lines: true },
};

export interface BridgeMeshProps {
  data: BridgeData;
  /** low-poly twin used for wire / blueprint / x-ray (falls back to `data`) */
  lod?: BridgeData | null;
  color?: string;
  finish?: Finish;
  view?: ViewMode;
  paintMode?: PaintMode;
  partColors?: string[];
  util?: number[];
  deform?: DeformOpts;
  clip?: { axis: ClipAxis; pos: number } | null;
  /** current print height in scene units (layer simulation) */
  printY?: number | null;
  hueCycle?: boolean;
  /** extra top-plane bracing as in the FEA study */
  bracing?: boolean;
  /** render only one side of the fracture line (collapse animation) */
  half?: 'left' | 'right';
}

interface Patch {
  uHotY: { value: number };
  uLayer: { value: number };
  uLines: { value: number };
}

function makeMaterial(patch: Patch) {
  const mat = new THREE.MeshPhysicalMaterial({ color: '#0b0c0f', vertexColors: true, side: THREE.FrontSide });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uHotY = patch.uHotY;
    s.uniforms.uLayer = patch.uLayer;
    s.uniforms.uLines = patch.uLines;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vWY;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWY = (modelMatrix * vec4(transformed, 1.0)).y;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vWY;\nuniform float uHotY;\nuniform float uLayer;\nuniform float uLines;')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        if (uLines > 0.5) {
          float ly = vWY / uLayer;
          float s = sin(ly * 6.2831853);
          float fade = 1.0 - smoothstep(0.35, 0.9, fwidth(ly));
          vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
          normal = normalize(normal + upV * s * 0.14 * fade * (1.0 - abs(dot(normal, upV))));
        }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        if (uHotY > 0.0) {
          float hot = smoothstep(uHotY - 0.016, uHotY, vWY);
          totalEmissiveRadiance += vec3(1.0, 0.42, 0.08) * hot * 2.4;
        }`,
      );
  };
  mat.customProgramCacheKey = () => 'truss50-bridge-v1';
  return mat;
}

const XRAY_VS = `varying vec3 vN; varying vec3 vV;
void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`;
const XRAY_FS = `uniform vec3 uColor; varying vec3 vN; varying vec3 vV;
void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0); gl_FragColor = vec4(uColor * (0.25 + 1.7 * f), 0.05 + 0.8 * f); }`;

const NO_DEFORM: DeformOpts = {};

function useDeformedGeometry(data: BridgeData, opts: DeformOpts, paintMode: PaintMode, partColors?: string[], util?: number[], half?: 'left' | 'right') {
  const geom = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(data.rest.slice(), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', data.geometry.getAttribute('normal'));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(data.count * 3).fill(1), 3).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(data.geometry.index);
    g.boundingBox = data.geometry.boundingBox!.clone().expandByScalar(0.6);
    g.boundingSphere = data.geometry.boundingSphere!.clone();
    g.boundingSphere.radius += 0.8;
    return g;
  }, [data]);
  useLayoutEffect(() => {
    const p = geom.getAttribute('position') as THREE.BufferAttribute;
    const moving = !!opts.u || !!opts.buckle || !!opts.explode;
    if (moving) deform(data, p.array as Float32Array, opts);
    else (p.array as Float32Array).set(data.rest);
    p.needsUpdate = true;
  }, [geom, data, opts.u, opts.exaggeration, opts.buckle, opts.explode]); // eslint-disable-line react-hooks/exhaustive-deps
  const exploded = (opts.explode ?? 0) > 0.001;
  useLayoutEffect(() => {
    geom.setIndex(half ? getHalfIndex(data, half) : exploded ? getSplitIndex(data) : data.geometry.index);
  }, [geom, data, exploded, half]);
  useLayoutEffect(() => {
    paint(data, geom.getAttribute('color') as THREE.BufferAttribute, { mode: paintMode, partColors, util });
  }, [geom, data, paintMode, partColors, util]);
  return geom;
}

/** Brace members (top-plane X-bracing from the FEA study) as simple boxes. */
function Bracing() {
  const items = useMemo(() => {
    const out: Array<{ pos: [number, number, number]; rot: number; len: number }> = [];
    const half = (GEO.widthMm / 2 - 4.4) * SCALE; // inner face of the chords
    const y = (GEO.zTopMm + 1) * SCALE;
    for (let k = 0; k < 5; k++) {
      const x0 = (GEO.panelMm / 2 + k * GEO.panelMm - 125) * SCALE;
      const x1 = x0 + GEO.panelMm * SCALE;
      const dx = x1 - x0;
      const dz = 2 * half;
      const len = Math.hypot(dx, dz);
      for (const s of [1, -1]) out.push({ pos: [(x0 + x1) / 2, y, 0], rot: s * Math.atan2(dz, dx), len });
    }
    return out;
  }, []);
  return (
    <group>
      {items.map((b, i) => (
        <mesh key={i} position={b.pos} rotation={[0, b.rot, 0]}>
          <boxGeometry args={[b.len, 0.02, 0.024]} />
          <meshStandardMaterial color="#ff7a1a" emissive="#ff4d00" emissiveIntensity={0.55} roughness={0.4} />
        </mesh>
      ))}
    </group>
  );
}

export function BridgeMesh(props: BridgeMeshProps) {
  const { data, lod, color = '#0b0c0f', finish = 'satin', view = 'solid', paintMode = 'plain', partColors, util, clip, printY, hueCycle, bracing } = props;
  const dOpts = props.deform ?? {};
  const explodedView = (dOpts.explode ?? 0) > 0.001;
  const wireData = lod ?? data;
  const geom = useDeformedGeometry(data, dOpts, paintMode, partColors, paintMode === 'stress' ? util : undefined, props.half);
  // the low-poly copy is only drawn in wire / x-ray / blueprint views: do not deform it while the solid view is shown
  const wireGeom = useDeformedGeometry(wireData, view === 'solid' ? NO_DEFORM : dOpts, 'plain');
  const patch = useRef<Patch>({ uHotY: { value: 0 }, uLayer: { value: 0.002 }, uLines: { value: 0 } });
  const mat = useMemo(() => makeMaterial(patch.current), []);
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, -1, 0), 10), []);
  const isBlueprint = view === 'blueprint';
  const edges = useMemo(() => (isBlueprint ? new THREE.EdgesGeometry(wireData.geometry, 26) : null), [wireData, isBlueprint]);
  const xrayMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: XRAY_VS,
        fragmentShader: XRAY_FS,
        uniforms: { uColor: { value: new THREE.Color('#3ad0ff') } },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  const clipOn = !!clip || (printY != null && printY > 0);
  useEffect(() => {
    if (clip) {
      const n = clip.axis === 'x' ? new THREE.Vector3(-1, 0, 0) : clip.axis === 'y' ? new THREE.Vector3(0, -1, 0) : new THREE.Vector3(0, 0, -1);
      plane.set(n, clip.pos);
    } else if (printY != null && printY > 0) {
      plane.set(new THREE.Vector3(0, -1, 0), printY);
    }
  }, [clip, printY, plane]);

  useEffect(() => {
    const f = FINISH[finish];
    const { lines, ...rest } = f;
    mat.setValues({ roughness: 0.5, metalness: 0, clearcoat: 0, clearcoatRoughness: 0, transparent: false, opacity: 1, envMapIntensity: 1, ...rest });
    // vertex colours multiply the base colour: painted modes need a white base
    mat.color.set(paintMode === 'plain' ? color : '#ffffff');
    mat.emissive.set(finish === 'glow' ? color : '#000000');
    mat.emissiveIntensity = finish === 'glow' ? 1.25 : 0;
    mat.depthWrite = finish !== 'glass';
    mat.side = finish === 'glass' || explodedView ? THREE.DoubleSide : THREE.FrontSide;
    patch.current.uLines.value = lines ? 1 : 0;
    mat.needsUpdate = true;
  }, [finish, color, paintMode, explodedView, mat]);
  useEffect(() => {
    mat.clippingPlanes = clipOn ? [plane] : [];
    mat.needsUpdate = true;
    patch.current.uHotY.value = printY != null && printY > 0 ? printY : 0;
  }, [clipOn, printY, plane, mat]);

  const hue = useRef(0);
  useFrame((_, dt) => {
    if (!hueCycle || paintMode !== 'plain') return;
    hue.current = (hue.current + dt * 0.12) % 1;
    mat.color.setHSL(hue.current, 0.85, 0.5);
    if (finish === 'glow') mat.emissive.copy(mat.color);
  });
  useEffect(() => () => mat.dispose(), [mat]);

  return (
    <group>
      {view === 'solid' && (
        <>
          <mesh geometry={geom} material={mat} frustumCulled={false} />
          {clipOn && (
            <mesh geometry={geom} frustumCulled={false}>
              <meshBasicMaterial color="#ff7a1a" side={THREE.BackSide} clippingPlanes={[plane]} />
            </mesh>
          )}
        </>
      )}
      {view === 'wire' && (
        <mesh geometry={wireGeom} frustumCulled={false}>
          <meshBasicMaterial color={color === '#0b0c0f' ? '#3ad0ff' : color} wireframe transparent opacity={0.55} />
        </mesh>
      )}
      {view === 'xray' && <mesh geometry={wireGeom} material={xrayMat} frustumCulled={false} />}
      {view === 'blueprint' && (
        <>
          <mesh geometry={wireGeom} frustumCulled={false}>
            <meshBasicMaterial color="#0a2236" polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1} />
          </mesh>
          {edges && (
            <lineSegments geometry={edges}>
              <lineBasicMaterial color="#3ad0ff" />
            </lineSegments>
          )}
        </>
      )}
      {bracing && <Bracing />}
    </group>
  );
}
