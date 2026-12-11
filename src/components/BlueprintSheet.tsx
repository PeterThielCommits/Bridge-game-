import { forwardRef, type SVGProps } from 'react';
import bp from '../data/blueprint.json';
import { GEO } from '../engineering/geometry';
import { useT } from '../i18n';

export type Theme = 'paper' | 'blueprint';
export interface Layers {
  dims: boolean;
  hatch: boolean;
  centre: boolean;
  cut: boolean;
}

/** A3 landscape, millimetres. Everything below is placed in sheet millimetres: the SVG scales it to the screen. */
export const SHEET = { w: 420, h: 297 };
export const PLACE = {
  front: { x: 45, y: 40 },
  top: { x: 45, y: 114 },
  end: { x: 338, y: 40 },
  secA: { x: 30, y: 192 },
  secB: { x: 150, y: 192 },
  secScale: 2,
};

const PAL = {
  paper: { bg: '#f6f4ec', line: '#15171c', dim: '#17608f', hatch: '#6d7380', cut: '#b8321f', mute: '#565c6b' },
  blueprint: { bg: '#0f3f7a', line: '#eaf6ff', dim: '#9fe1ff', hatch: '#6fb4e6', cut: '#ffd23f', mute: '#a9cdea' },
} as const;

const MONO = "'JetBrains Mono Variable','JetBrains Mono',ui-monospace,Menlo,Consolas,monospace";
const SANS = "'Inter Variable',Inter,system-ui,Helvetica,Arial,sans-serif";
const FS = 3.5; // ISO 3098 lettering height for dimensions, mm

function wrap(s: string, max: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const w of s.split(' ')) {
    if (line && (line + ' ' + w).length > max) {
      out.push(line);
      line = w;
    } else line = line ? `${line} ${w}` : w;
  }
  if (line) out.push(line);
  return out;
}

interface Pal {
  bg: string;
  line: string;
  dim: string;
  hatch: string;
  cut: string;
  mute: string;
}

function Arrow({ x, y, dir, c }: { x: number; y: number; dir: number; c: string }) {
  const L = 3, W = 0.55;
  const bx = x - L * Math.cos(dir), by = y - L * Math.sin(dir);
  const nx = -Math.sin(dir) * W, ny = Math.cos(dir) * W;
  return <polygon points={`${x},${y} ${bx + nx},${by + ny} ${bx - nx},${by - ny}`} fill={c} />;
}

/** Horizontal dimension between x1 and x2 drawn at height y; the extension lines start at yRef. */
function HDim({ x1, x2, y, yRef, label, p, at = 0.5 }: { x1: number; x2: number; y: number; yRef: number; label: string; p: Pal; at?: number }) {
  const s = y > yRef ? 1 : -1;
  return (
    <g stroke={p.dim} strokeWidth={0.18} fill="none">
      <line x1={x1} x2={x1} y1={yRef + s * 1.5} y2={y + s * 2} />
      <line x1={x2} x2={x2} y1={yRef + s * 1.5} y2={y + s * 2} />
      <line x1={x1} x2={x2} y1={y} y2={y} />
      <Arrow x={x1} y={y} dir={Math.PI} c={p.dim} />
      <Arrow x={x2} y={y} dir={0} c={p.dim} />
      <text x={x1 + (x2 - x1) * at} y={y - 1.1} textAnchor="middle" fill={p.dim} stroke="none" fontSize={FS} fontFamily={MONO}>{label}</text>
    </g>
  );
}

/** Vertical dimension between y1 and y2 drawn at x; the extension lines start at xRef. */
function VDim({ y1, y2, x, xRef, label, p }: { y1: number; y2: number; x: number; xRef: number; label: string; p: Pal }) {
  const s = x > xRef ? 1 : -1;
  const my = (y1 + y2) / 2;
  return (
    <g stroke={p.dim} strokeWidth={0.18} fill="none">
      <line y1={y1} y2={y1} x1={xRef + s * 1.5} x2={x + s * 2} />
      <line y1={y2} y2={y2} x1={xRef + s * 1.5} x2={x + s * 2} />
      <line x1={x} x2={x} y1={y1} y2={y2} />
      <Arrow x={x} y={y1} dir={-Math.PI / 2} c={p.dim} />
      <Arrow x={x} y={y2} dir={Math.PI / 2} c={p.dim} />
      <text x={x - 1.1} y={my} textAnchor="middle" fill={p.dim} stroke="none" fontSize={FS} fontFamily={MONO} transform={`rotate(-90 ${x - 1.1} ${my})`}>{label}</text>
    </g>
  );
}

function Centre({ x1, y1, x2, y2, p }: { x1: number; y1: number; x2: number; y2: number; p: Pal }) {
  return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={p.line} strokeWidth={0.18} strokeDasharray="8 1.5 1.2 1.5" />;
}

function Caption({ x, y, text, sub, p }: { x: number; y: number; text: string; sub?: string; p: Pal }) {
  return (
    <text x={x} y={y} fill={p.line} fontFamily={SANS} fontSize={4.6} fontWeight={700}>
      {text}
      {sub && <tspan fill={p.mute} fontFamily={MONO} fontWeight={400} fontSize={3.4}>{`   ${sub}`}</tspan>}
    </text>
  );
}

function CutLine({ x, y1, y2, letter, p }: { x: number; y1: number; y2: number; letter: string; p: Pal }) {
  const e = 5;
  return (
    <g stroke={p.cut} fill={p.cut}>
      <line x1={x} x2={x} y1={y1 + e} y2={y2 - e} strokeWidth={0.18} strokeDasharray="8 1.5 1.2 1.5" />
      <line x1={x} x2={x} y1={y1} y2={y1 + e} strokeWidth={0.7} />
      <line x1={x} x2={x} y1={y2 - e} y2={y2} strokeWidth={0.7} />
      <Arrow x={x - 6} y={y1} dir={Math.PI} c={p.cut} />
      <line x1={x} x2={x - 6} y1={y1} y2={y1} strokeWidth={0.3} />
      <Arrow x={x - 6} y={y2} dir={Math.PI} c={p.cut} />
      <line x1={x} x2={x - 6} y1={y2} y2={y2} strokeWidth={0.3} />
      <text x={x + 2} y={y1 + 1.2} stroke="none" fontSize={4.6} fontWeight={700} fontFamily={SANS}>{letter}</text>
      <text x={x + 2} y={y2 + 1.2} stroke="none" fontSize={4.6} fontWeight={700} fontFamily={SANS}>{letter}</text>
    </g>
  );
}

function TitleBlock({ p }: { p: Pal }) {
  const { t, n } = useT();
  const x0 = 262, y0 = 247, w = 148, h = 40;
  const cells: Array<[string, string]> = [
    [t('blueprint.tb.material'), 'PETG'],
    [t('blueprint.tb.mass'), `${n(GEO.massPrintedG, 0)} ${t('unit.g')}`],
    [t('blueprint.tb.scale'), '1:1 · 2:1'],
    [t('blueprint.tb.sheet'), '1 / 1'],
  ];
  const cw = w / 4;
  return (
    <g stroke={p.line} strokeWidth={0.5} fill="none">
      <rect x={x0} y={y0} width={w} height={h} />
      <line x1={x0} x2={x0 + w} y1={y0 + 15} y2={y0 + 15} />
      <line x1={x0} x2={x0 + w} y1={y0 + 27.5} y2={y0 + 27.5} />
      {[1, 2, 3].map((i) => <line key={i} x1={x0 + cw * i} x2={x0 + cw * i} y1={y0 + 15} y2={y0 + 27.5} strokeWidth={0.25} />)}
      <line x1={x0 + 62} x2={x0 + 62} y1={y0 + 27.5} y2={y0 + h} strokeWidth={0.25} />
      <line x1={x0 + 100} x2={x0 + 100} y1={y0 + 27.5} y2={y0 + h} strokeWidth={0.25} />
      <g stroke="none" fill={p.line}>
        <text x={x0 + 4} y={y0 + 9.6} fontSize={5.6} fontWeight={700} fontFamily={SANS}>{t('blueprint.tb.title')}</text>
        {cells.map(([k, v], i) => (
          <g key={k}>
            <text x={x0 + cw * i + 2.5} y={y0 + 19} fontSize={2.3} fill={p.mute} fontFamily={MONO}>{k.toUpperCase()}</text>
            <text x={x0 + cw * i + 2.5} y={y0 + 25.2} fontSize={3.6} fontFamily={MONO}>{v}</text>
          </g>
        ))}
        <text x={x0 + 2.5} y={y0 + 31} fontSize={2.3} fill={p.mute} fontFamily={MONO}>{t('blueprint.tb.doc').toUpperCase()}</text>
        <text x={x0 + 2.5} y={y0 + 37} fontSize={3.8} fontFamily={MONO}>T50-01</text>
        <text x={x0 + 64.5} y={y0 + 31} fontSize={2.3} fill={p.mute} fontFamily={MONO}>{t('blueprint.tb.units').toUpperCase()}</text>
        <text x={x0 + 64.5} y={y0 + 37} fontSize={3.8} fontFamily={MONO}>{t('blueprint.tb.mm')}</text>
      </g>
      {/* first-angle projection symbol: truncated cone seen from the front (left) and from the side (right) */}
      <g strokeWidth={0.35} transform={`translate(${x0 + 104} ${y0 + 31.5}) scale(0.82)`}>
        <title>{t('blueprint.tb.proj')}</title>
        <polygon points="0,2 0,8 9,10 9,0" />
        <line x1={4.5} x2={4.5} y1={-1} y2={11} strokeWidth={0.2} strokeDasharray="3 0.8 0.6 0.8" />
        <circle cx={22} cy={5} r={5} />
        <circle cx={22} cy={5} r={2.8} />
        <line x1={15} x2={29} y1={5} y2={5} strokeWidth={0.2} strokeDasharray="3 0.8 0.6 0.8" />
      </g>
    </g>
  );
}

export interface SheetProps extends Omit<SVGProps<SVGSVGElement>, 'viewBox'> {
  theme: Theme;
  layers: Layers;
  viewBox: string;
  /** unique suffix of the hatch pattern id, so two sheets can live on one page */
  uid?: string;
}

export const BlueprintSheet = forwardRef<SVGSVGElement, SheetProps>(function BlueprintSheet({ theme, layers, viewBox, uid = 'main', ...rest }, ref) {
  const { t, n } = useT();
  const p = PAL[theme];
  const f = bp.front, tp = bp.top, e = bp.end, a = bp.section_rib, b = bp.section_chord;
  const { front, top, end, secA, secB, secScale: S } = PLACE;
  const A = t('blueprint.secA').split('–')[0];
  const B = t('blueprint.secB').split('–')[0];
  const x0 = f.x0; // model x of the left edge of the views (−10 mm)
  const px = (modelX: number) => front.x + modelX - x0; // sheet x of a model x in the front view
  const pitch = GEO.panelMm;

  const outline = { fill: 'none', stroke: p.line, strokeWidth: 0.5, strokeLinejoin: 'round' as const };
  const notes = [t('blueprint.n1'), t('blueprint.n2', { m: n(GEO.massModelG, 1), p: n(GEO.massPrintedG, 0) }), t('blueprint.n3'), t('blueprint.n4')];
  const noteLines = notes.flatMap((s, i) => wrap(`${i + 1}. ${s}`, 74).map((l, k) => (k ? `   ${l}` : l)));

  const section = (d: string, ox: number, oy: number, x0s: number, w: number, h: number, hatch: boolean) => (
    <g transform={`translate(${ox} ${oy}) scale(${S})`}>
      <path d={d} transform={`translate(${-x0s} 0)`} fill={hatch ? `url(#bp-hatch-${uid})` : 'none'} fillRule="evenodd" stroke={p.line} strokeWidth={0.5 / S} strokeLinejoin="round" />
      {layers.centre && (
        <g stroke={p.line} strokeWidth={0.18 / S} strokeDasharray="4 0.8 0.6 0.8">
          <line x1={w / 2} x2={w / 2} y1={-2.5} y2={h + 2.5} />
          <line x1={-2.5} x2={w + 2.5} y1={h / 2} y2={h / 2} />
        </g>
      )}
    </g>
  );

  const dimsFront = (
    <g>
      <HDim x1={front.x} x2={front.x + f.w} y={front.y + f.h + 15} yRef={front.y + f.h} label={n(f.w, 0)} p={p} />
      <HDim x1={px(0)} x2={px(250)} y={front.y + f.h + 8} yRef={front.y + f.h} label={`${n(GEO.spanMm, 0)}  (6 × ${n(pitch, 2)})`} p={p} />
      <VDim y1={front.y} y2={front.y + f.h} x={front.x - 9} xRef={front.x} label={n(f.h, 0)} p={p} />
      <VDim y1={front.y + (f.h - GEO.zTopMm)} y2={front.y + (f.h - GEO.zBottomMm)} x={front.x - 17} xRef={front.x + 8} label={n(GEO.clearHeightMm, 0)} p={p} />
      {/* 60° between the bottom chord and the first diagonal */}
      <g stroke={p.dim} strokeWidth={0.18} fill="none">
        <path d={`M ${px(0) + 12},${front.y + f.h - GEO.zBottomMm} A 12 12 0 0 0 ${px(0) + 12 * Math.cos(Math.PI / 3)},${front.y + f.h - GEO.zBottomMm - 12 * Math.sin(Math.PI / 3)}`} />
        <text x={px(0) + 14} y={front.y + f.h - GEO.zBottomMm - 5.5} fill={p.dim} stroke="none" fontSize={FS} fontFamily={MONO}>{`${GEO.angleDeg}°`}</text>
      </g>
      <text x={px(125)} y={front.y - 4.5} textAnchor="middle" fill={p.mute} fontSize={2.8} fontFamily={MONO}>{t('blueprint.hookRib')}</text>
    </g>
  );

  const dimsTop = (
    <g>
      <VDim y1={top.y} y2={top.y + tp.h} x={top.x + tp.w + 10} xRef={top.x + tp.w} label={n(tp.h, 1)} p={p} />
      <HDim x1={top.x} x2={top.x + tp.w} y={top.y + tp.h + 8} yRef={top.y + tp.h} label={n(tp.w, 0)} p={p} at={0.12} />
    </g>
  );

  const dimsEnd = (
    <g>
      <HDim x1={end.x} x2={end.x + e.w} y={end.y + e.h + 8} yRef={end.y + e.h} label={n(e.w, 1)} p={p} />
      <VDim y1={end.y} y2={end.y + e.h} x={end.x + e.w + 9} xRef={end.x + e.w} label={n(e.h, 0)} p={p} />
    </g>
  );

  return (
    <svg ref={ref} xmlns="http://www.w3.org/2000/svg" viewBox={viewBox} fontFamily={SANS} {...rest}>
      <defs>
        <pattern id={`bp-hatch-${uid}`} patternUnits="userSpaceOnUse" width={1.3} height={1.3} patternTransform="rotate(45)">
          <line x1={0} y1={0} x2={0} y2={1.3} stroke={p.hatch} strokeWidth={0.16} />
        </pattern>
      </defs>
      <rect x={0} y={0} width={SHEET.w} height={SHEET.h} fill={p.bg} />
      <rect x={20} y={10} width={390} height={277} fill="none" stroke={p.line} strokeWidth={0.7} />

      {/* ── front view */}
      <g transform={`translate(${front.x} ${front.y})`}>
        <path d={f.d} {...outline} />
      </g>
      <Caption x={front.x} y={front.y - 12} text={t('blueprint.v.front')} sub="1:1" p={p} />
      {layers.centre && (
        <g>
          <Centre x1={px(125)} y1={front.y - 3} x2={px(125)} y2={front.y + f.h + 3} p={p} />
          <Centre x1={front.x - 3} y1={front.y + f.h / 2} x2={front.x + f.w + 3} y2={front.y + f.h / 2} p={p} />
        </g>
      )}
      {layers.dims && dimsFront}

      {/* ── top view */}
      <g transform={`translate(${top.x} ${top.y})`}>
        <path d={tp.d} {...outline} />
      </g>
      <Caption x={top.x} y={top.y - 8} text={t('blueprint.v.top')} sub="1:1" p={p} />
      {layers.centre && (
        <g>
          <Centre x1={px(125)} y1={top.y - 3} x2={px(125)} y2={top.y + tp.h + 3} p={p} />
          <Centre x1={top.x - 3} y1={top.y + tp.h / 2} x2={top.x + tp.w + 3} y2={top.y + tp.h / 2} p={p} />
        </g>
      )}
      {layers.cut && (
        <g>
          <CutLine x={px(125)} y1={top.y - 7} y2={top.y + tp.h + 7} letter={A} p={p} />
          <CutLine x={px(52)} y1={top.y - 7} y2={top.y + tp.h + 7} letter={B} p={p} />
        </g>
      )}
      {layers.dims && dimsTop}

      {/* ── left view (first angle: to the right of the front view; mirrored because the pipeline projects from +x) */}
      <g transform={`translate(${end.x + e.w} ${end.y}) scale(-1 1)`}>
        <path d={e.d} {...outline} />
      </g>
      <Caption x={end.x} y={end.y - 12} text={t('blueprint.v.end')} sub="1:1" p={p} />
      {layers.centre && (
        <g>
          <Centre x1={end.x + e.w / 2} y1={end.y - 3} x2={end.x + e.w / 2} y2={end.y + e.h + 3} p={p} />
          <Centre x1={end.x - 3} y1={end.y + e.h / 2} x2={end.x + e.w + 3} y2={end.y + e.h / 2} p={p} />
        </g>
      )}
      {layers.dims && dimsEnd}

      {/* ── sections, 2:1 */}
      <Caption x={secA.x} y={secA.y - 6} text={t('blueprint.secA')} sub="2:1" p={p} />
      {section(a.d, secA.x, secA.y, a.x0, a.w, a.h, layers.hatch)}
      <Caption x={secB.x} y={secB.y - 6} text={t('blueprint.secB')} sub="2:1" p={p} />
      {section(b.d, secB.x, secB.y, b.x0, b.w, b.h, layers.hatch)}
      {layers.dims && (
        <g>
          <HDim x1={secA.x} x2={secA.x + a.w * S} y={secA.y + a.h * S + 6} yRef={secA.y + a.h * S} label={n(a.w, 1)} p={p} />
          <HDim x1={secB.x} x2={secB.x + b.w * S} y={secB.y + b.h * S + 6} yRef={secB.y + b.h * S} label={n(b.w, 1)} p={p} />
        </g>
      )}

      {/* ── notes */}
      <g fill={p.mute} fontFamily={MONO} fontSize={2.9}>
        <text x={268} y={199} fill={p.line} fontWeight={700} fontFamily={SANS} fontSize={3.4}>{t('blueprint.notes')}</text>
        {noteLines.map((l, i) => <text key={i} x={268} y={205.5 + i * 4.1} style={{ whiteSpace: 'pre' }}>{l}</text>)}
      </g>

      <TitleBlock p={p} />
    </svg>
  );
});
