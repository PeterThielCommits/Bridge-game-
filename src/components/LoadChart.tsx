import { useId } from 'react';

export interface ChartPoint {
  x: number;
  y: number;
}

/** Load–deflection chart with safe / limit / failure bands, the predicted line, recorded points and the current state. */
export function LoadChart({
  slopeMmPerKg, safeKg, failKg, maxKg, now, points, labels,
}: {
  slopeMmPerKg: number;
  safeKg: number;
  failKg: number;
  maxKg: number;
  now: ChartPoint | null;
  points: ChartPoint[];
  labels: { x: string; y: string; predicted: string; measured: string; now: string };
}) {
  const id = useId();
  const W = 340, H = 220, L = 42, B = 34, T = 12, Rr = 12;
  const yMax = Math.max(slopeMmPerKg * maxKg, ...points.map((p) => p.y), 0.5) * 1.1;
  const sx = (v: number) => L + (v / maxKg) * (W - L - Rr);
  const sy = (v: number) => H - B - (v / yMax) * (H - B - T);
  const xt = Array.from({ length: 5 }, (_, i) => Math.round((maxKg * i) / 4));
  const yt = Array.from({ length: 4 }, (_, i) => (yMax * i) / 3);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="load-chart" role="img" aria-label={`${labels.y} / ${labels.x}`}>
      <defs>
        <clipPath id={id}><rect x={L} y={T} width={W - L - Rr} height={H - B - T} /></clipPath>
      </defs>
      <g clipPath={`url(#${id})`}>
        <rect x={sx(0)} y={T} width={sx(safeKg) - sx(0)} height={H - B - T} fill="rgba(74,222,128,.10)" />
        <rect x={sx(safeKg)} y={T} width={sx(failKg) - sx(safeKg)} height={H - B - T} fill="rgba(255,210,63,.11)" />
        <rect x={sx(failKg)} y={T} width={W - Rr - sx(failKg)} height={H - B - T} fill="rgba(255,77,94,.13)" />
        <line x1={sx(0)} y1={sy(0)} x2={sx(maxKg)} y2={sy(slopeMmPerKg * maxKg)} stroke="#3ad0ff" strokeWidth="2" />
      </g>
      {xt.map((v) => (
        <g key={`x${v}`}>
          <line x1={sx(v)} y1={H - B} x2={sx(v)} y2={H - B + 4} stroke="#6c7a90" />
          <text x={sx(v)} y={H - B + 15} textAnchor="middle" fontSize="9" fill="#a2afc3" fontFamily="var(--font-mono)">{v}</text>
        </g>
      ))}
      {yt.map((v) => (
        <g key={`y${v}`}>
          <line x1={L - 4} y1={sy(v)} x2={L} y2={sy(v)} stroke="#6c7a90" />
          <line x1={L} y1={sy(v)} x2={W - Rr} y2={sy(v)} stroke="rgba(150,185,235,.08)" />
          <text x={L - 7} y={sy(v) + 3} textAnchor="end" fontSize="9" fill="#a2afc3" fontFamily="var(--font-mono)">{v.toFixed(1)}</text>
        </g>
      ))}
      <line x1={L} y1={H - B} x2={W - Rr} y2={H - B} stroke="#6c7a90" />
      <line x1={L} y1={T} x2={L} y2={H - B} stroke="#6c7a90" />
      <text x={(L + W - Rr) / 2} y={H - 4} textAnchor="middle" fontSize="9.5" fill="#6c7a90">{labels.x}</text>
      <text transform={`translate(10 ${(T + H - B) / 2}) rotate(-90)`} textAnchor="middle" fontSize="9.5" fill="#6c7a90">{labels.y}</text>
      {points.map((p, i) => (
        <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r="4" fill="#ff7a1a" stroke="#05070a" strokeWidth="1.5"><title>{`${labels.measured}: ${p.x} kg → ${p.y} mm`}</title></circle>
      ))}
      {now && (
        <g>
          <line x1={sx(now.x)} y1={H - B} x2={sx(now.x)} y2={sy(now.y)} stroke="#fff" strokeDasharray="3 3" />
          <circle cx={sx(now.x)} cy={sy(now.y)} r="5" fill="#fff" stroke="#3ad0ff" strokeWidth="2"><title>{labels.now}</title></circle>
        </g>
      )}
    </svg>
  );
}
