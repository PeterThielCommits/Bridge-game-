import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Html, Line } from '@react-three/drei';
import { Stage, type CamPreset, type StageApi } from '../three/Stage';
import type { ClipAxis, Finish, ViewMode } from '../three/BridgeMesh';
import { BridgeMesh } from '../three/BridgeMesh';
import { useBridge } from '../three/useBridge';
import { BLACK, decodeLook, encodeLook, useStudio } from '../three/studioStore';
import { hasWebGL } from '../three/webgl';
import { printedMassAt, useAnalysis } from '../three/useAnalysis';
import { loadCase } from '../three/loadCase';
import type { EnvId } from '../three/Stage';
import type { PaintMode } from '../three/paint';
import { Section, Seg, SliderField, Swatches, Switch } from '../components/controls';
import { Loader } from '../components/Loader';
import { useT } from '../i18n';
import { hashQuery, setHashQuery } from '../app/router';
import { GEO } from '../engineering/geometry';
import '../styles/studio.css';

const base = (import.meta as unknown as { env: { BASE_URL: string } }).env.BASE_URL;
const SW = 0.01;

const SWATCHES = [
  ['black', BLACK], ['graphite', '#3a3f4b'], ['white', '#f2f2f2'], ['orange', '#ff7a1a'], ['cyan', '#16c7ff'], ['red', '#e02e3c'],
  ['green', '#2fbf71'], ['yellow', '#ffd23f'], ['purple', '#8b5cf6'], ['pink', '#ff5fa2'], ['silver', '#c9d1dc'], ['gold', '#d4a84a'],
] as const;
const FINISHES: Finish[] = ['satin', 'matte', 'gloss', 'metal', 'glass', 'glow', 'print'];
const ENV_IDS: EnvId[] = ['studio', 'sunset', 'neon', 'day', 'night'];
const VIEWS: ViewMode[] = ['solid', 'wire', 'xray', 'blueprint'];
const PARTS = ['topChord', 'bottomChord', 'diagonal', 'topBeam', 'bottomBeam', 'loadRib'] as const;
const CLIP_RANGE: Record<ClipAxis, [number, number]> = { x: [-1.4, 1.4], y: [0, 0.45], z: [-0.28, 0.28] };
const CAMS: CamPreset[] = ['iso', 'front', 'top', 'end'];
const PRINT_SECONDS = 12;

/** Dimension annotations drawn in the scene. */
function Dims() {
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
function LoadBlock({ kg, xMm, lift, unit }: { kg: number; xMm: number; lift: number; unit: string }) {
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

function CapacityMeter({ kg, cap, labels }: { kg: number; cap: { short: number; fail: number; linear: number }; labels: [string, string, string] }) {
  const max = cap.linear * 1.15;
  const pct = (v: number) => `${Math.min(100, (v / max) * 100)}%`;
  return (
    <div className="meter" role="img" aria-label={`${labels[0]} ${cap.short.toFixed(0)} kg, ${labels[1]} ${cap.fail.toFixed(0)} kg, ${labels[2]} ${cap.linear.toFixed(0)} kg`}>
      <div className="meter-bar" style={{ ['--s' as string]: pct(cap.short), ['--f' as string]: pct(cap.fail) }}>
        <i className="meter-pin" style={{ left: pct(kg) }} />
      </div>
      <div className="meter-legend">
        <span style={{ left: pct(cap.short) }}><b>{cap.short.toFixed(0)}</b>{labels[0]}</span>
        <span style={{ left: pct(cap.fail) }}><b>{cap.fail.toFixed(0)}</b>{labels[1]}</span>
        <span style={{ left: pct(cap.linear) }}><b>{cap.linear.toFixed(0)}</b>{labels[2]}</span>
      </div>
    </div>
  );
}

export default function Studio() {
  const { t, n } = useT();
  const s = useStudio();
  const set = s.set;
  const { data, lod, error } = useBridge();
  const analysis = useAnalysis();
  const apiRef = useRef<StageApi | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const webgl = useMemo(() => hasWebGL(), []);

  // look from a shared link
  useEffect(() => {
    const look = decodeLook(hashQuery());
    if (Object.keys(look).length) set(look);
  }, [set]);

  // keep the address bar in sync with the look so the link can always be copied
  useEffect(() => {
    setHashQuery('/studio', encodeLook(useStudio.getState()));
  }, [s.color, s.finish, s.view, s.env, s.paintMode, s.partColors]);

  // print animation
  useEffect(() => {
    if (!s.printPlaying) return;
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const p = useStudio.getState().printProgress + (now - last) / 1000 / PRINT_SECONDS;
      last = now;
      if (p >= 1) return set({ printProgress: 1, printPlaying: false });
      set({ printProgress: p });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [s.printPlaying, set]);

  const lc = useMemo(() => (s.loadKg > 0 ? loadCase({ kg: s.loadKg, xMm: s.loadX, bracing: s.bracing }) : null), [s.loadKg, s.loadX, s.bracing]);
  const refCap = useMemo(() => loadCase({ kg: 1, xMm: s.loadX, bracing: s.bracing }), [s.loadX, s.bracing]);
  const exEff = lc ? Math.min(s.exaggeration, 18 / Math.max(lc.maxDeflMm, 0.01)) : s.exaggeration;
  const deformOpts = useMemo(
    () => ({ u: lc ? lc.res.u : null, exaggeration: exEff, buckle: lc ? lc.buckleMm : 0, explode: s.explode }),
    [lc, exEff, s.explode],
  );
  const lift = useMemo(() => {
    if (!lc) return 0;
    const i = Math.min(Math.floor(s.loadX / GEO.panelMm), GEO.panels - 1);
    const f = s.loadX / GEO.panelMm - i;
    const u = lc.res.u[i][1] * (1 - f) + lc.res.u[i + 1][1] * f;
    return u * exEff * SW;
  }, [lc, s.loadX, exEff]);

  const stressMode = s.paintMode === 'stress';
  const finish: Finish = s.printOn ? 'print' : s.finish;
  const printY = s.printOn ? Math.max(0.0006, s.printProgress * GEO.heightMm * SW) : null;
  const clip = s.clipOn && !s.printOn ? { axis: s.clipAxis, pos: s.clipPos } : null;
  const zPrint = s.printProgress * GEO.heightMm;
  const spin = s.autoRotate && !lc && !s.printOn && !s.clipOn;

  const flash = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2200);
  }, []);

  const shot = () => {
    const url = apiRef.current?.shot();
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = 'truss50-studio.png';
    a.click();
  };
  const copyLink = async () => {
    const q = new URLSearchParams(encodeLook(useStudio.getState())).toString();
    const link = `${location.origin}${location.pathname}#/studio?${q}`;
    try {
      await navigator.clipboard.writeText(link);
      flash(t('studio.share.copied'));
    } catch {
      window.prompt(t('studio.share.link'), link);
    }
  };
  const setAxis = (axis: ClipAxis) => set({ clipAxis: axis, clipPos: CLIP_RANGE[axis][1] });
  const setPaint = (paintMode: PaintMode) => set({ paintMode, ...(paintMode === 'stress' && s.loadKg === 0 ? { loadKg: 15 } : {}) });

  const statusChip = lc
    ? { safe: 'chip-ok', caution: 'chip-warn', fail: 'chip-danger', none: 'chip-blue' }[lc.status]
    : 'chip-blue';
  const range = CLIP_RANGE[s.clipAxis];

  return (
    <div className="stage-layout" data-testid="studio">
      <div className="viewport">
        {webgl ? (
          data ? (
            <Stage env={s.env} autoRotate={spin} floor={s.floor} apiRef={apiRef} pan>
              <BridgeMesh
                data={data}
                lod={lod}
                color={s.color}
                finish={finish}
                view={s.view}
                paintMode={stressMode && !lc ? 'plain' : s.paintMode}
                partColors={s.partColors}
                util={lc?.util}
                deform={deformOpts}
                clip={clip}
                printY={printY}
                hueCycle={s.hueCycle}
                bracing={s.bracing}
              />
              {lc && <LoadBlock kg={s.loadKg} xMm={s.loadX} lift={lift} unit={t('unit.kg')} />}
              {s.dims && <Dims />}
            </Stage>
          ) : error ? (
            <div className="studio-msg" role="alert">{t('studio.loadError')}</div>
          ) : (
            <div className="studio-msg"><Loader /></div>
          )
        ) : (
          <div className="studio-msg">
            <img src={`${base}media/photo-printed-truss.webp`} alt="" width={560} />
            <p>{t('studio.webgl')}</p>
          </div>
        )}

        <div className="hud hud-tl hud-stack">
          <span className="chip chip-accent num">{n(s.bracing ? GEO.massPrintedG + GEO.braceMassG : GEO.massPrintedG, 1)} {t('unit.g')}</span>
          {lc && (
            <span className={`chip ${statusChip}`} role="status">
              {t(`studio.load.${lc.status === 'safe' ? 'safe' : lc.status === 'caution' ? 'caution' : 'fail'}`)}
            </span>
          )}
        </div>
        <div className="hud hud-bc cam-row" role="group" aria-label={t('studio.view.mode')}>
          {CAMS.map((c) => (
            <button key={c} className="btn btn-sm" onClick={() => apiRef.current?.view(c)}>
              {t(`studio.view.${c}`)}
            </button>
          ))}
        </div>
        <p className="hud hud-bl studio-hint mute">{t('studio.hint')}</p>
        {toast && <div className="toast" role="status">{toast}</div>}
      </div>

      <aside className="dock" aria-label={t('studio.title')}>
        <Section title={t('studio.sec.look')}>
          <div className="field">
            <span className="field-label">{t('studio.look.color')}</span>
            <Swatches colors={SWATCHES.map(([id, hex]) => ({ hex, name: t(`studio.colors.${id}`) }))} value={s.color} onChange={(color) => set({ color, hueCycle: false })} />
            <label className="inline-field">
              <span>{t('studio.look.custom')}</span>
              <input type="color" value={s.color} onChange={(e) => set({ color: e.target.value, hueCycle: false })} />
            </label>
          </div>
          <div className="field">
            <span className="field-label">{t('studio.look.finish')}</span>
            <Seg value={s.finish} options={FINISHES.map((f) => ({ id: f, label: t(`studio.finish.${f}`) }))} onChange={(finish) => set({ finish })} label={t('studio.look.finish')} />
          </div>
          <div className="field">
            <span className="field-label">{t('studio.look.paint')}</span>
            <Seg value={s.paintMode} options={(['plain', 'part', 'stress'] as PaintMode[]).map((p) => ({ id: p, label: t(`studio.paint.${p}`) }))} onChange={setPaint} label={t('studio.look.paint')} />
            {s.paintMode === 'part' && (
              <div className="part-grid">
                {PARTS.map((p, i) => (
                  <label key={p} className="inline-field">
                    <span>{t(`studio.part.${p}`)}</span>
                    <input
                      type="color"
                      value={s.partColors[i]}
                      onChange={(e) => set({ partColors: s.partColors.map((c, j) => (j === i ? e.target.value : c)) })}
                    />
                  </label>
                ))}
              </div>
            )}
          </div>
          <div className="field">
            <span className="field-label">{t('studio.look.env')}</span>
            <Seg value={s.env} options={ENV_IDS.map((e) => ({ id: e, label: t(`studio.env.${e}`) }))} onChange={(env) => set({ env })} label={t('studio.look.env')} />
          </div>
          <Switch label={t('studio.look.hue')} checked={s.hueCycle} onChange={(hueCycle) => set({ hueCycle })} />
        </Section>

        <Section title={t('studio.sec.view')} open={false}>
          <div className="field">
            <span className="field-label">{t('studio.view.mode')}</span>
            <Seg value={s.view} options={VIEWS.map((v) => ({ id: v, label: t(`studio.view.${v}`) }))} onChange={(view) => set({ view })} label={t('studio.view.mode')} />
          </div>
          <SliderField label={t('studio.view.explode')} value={s.explode} min={0} max={1} step={0.01} onChange={(explode) => set({ explode })} format={(v) => `${Math.round(v * 100)}%`} />
          <Switch label={t('studio.view.cut')} checked={s.clipOn} onChange={(clipOn) => set({ clipOn, printOn: clipOn ? false : s.printOn, clipPos: CLIP_RANGE[s.clipAxis][1] })} />
          {s.clipOn && (
            <>
              <Seg value={s.clipAxis} options={(['x', 'y', 'z'] as ClipAxis[]).map((a) => ({ id: a, label: a.toUpperCase() }))} onChange={setAxis} label={t('studio.view.axis')} />
              <SliderField label={t('studio.view.pos')} value={s.clipPos} min={range[0]} max={range[1]} step={0.005} onChange={(clipPos) => set({ clipPos })} format={(v) => `${n(v * 100, 0)} ${t('unit.mm')}`} />
            </>
          )}
          <Switch label={t('studio.view.dims')} checked={s.dims} onChange={(dims) => set({ dims })} />
          <Switch label={t('studio.view.rotate')} checked={s.autoRotate} onChange={(autoRotate) => set({ autoRotate })} />
          <Switch label={t('studio.view.floor')} checked={s.floor} onChange={(floor) => set({ floor })} />
        </Section>

        <Section title={t('studio.sec.load')} badge={lc ? `${s.loadKg} ${t('unit.kg')}` : undefined}>
          <SliderField label={t('studio.load.kg')} value={s.loadKg} min={0} max={70} step={0.5} onChange={(loadKg) => set({ loadKg })} format={(v) => `${n(v, 1)} ${t('unit.kg')}`} />
          <button className="btn btn-sm btn-ghost" onClick={() => set({ loadKg: 15, loadX: 125 })}>{t('studio.load.try15')}</button>
          <SliderField label={t('studio.load.pos')} value={s.loadX} min={0} max={250} step={1} onChange={(loadX) => set({ loadX })} format={(v) => `${n(v)} ${t('unit.mm')}`} />
          <Switch label={t('studio.load.bracing')} checked={s.bracing} onChange={(bracing) => set({ bracing })} />
          <SliderField label={t('studio.load.exag')} value={s.exaggeration} min={1} max={80} step={1} onChange={(exaggeration) => set({ exaggeration })} format={(v) => `×${v}`} />
          <CapacityMeter kg={s.loadKg} cap={refCap.cap} labels={[t('studio.load.short'), t('studio.load.failure'), t('studio.load.linear')]} />
          <dl className="kv">
            <dt>{t('studio.load.mass')}</dt>
            <dd>{n(s.bracing ? GEO.massPrintedG + GEO.braceMassG : GEO.massPrintedG, 1)} {t('unit.g')}</dd>
            <dt>{t('studio.load.defl')}</dt>
            <dd>{lc ? `${n(lc.maxDeflMm, 2)} ${t('unit.mm')}` : '—'}</dd>
            <dt>{t('studio.load.sigma')}</dt>
            <dd>{lc ? `${n(lc.sigmaNom, 1)} ${t('unit.mpa')}` : '—'}</dd>
            <dt>{t('studio.load.sigmaPeak')}</dt>
            <dd>{lc ? `${n(lc.sigmaPeak, 1)} ${t('unit.mpa')}` : '—'}</dd>
          </dl>
          {lc && lc.status !== 'none' && <p className={`chip ${statusChip}`}>{t(`studio.load.${lc.status}`)}</p>}
          {refCap.pf !== 1 && <p className="mute small">{t('studio.load.heldAt', { f: n(refCap.pf, 2) })}</p>}
          {lc && <p className="mute small">{t('studio.load.exagNote', { n: n(exEff, 0) })}</p>}
          <p className="tag-note">{t('studio.load.note')}</p>
        </Section>

        <Section title={t('studio.sec.print')} open={false}>
          <Switch label={t('studio.print.on')} checked={s.printOn} onChange={(printOn) => set({ printOn, printPlaying: false, printProgress: 1, clipOn: printOn ? false : s.clipOn })} />
          {s.printOn && (
            <>
              <button
                className="btn btn-sm btn-primary"
                onClick={() => (s.printPlaying ? set({ printPlaying: false }) : set({ printPlaying: true, printProgress: s.printProgress >= 1 ? 0 : s.printProgress }))}
              >
                {s.printPlaying ? `❚❚ ${t('studio.print.pause')}` : `▶ ${t('studio.print.play')}`}
              </button>
              <SliderField label={t('studio.print.progress')} value={s.printProgress} min={0} max={1} step={0.002} onChange={(printProgress) => set({ printProgress, printPlaying: false })} format={(v) => `${Math.round(v * 100)}%`} />
              <dl className="kv">
                <dt>{t('studio.print.layer')}</dt>
                <dd>{Math.round(zPrint / 0.2)} / {Math.round(GEO.heightMm / 0.2)}</dd>
                <dt>{t('studio.print.height')}</dt>
                <dd>{n(zPrint, 1)} {t('unit.mm')}</dd>
                <dt>{t('studio.print.mass')}</dt>
                <dd>{analysis ? `${n(printedMassAt(analysis, zPrint), 1)} ${t('unit.g')}` : '—'}</dd>
              </dl>
              <p className="tag-note">{t('studio.print.note')}</p>
            </>
          )}
        </Section>

        <Section title={t('studio.sec.share')} open={false}>
          <div className="btn-row">
            <button className="btn btn-sm" onClick={shot}>{t('studio.share.shot')}</button>
            <button className="btn btn-sm" onClick={copyLink}>{t('studio.share.link')}</button>
            <button className="btn btn-sm btn-ghost" onClick={() => s.reset()}>{t('studio.share.reset')}</button>
          </div>
          <div className="field">
            <span className="field-label">{t('studio.share.files')}</span>
            <div className="btn-row">
              <a className="btn btn-sm" href={`${base}downloads/Bridge_truss_55g_PETG.stl`} download>{t('studio.share.stl')}</a>
              <a className="btn btn-sm" href={`${base}downloads/Bridge_truss_55g_PETG.step`} download>{t('studio.share.step')}</a>
              <a className="btn btn-sm" href={`${base}downloads/Bridge_truss_55g_PETG.3mf`} download>{t('studio.share.mf')}</a>
            </div>
          </div>
        </Section>
      </aside>
    </div>
  );
}
