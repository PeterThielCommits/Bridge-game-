import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useReducedMotion } from 'motion/react';
import { Reveal } from '../app/motion';
import { PrintArea, printNow } from '../app/print';
import { Seg, Switch } from '../components/controls';
import { BlueprintSheet, SHEET, type Layers, type Theme } from '../components/BlueprintSheet';
import { buildDxf } from '../engineering/dxf';
import { GEO } from '../engineering/geometry';
import { useT } from '../i18n';
import '../styles/blueprint.css';

const base = (import.meta as unknown as { env: { BASE_URL: string } }).env.BASE_URL;

type Focus = 'sheet' | 'front' | 'top' | 'end' | 'secA' | 'secB';
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** What each tab frames, in sheet millimetres, and the aspect ratio of the viewport that suits it. */
const FOCUS: Record<Focus, { box: [number, number, number, number]; ar: number }> = {
  sheet: { box: [0, 0, SHEET.w, SHEET.h], ar: SHEET.w / SHEET.h },
  front: { box: [18, 22, 304, 90], ar: 2.5 },
  top: { box: [18, 100, 304, 84], ar: 2.5 },
  end: { box: [322, 22, 96, 90], ar: 1.15 },
  secA: { box: [20, 176, 132, 116], ar: 1.15 },
  secB: { box: [140, 176, 132, 116], ar: 1.15 },
};

function fit([x, y, w, h]: [number, number, number, number], ar: number): Box {
  let W = w, H = h;
  if (W / H < ar) W = H * ar;
  else H = W / ar;
  return { x: x + w / 2 - W / 2, y: y + h / 2 - H / 2, w: W, h: H };
}

const vbString = (b: Box) => `${b.x.toFixed(2)} ${b.y.toFixed(2)} ${b.w.toFixed(2)} ${b.h.toFixed(2)}`;

function save(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** The live sheet as a standalone SVG document at paper size (420 × 297 mm). */
function serialise(svg: SVGSVGElement, pxW?: number): string {
  const c = svg.cloneNode(true) as SVGSVGElement;
  c.setAttribute('viewBox', `0 0 ${SHEET.w} ${SHEET.h}`);
  if (pxW) {
    c.setAttribute('width', String(pxW));
    c.setAttribute('height', String(Math.round((pxW * SHEET.h) / SHEET.w)));
  } else {
    c.setAttribute('width', `${SHEET.w}mm`);
    c.setAttribute('height', `${SHEET.h}mm`);
  }
  c.removeAttribute('class');
  c.removeAttribute('tabindex');
  c.removeAttribute('style');
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(c);
}

export default function Blueprint() {
  const { t, n } = useT();
  const reduce = useReducedMotion();
  const [focus, setFocus] = useState<Focus>('sheet');
  const [theme, setTheme] = useState<Theme>('paper');
  const [layers, setLayers] = useState<Layers>({ dims: true, hatch: true, centre: true, cut: true });
  const [vb, setVb] = useState<Box>(() => fit(FOCUS.sheet.box, FOCUS.sheet.ar));
  const [ar, setAr] = useState(FOCUS.sheet.ar);
  const vbRef = useRef(vb);
  const raf = useRef(0);
  const svgRef = useRef<SVGSVGElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);

  const apply = useCallback((b: Box) => {
    vbRef.current = b;
    setVb(b);
  }, []);

  const animateTo = useCallback(
    (target: Box) => {
      cancelAnimationFrame(raf.current);
      if (reduce) return apply(target);
      const from = vbRef.current;
      const t0 = performance.now();
      const D = 560;
      const step = (now: number) => {
        const k = Math.min(1, (now - t0) / D);
        const e = 1 - Math.pow(1 - k, 3);
        apply({ x: from.x + (target.x - from.x) * e, y: from.y + (target.y - from.y) * e, w: from.w + (target.w - from.w) * e, h: from.h + (target.h - from.h) * e });
        if (k < 1) raf.current = requestAnimationFrame(step);
      };
      raf.current = requestAnimationFrame(step);
    },
    [apply, reduce],
  );

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const go = (f: Focus) => {
    setFocus(f);
    setAr(FOCUS[f].ar);
    animateTo(fit(FOCUS[f].box, FOCUS[f].ar));
  };

  const zoom = useCallback(
    (factor: number, cx?: number, cy?: number) => {
      const b = vbRef.current;
      const w = Math.min(SHEET.w * 1.6, Math.max(14, b.w * factor));
      const k = w / b.w;
      const px = cx ?? b.x + b.w / 2, py = cy ?? b.y + b.h / 2;
      cancelAnimationFrame(raf.current);
      apply({ x: px - (px - b.x) * k, y: py - (py - b.y) * k, w, h: b.h * k });
    },
    [apply],
  );

  // Ctrl/⌘ + wheel zooms around the cursor; a plain wheel keeps scrolling the page
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const b = vbRef.current;
      zoom(Math.exp(e.deltaY * 0.0016), b.x + ((e.clientX - r.left) / r.width) * b.w, b.y + ((e.clientY - r.top) / r.height) * b.h);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoom]);

  const pan = (dx: number, dy: number) => {
    const b = vbRef.current;
    apply({ ...b, x: b.x + dx, y: b.y + dy });
  };

  const onKey = (e: KeyboardEvent) => {
    const s = vbRef.current.w * 0.06;
    const map: Record<string, () => void> = {
      ArrowLeft: () => pan(-s, 0), ArrowRight: () => pan(s, 0), ArrowUp: () => pan(0, -s), ArrowDown: () => pan(0, s),
      '+': () => zoom(0.8), '=': () => zoom(0.8), '-': () => zoom(1.25), '0': () => go('sheet'),
    };
    const fn = map[e.key];
    if (fn) {
      e.preventDefault();
      cancelAnimationFrame(raf.current);
      fn();
    }
  };

  const exportSvg = () => svgRef.current && save('truss50-drawing.svg', new Blob([serialise(svgRef.current)], { type: 'image/svg+xml' }));
  const exportDxf = () => save('truss50-outlines.dxf', new Blob([buildDxf()], { type: 'application/dxf' }));
  const exportPng = () => {
    if (!svgRef.current) return;
    const W = 2480;
    const url = URL.createObjectURL(new Blob([serialise(svgRef.current, W)], { type: 'image/svg+xml;charset=utf-8' }));
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = W;
      c.height = Math.round((W * SHEET.h) / SHEET.w);
      c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => b && save('truss50-drawing.png', b), 'image/png');
    };
    img.src = url;
  };

  const L = (k: keyof Layers) => (v: boolean) => setLayers((s) => ({ ...s, [k]: v }));

  const rows: Array<[string, string, 'stl' | 'weighed']> = [
    [t('blueprint.dims.len'), `${n(GEO.lengthMm, 0)} × ${n(GEO.widthMm, 1)} × ${n(GEO.heightMm, 0)} ${t('unit.mm')}`, 'stl'],
    [t('blueprint.dims.span'), `${n(GEO.spanMm, 0)} ${t('unit.mm')}`, 'stl'],
    [t('blueprint.dims.panel'), `${GEO.panels} × ${n(GEO.panelMm, 2)} ${t('unit.mm')}`, 'stl'],
    [t('blueprint.dims.clear'), `${n(GEO.clearHeightMm, 0)} ${t('unit.mm')}`, 'stl'],
    [t('blueprint.dims.angle'), `${GEO.angleDeg}°`, 'stl'],
    [t('blueprint.dims.top'), `${n(GEO.sections.topChord.wMm, 1)} × ${n(GEO.sections.topChord.hMm, 1)} ${t('unit.mm')} · ${n(GEO.sections.topChord.areaMm2, 2)} ${t('unit.mm')}²`, 'stl'],
    [t('blueprint.dims.bottom'), `${n(GEO.sections.bottomChord.wMm, 1)} × ${n(GEO.sections.bottomChord.hMm, 1)} ${t('unit.mm')} · ${n(GEO.sections.bottomChord.areaMm2, 2)} ${t('unit.mm')}²`, 'stl'],
    [t('blueprint.dims.diag'), `${n(GEO.sections.diagonal.wMm, 2)} × ${n(GEO.sections.diagonal.hMm, 1)} ${t('unit.mm')} · ${n(GEO.sections.diagonal.areaMm2, 2)} ${t('unit.mm')}²`, 'stl'],
    [t('blueprint.dims.vol'), `${n(GEO.volumeMm3, 0)} ${t('unit.mm')}³`, 'stl'],
    [t('blueprint.dims.massM'), `${n(GEO.massModelG, 1)} ${t('unit.g')}`, 'stl'],
    [t('blueprint.dims.massP'), `${n(GEO.massPrintedG, 1)} ${t('unit.g')}`, 'weighed'],
  ];

  const files: Array<[string, string, string]> = [
    ['STL', 'Bridge_truss_55g_PETG.stl', t('blueprint.files.stl')],
    ['STEP', 'Bridge_truss_55g_PETG.step', t('blueprint.files.step')],
    ['3MF', 'Bridge_truss_55g_PETG.3mf', t('blueprint.files.mf3')],
  ];

  return (
    <>
      <header className="container page-title">
        <p className="eyebrow">◫ {t('nav.blueprint')}</p>
        <h1>{t('blueprint.title')}</h1>
        <p>{t('blueprint.lead')}</p>
      </header>

      <section className="container section tight bp-section">
        <div className="bp-toolbar">
          <Seg value={focus} onChange={go} label={t('blueprint.focus.sheet')} options={(['sheet', 'front', 'top', 'end', 'secA', 'secB'] as Focus[]).map((f) => ({ id: f, label: t(`blueprint.focus.${f}`) }))} />
          <div className="bp-tools">
            <button className="btn btn-sm icon-btn" onClick={() => zoom(0.8)} aria-label={t('blueprint.tools.zoomIn')} title={t('blueprint.tools.zoomIn')}>＋</button>
            <button className="btn btn-sm icon-btn" onClick={() => zoom(1.25)} aria-label={t('blueprint.tools.zoomOut')} title={t('blueprint.tools.zoomOut')}>－</button>
            <button className="btn btn-sm icon-btn" onClick={() => go('sheet')} aria-label={t('blueprint.tools.reset')} title={t('blueprint.tools.reset')}>⤢</button>
          </div>
        </div>

        <div className="bp-layout">
          <div className="bp-stage-wrap">
            <div
              ref={stage}
              className={`bp-stage bp-${theme}`}
              style={{ aspectRatio: String(ar), width: `min(100%, calc(78vh * ${ar}))` }}
              tabIndex={0}
              role="group"
              aria-label={t('blueprint.sheetLabel')}
              onKeyDown={onKey}
              onPointerDown={(e) => {
                if (e.pointerType === 'touch') return;
                cancelAnimationFrame(raf.current);
                drag.current = { x: e.clientX, y: e.clientY };
                (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                const d = drag.current;
                if (!d) return;
                const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
                const b = vbRef.current;
                pan(-((e.clientX - d.x) / r.width) * b.w, -((e.clientY - d.y) / r.height) * b.h);
                drag.current = { x: e.clientX, y: e.clientY };
              }}
              onPointerUp={() => (drag.current = null)}
              onPointerCancel={() => (drag.current = null)}
            >
              <BlueprintSheet ref={svgRef} theme={theme} layers={layers} viewBox={vbString(vb)} className="bp-svg" role="img" aria-label={t('blueprint.sheetLabel')} />
            </div>
            <p className="mute small bp-hint">{t('blueprint.hint')}</p>
          </div>

          <aside className="bp-side">
            <div className="panel panel-pad">
              <span className="field-label">{t('blueprint.theme.label')}</span>
              <Seg value={theme} onChange={setTheme} label={t('blueprint.theme.label')} options={[{ id: 'paper', label: t('blueprint.theme.paper') }, { id: 'blueprint', label: t('blueprint.theme.blueprint') }]} />
              <span className="field-label bp-gap">{t('blueprint.layers.label')}</span>
              <Switch label={t('blueprint.layers.dims')} checked={layers.dims} onChange={L('dims')} />
              <Switch label={t('blueprint.layers.hatch')} checked={layers.hatch} onChange={L('hatch')} />
              <Switch label={t('blueprint.layers.centre')} checked={layers.centre} onChange={L('centre')} />
              <Switch label={t('blueprint.layers.cut')} checked={layers.cut} onChange={L('cut')} />
            </div>
            <div className="panel panel-pad bp-exports">
              <button className="btn btn-sm" onClick={exportSvg}>⭳ {t('blueprint.tools.svg')}</button>
              <button className="btn btn-sm" onClick={exportPng}>⭳ {t('blueprint.tools.png')}</button>
              <button className="btn btn-sm" onClick={exportDxf}>⭳ {t('blueprint.tools.dxf')}</button>
              <button className="btn btn-sm btn-primary" onClick={printNow}>⎙ {t('blueprint.tools.print')}</button>
            </div>
          </aside>
        </div>
      </section>

      <section className="container section tight">
        <div className="grid grid-2 bp-info">
          <Reveal>
            <div className="table-wrap">
              <table className="data">
                <caption className="bp-cap">{t('blueprint.dims.h')}</caption>
                <tbody>
                  {rows.map(([k, v, s]) => (
                    <tr key={k}>
                      <td>{k}</td>
                      <td className="num">{v}</td>
                      <td><span className={`chip ${s === 'weighed' ? 'chip-ok' : 'chip-blue'}`}>{t(`blueprint.src.${s}`)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Reveal>
          <Reveal delay={0.08}>
            <div className="panel panel-pad bp-read">
              <h3>{t('blueprint.read.h')}</h3>
              {(['proj', 'hatch', 'cut'] as const).map((k) => (
                <div key={k}>
                  <h4>{t(`blueprint.read.${k}.h`)}</h4>
                  <p>{t(`blueprint.read.${k}.p`)}</p>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      <section className="container section tight">
        <div className="section-head">
          <h2>{t('blueprint.files.h')}</h2>
          <p>{t('blueprint.files.p')}</p>
        </div>
        <div className="grid grid-3">
          {files.map(([ext, name, desc], i) => (
            <Reveal key={ext} delay={i * 0.06}>
              <a className="card" href={`${base}downloads/${name}`} download>
                <div className="ico num">{ext}</div>
                <h3>{name}</h3>
                <p>{desc}</p>
                <span className="more">⭳ {ext}</span>
              </a>
            </Reveal>
          ))}
        </div>
      </section>

      {/* A full-sheet copy for the printer: rendered under <body>, visible only while printing */}
      <PrintArea page="a3">
        <BlueprintSheet uid="print" theme="paper" layers={layers} viewBox={`0 0 ${SHEET.w} ${SHEET.h}`} />
      </PrintArea>
    </>
  );
}
