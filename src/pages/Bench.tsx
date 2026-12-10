import { useEffect, useMemo, useRef, useState } from 'react';
import { Html, Line } from '@react-three/drei';
import { Stage, type StageApi } from '../three/Stage';
import { BridgeMesh } from '../three/BridgeMesh';
import { useBridge } from '../three/useBridge';
import { hasWebGL } from '../three/webgl';
import { loadCase } from '../three/loadCase';
import { Section, SliderField, Switch } from '../components/controls';
import { Gauge } from '../components/Gauge';
import { LoadChart } from '../components/LoadChart';
import { Loader } from '../components/Loader';
import { Link } from '../app/router';
import { useLog } from '../store/experiments';
import { useT } from '../i18n';
import { GEO } from '../engineering/geometry';
import '../styles/overlays.css';
import '../styles/studio.css';
import '../styles/bench.css';

const SW = 0.01;
const LIFT = 0.55; // bridge height above the floor, so weights can hang below it
const RIBS = [83.33, 125, 166.67];

/** greedy plate set, heaviest last (lowest in the stack) */
function plates(kg: number): number[] {
  const out: number[] = [];
  let rest = Math.round(kg * 2) / 2;
  for (const p of [5, 2, 1, 0.5]) {
    while (rest >= p - 1e-9 && out.length < 40) {
      out.push(p);
      rest -= p;
    }
  }
  return out.sort((a, b) => a - b);
}
const PLATE = { 5: [0.1, 0.03], 2: [0.082, 0.024], 1: [0.066, 0.02], 0.5: [0.052, 0.016] } as Record<number, [number, number]>;

function Hanging({ kg, xMm, z, lift, label }: { kg: number; xMm: number; z: number; lift: number; label: string }) {
  const x = (xMm - 125) * SW;
  const set = plates(kg);
  let y = LIFT + lift - 0.17;
  const top = LIFT + lift - 0.02;
  return (
    <group position={[x, 0, z]}>
      <Line points={[[0, top, 0], [0, y + 0.01, 0]]} color="#c9d1dc" lineWidth={1.2} />
      {set.map((p, i) => {
        const [r, h] = PLATE[p];
        y -= h;
        const cy = y + h / 2;
        return (
          <mesh key={i} position={[0, cy, 0]}>
            <cylinderGeometry args={[r, r, h * 0.94, 36]} />
            <meshStandardMaterial color={p >= 5 ? '#7d8ba0' : p >= 2 ? '#9aa8bc' : '#c3cddb'} metalness={0.7} roughness={0.38} envMapIntensity={1.4} />
          </mesh>
        );
      })}
      <Html center position={[0, y - 0.07, 0]} className="dim-tag dim-tag-load" zIndexRange={[5, 0]}>{label}</Html>
    </group>
  );
}

function Supports() {
  const w = 0.14;
  return (
    <group>
      {[-1.25, 1.25].map((x) => (
        <mesh key={x} position={[x, LIFT / 2 - 0.004, 0]}>
          <boxGeometry args={[w, LIFT - 0.008, 0.62]} />
          <meshStandardMaterial color="#2a3547" metalness={0.5} roughness={0.55} />
        </mesh>
      ))}
    </group>
  );
}

export default function Bench() {
  const { t, n } = useT();
  const { data, lod, error } = useBridge();
  const webgl = useMemo(hasWebGL, []);
  const apiRef = useRef<StageApi | null>(null);
  const [kg, setKg] = useState(0);
  const [xMm, setX] = useState(125);
  const [offset, setOffset] = useState(0);
  const [tempC, setTemp] = useState(20);
  const [bracing, setBracing] = useState(false);
  const [exag, setExag] = useState(12);
  const [measured, setMeasured] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const log = useLog();
  const share = 0.5 + 0.5 * offset;

  const unit = useMemo(() => loadCase({ kg: 1, xMm, bracing, share, tempC }), [xMm, bracing, share, tempC]);
  const lc = useMemo(() => (kg > 0 ? loadCase({ kg, xMm, bracing, share, tempC }) : null), [kg, xMm, bracing, share, tempC]);
  const failed = lc?.status === 'fail';

  // sway eases in; a failure throws the top chord well past the linear-buckling shape
  const [sway, setSway] = useState(0);
  const target = !lc ? 0 : failed ? Math.max(lc.buckleMm * 2.2, 24) : lc.buckleMm;
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let done = false;
      setSway((s) => {
        const d = target - s;
        if (Math.abs(d) < 0.02) {
          done = true;
          return target;
        }
        return s + d * (1 - Math.exp(-dt * (failed ? 5 : 9)));
      });
      if (!done) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, failed]);

  const exEff = lc ? Math.min(exag, 14 / Math.max(lc.maxDeflMm, 0.01)) : exag;
  const deform = useMemo(() => ({ u: lc ? lc.res.u : null, exaggeration: exEff, buckle: sway }), [lc, exEff, sway]);
  const lift = useMemo(() => {
    if (!lc) return 0;
    const i = Math.min(Math.floor(xMm / GEO.panelMm), GEO.panels - 1);
    const f = xMm / GEO.panelMm - i;
    return (lc.res.u[i][1] * (1 - f) + lc.res.u[i + 1][1] * f) * exEff * SW;
  }, [lc, xMm, exEff]);

  const flash = (m: string) => {
    setToast(m);
    window.setTimeout(() => setToast(null), 2200);
  };
  const record = () => {
    if (kg <= 0 || !lc) return;
    const mm = parseFloat(measured.replace(',', '.'));
    log.add({ kg, xMm, share, bracing, predictedMm: lc.maxDeflMm, measuredMm: Number.isFinite(mm) ? mm : undefined, outcome: failed ? 'failed' : undefined });
    setMeasured('');
    flash(t('bench.log.saved'));
  };

  const addKg = (d: number) => setKg((v) => Math.max(0, Math.min(90, Math.round((v + d) * 2) / 2)));
  const statusClass = lc ? { safe: 'chip-ok', caution: 'chip-warn', fail: 'chip-danger', none: 'chip-blue' }[lc.status] : 'chip-blue';
  const pts = log.entries.filter((e) => e.measuredMm != null).map((e) => ({ x: e.kg, y: e.measuredMm as number }));

  return (
    <div className="stage-layout" data-testid="bench">
      <h1 className="sr-only">{t('bench.title')}</h1>
      <div className="viewport">
        {webgl ? (
          data ? (
            <Stage env="studio" floor apiRef={apiRef} camera={[2.6, 0.9, 4.2]} target={[0, 0.34, 0]} pan>
              <group position={[0, LIFT, 0]}>
                <BridgeMesh data={data} lod={lod} deform={deform} bracing={bracing} color="#0b0c0f" finish="satin" />
              </group>
              <Supports />
              {kg > 0 && <Hanging kg={kg} xMm={xMm} z={offset * 0.18} lift={lift} label={`${n(kg, 1)} ${t('unit.kg')}`} />}
              {lc && (
                <Html position={[(xMm - 125) * SW, LIFT + 0.5, 0]} center className="dim-tag" zIndexRange={[5, 0]}>
                  Δ {n(lc.maxDeflMm, 2)} {t('unit.mm')}
                </Html>
              )}
            </Stage>
          ) : error ? (
            <div className="studio-msg" role="alert">{t('studio.loadError')}</div>
          ) : (
            <div className="studio-msg"><Loader /></div>
          )
        ) : (
          <div className="studio-msg"><p>{t('ui.webglBody')}</p></div>
        )}
        <div className="hud hud-tl hud-stack">
          <span className="chip chip-accent num">{n(kg, 1)} {t('unit.kg')}</span>
          {lc && <span className={`chip ${statusClass}`} role="status">{t(`bench.gauge.${lc.status === 'none' ? 'safe' : lc.status}`)}</span>}
        </div>
        {failed && <div className="hud hud-bc bench-alert" role="alert">{t('bench.gauge.failed')}</div>}
        <p className="hud hud-bl studio-hint mute">{t('bench.hint')}</p>
        {toast && <div className="toast" role="status">{toast}</div>}
      </div>

      <aside className="dock" aria-label={t('bench.title')}>
        <Section title={t('bench.sec.load')} badge={`${n(kg, 1)} ${t('unit.kg')}`}>
          <div className="plate-grid" role="group" aria-label={t('bench.load.plates')}>
            {[0.5, 1, 2, 5].map((p) => (
              <div key={p} className="plate-btn">
                <button className="btn btn-sm" onClick={() => addKg(p)} aria-label={`${t('bench.load.add')} ${p} ${t('unit.kg')}`}>+{n(p, 1)}</button>
                <button className="btn btn-sm btn-ghost" onClick={() => addKg(-p)} aria-label={`${t('bench.load.remove')} ${p} ${t('unit.kg')}`}>−{n(p, 1)}</button>
              </div>
            ))}
          </div>
          <SliderField label={t('bench.load.total')} value={kg} min={0} max={90} step={0.5} onChange={setKg} format={(v) => `${n(v, 1)} ${t('unit.kg')}`} />
          <button className="btn btn-sm btn-ghost" onClick={() => setKg(0)}>{t('bench.load.clear')}</button>
          <div className="field">
            <span className="field-label">{t('bench.load.pos')}</span>
            <div className="seg" role="group">
              {RIBS.map((r) => (
                <button key={r} aria-pressed={Math.abs(xMm - r) < 0.5} onClick={() => setX(r)}>{t('bench.load.rib', { x: Math.round(r) })}</button>
              ))}
            </div>
          </div>
          <SliderField label={t('bench.load.free')} value={xMm} min={10} max={240} step={1} onChange={setX} format={(v) => `${n(v)} ${t('unit.mm')}`} />
          <SliderField label={t('bench.load.offset')} value={offset} min={0} max={1} step={0.05} onChange={setOffset} format={(v) => (v === 0 ? t('bench.load.center') : v === 1 ? t('bench.load.edge') : `${Math.round(v * 100)}%`)} />
          <p className="mute small">{t('bench.load.offsetNote')}</p>
        </Section>

        <Section title={t('bench.sec.env')} open={false}>
          <SliderField label={t('bench.env.temp')} value={tempC} min={0} max={90} step={1} onChange={setTemp} format={(v) => `${v} ${t('unit.c')}`} />
          <p className="tag-note">{t('bench.env.heatNote')}</p>
          <Switch label={t('bench.env.bracing')} checked={bracing} onChange={setBracing} />
          <SliderField label={t('bench.env.exag')} value={exag} min={1} max={40} step={1} onChange={setExag} format={(v) => `×${v}`} />
          {lc && <p className="mute small">{t('bench.ruler', { n: n(exEff, 0) })}</p>}
        </Section>

        <Section title={t('bench.sec.gauge')}>
          <div className="gauge-row">
            <Gauge value={lc?.maxDeflMm ?? 0} max={6} label={t('bench.gauge.defl')} />
            <dl className="kv">
              <dt>{t('bench.gauge.defl')}</dt><dd>{lc ? `${n(lc.maxDeflMm, 2)} ${t('unit.mm')}` : '—'}</dd>
              <dt>{t('bench.gauge.sigma')}</dt><dd>{lc ? `${n(lc.sigmaNom, 1)} ${t('unit.mpa')}` : '—'}</dd>
              <dt>{t('bench.gauge.peak')}</dt><dd>{lc ? `${n(lc.sigmaPeak, 1)} ${t('unit.mpa')}` : '—'}</dd>
            </dl>
          </div>
          <dl className="kv">
            <dt>{t('bench.gauge.short')}</dt><dd>{n(unit.cap.short, 1)} {t('unit.kg')}</dd>
            <dt>{t('bench.gauge.failure')}</dt><dd>{n(unit.cap.fail, 1)} {t('unit.kg')}</dd>
            <dt>{t('bench.gauge.long')}</dt><dd>{n(unit.cap.long, 1)} {t('unit.kg')}</dd>
            <dt>{t('bench.gauge.linear')}</dt><dd>{n(unit.cap.linear, 1)} {t('unit.kg')}</dd>
          </dl>
          <p className="tag-note">{t('studio.load.note')}</p>
        </Section>

        <Section title={t('bench.sec.chart')} open={false}>
          <LoadChart
            slopeMmPerKg={unit.maxDeflMm}
            safeKg={unit.cap.short}
            failKg={unit.cap.fail}
            maxKg={Math.max(30, Math.ceil(unit.cap.linear * 1.15))}
            now={lc ? { x: kg, y: lc.maxDeflMm } : null}
            points={pts}
            labels={{ x: t('bench.chart.x'), y: t('bench.chart.y'), predicted: t('bench.chart.predicted'), measured: t('bench.chart.measured'), now: t('bench.chart.now') }}
          />
          <p className="mute small"><i className="dot dot-blue" /> {t('bench.chart.predicted')} · <i className="dot dot-accent" /> {t('bench.chart.measured')}</p>
        </Section>

        <Section title={t('bench.sec.log')} open={false}>
          <p className="mute small">{t('bench.log.hint')}</p>
          <label className="field">
            <span className="field-label">{t('bench.log.measured')}</span>
            <input type="text" inputMode="decimal" value={measured} placeholder={t('bench.log.placeholder')} onChange={(e) => setMeasured(e.target.value)} />
          </label>
          <div className="btn-row">
            <button className="btn btn-sm btn-primary" disabled={kg <= 0} onClick={record}>{t('bench.log.record')}</button>
            <Link to="/results" className="btn btn-sm">{t('bench.log.open')} ({log.entries.length})</Link>
          </div>
        </Section>
      </aside>
    </div>
  );
}
