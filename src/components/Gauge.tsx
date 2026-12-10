/** Dial gauge (indicator) reading a deflection in mm, like the one used on a real test stand. */
export function Gauge({ value, max = 6, unit = 'mm', label }: { value: number; max?: number; unit?: string; label: string }) {
  const v = Math.min(Math.max(value, 0), max);
  const a = -135 + (v / max) * 270;
  const ticks = Array.from({ length: 31 }, (_, i) => i);
  const R = 52;
  const pt = (deg: number, r: number) => [60 + r * Math.sin((deg * Math.PI) / 180), 60 - r * Math.cos((deg * Math.PI) / 180)];
  return (
    <svg viewBox="0 0 120 120" role="img" aria-label={`${label}: ${value.toFixed(2)} ${unit}`} className="gauge">
      <circle cx="60" cy="60" r="58" fill="#0a0f16" stroke="rgba(150,185,235,.3)" strokeWidth="2" />
      <circle cx="60" cy="60" r="54" fill="none" stroke="rgba(150,185,235,.12)" />
      {ticks.map((i) => {
        const deg = -135 + (i / 30) * 270;
        const major = i % 5 === 0;
        const [x1, y1] = pt(deg, major ? R - 9 : R - 5);
        const [x2, y2] = pt(deg, R);
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={major ? '#e9eef6' : '#6c7a90'} strokeWidth={major ? 1.6 : 1} />;
      })}
      {[0, 1, 2, 3, 4, 5, 6].filter((n) => n <= max).map((n) => {
        const [x, y] = pt(-135 + (n / max) * 270, R - 17);
        return (
          <text key={n} x={x} y={y + 3} textAnchor="middle" fontSize="8" fill="#a2afc3" fontFamily="var(--font-mono)">
            {n}
          </text>
        );
      })}
      <text x="60" y="88" textAnchor="middle" fontSize="8" fill="#6c7a90" fontFamily="var(--font-mono)">{unit}</text>
      <g style={{ transform: `rotate(${a}deg)`, transformOrigin: '60px 60px', transition: 'transform 0.25s cubic-bezier(.22,1,.36,1)' }}>
        <line x1="60" y1="66" x2="60" y2="16" stroke="#ff7a1a" strokeWidth="2.2" strokeLinecap="round" />
      </g>
      <circle cx="60" cy="60" r="4.5" fill="#ff7a1a" />
      <circle cx="60" cy="60" r="1.8" fill="#0a0f16" />
    </svg>
  );
}
