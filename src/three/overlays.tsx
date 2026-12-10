import { Html, Line } from '@react-three/drei';
import { GEO } from '../engineering/geometry';
import '../styles/overlays.css';

const SW = 0.01;

/** Dimension annotations drawn in the scene. */
export function Dims() {
  const L = 1.35, H = GEO.heightMm * SW, W = (GEO.widthMm / 2) * SW;
  const tag = (txt: string) => <Html center className="dim-tag" zIndexRange={[5, 0]}>{txt}</Html>;
  const col = '#3ad0ff';
  return (
    <group>
      <Line points={[[-L, 0, W + 0.1], [L, 0, W + 0.1]]} color={col} lineWidth={1.4} />
      <Line points={[[-L, -0.025, W + 0.1], [-L, 0.025, W + 0.1]]} color={col} lineWidth={1.4} />
      <Line points={[[L, -0.025, W + 0.1], [L, 0.025, W + 0.1]]} color={col} lineWidth={1.4} />
      <group position={[0, 0.0, W + 0.1]}>{tag('270 mm')}</group>
      <Line points={[[L + 0.1, 0, W], [L + 0.1, H, W]]} color={col} lineWidth={1.4} />
      <group position={[L + 0.1, H / 2, W]}>{tag('44 mm')}</group>
      <Line points={[[-L - 0.1, 0, -W], [-L - 0.1, 0, W]]} color={col} lineWidth={1.4} />
      <group position={[-L - 0.1, 0, 0]}>{tag('54.4 mm')}</group>
      <Line points={[[-1.25, H + 0.07, W], [1.25, H + 0.07, W]]} color="#ff7a1a" lineWidth={1.2} dashed dashSize={0.04} gapSize={0.03} />
      <group position={[0, H + 0.07, W]}>{tag('L = 250 mm')}</group>
    </group>
  );
}

/** The weight standing on the deck; follows the deflected bottom chord. */
export function LoadBlock({ kg, xMm, lift, unit }: { kg: number; xMm: number; lift: number; unit: string }) {
  const h = Math.min(0.28, 0.035 + 0.026 * Math.cbrt(kg));
  const w = Math.min(0.34, 0.1 + 0.05 * Math.cbrt(kg));
  const x = (xMm - 125) * SW;
  return (
    <group position={[x, GEO.zBottomMm * SW + lift + h / 2, 0]}>
      <mesh castShadow>
        <boxGeometry args={[w * 0.9, h, w]} />
        <meshStandardMaterial color="#9aa6b8" metalness={0.85} roughness={0.32} />
      </mesh>
      <mesh position={[0, h / 2 + 0.004, 0]}>
        <boxGeometry args={[w * 0.5, 0.008, w * 0.5]} />
        <meshStandardMaterial color="#ff7a1a" emissive="#ff4d00" emissiveIntensity={0.5} />
      </mesh>
      <Html center position={[0, h / 2 + 0.06, 0]} className="dim-tag dim-tag-load" zIndexRange={[5, 0]}>
        {kg % 1 === 0 ? kg : kg.toFixed(1)} {unit}
      </Html>
    </group>
  );
}
