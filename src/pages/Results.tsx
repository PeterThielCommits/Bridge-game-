import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Reveal } from '../app/motion';
import { Link } from '../app/router';
import { Seg, Switch } from '../components/controls';
import { useT } from '../i18n';
import { FEA, type Ladder } from '../engineering/capacity';
import { G, GEO, TEST_SETUP } from '../engineering/geometry';
import { loadCase } from '../three/loadCase';
import { toCsv, useLog, type LogEntry } from '../store/experiments';
import '../styles/results.css';

const base = (import.meta as unknown as { env: { BASE_URL: string } }).env.BASE_URL;

type Src = 'fea' | 'stl' | 'weighed' | 'model' | 'video';
function SrcChip({ s }: { s: Src }) {
  const { t } = useT();
  const cls = s === 'model' ? 'chip-warn' : s === 'weighed' ? 'chip-ok' : s === 'stl' ? 'chip-blue' : 'chip-accent';
  return <span className={`chip ${cls}`}>{t(`results.src.${s}`)}</span>;
}

/* ───────────────────────── KPI tiles ───────────────────────── */

function Kpis() {
  const { t, n } = useT();
  const items = [
    { k: 'mass', v: n(GEO.massPrintedG, 1), note: t('results.kpi.massNote', { m: n(GEO.massModelG, 1) }), src: 'weighed' as Src },
    { k: 'short', v: n(FEA.plain.short), note: t('results.kpi.shortNote', { v: n(FEA.braced.short) }), src: 'fea' as Src },
    { k: 'fail', v: n(FEA.plain.fail), note: t('results.kpi.failNote', { v: n(FEA.braced.fail) }), src: 'fea' as Src },
    { k: 'defl', v: n(TEST_SETUP.femDeflectionAt15kgMm, 2), note: t('results.kpi.deflNote', { s: n(TEST_SETUP.femSigmaAt15kgMPa, 1) }), src: 'fea' as Src },
    { k: 'ratio', v: `×${n(Math.round((FEA.plain.short * 1000) / GEO.massPrintedG))}`, note: t('results.kpi.ratioNote'), src: 'model' as Src },
  ];
  return (
    <div className="res-kpis">
      {items.map((it, i) => (
        <Reveal key={it.k} delay={i * 0.05} y={14}>
          <div className="res-kpi">
            <b>{it.v}</b>
            <span>{t(`results.kpi.${it.k}`)}</span>
            <em>{it.note}</em>
            <SrcChip s={it.src} />
          </div>
        </Reveal>
      ))}
    </div>
  );
}

/* ───────────────────────── capacity ladder ───────────────────────── */

type View = 'plain' | 'braced' | 'both';
const STEPS: Array<keyof Ladder> = ['linear', 'fail', 'short', 'long'];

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

function LadderChart({ view }: { view: View }) {
  const { t, n } = useT();
  const W = 900, H = 400, L = 52, R = 12, T = 26, B = 84;
  const yMax = 100;
  const gw = (W - L - R) / STEPS.length;
  const bw = Math.min(74, gw * 0.34);
  const sy = (v: number) => H - B - (v / yMax) * (H - B - T);
  const series = (view === 'both' ? ['plain', 'braced'] : [view]) as Array<'plain' | 'braced'>;
  const data = { plain: FEA.plain, braced: FEA.braced };
  const colors = { plain: '#3ad0ff', braced: '#ff7a1a' };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="lad-svg" role="img" aria-label={t('results.sec.ladder')}>
      {[0, 20, 40, 60, 80, 100].map((v) => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={sy(v)} y2={sy(v)} className="lad-grid" />
          <text x={L - 8} y={sy(v) + 4} textAnchor="end" className="lad-tick">{v}</text>
        </g>
      ))}
      <text x={14} y={(T + H - B) / 2} textAnchor="middle" transform={`rotate(-90 14 ${(T + H - B) / 2})`} className="lad-axis">{t('results.ladder.axis')}</text>
      {STEPS.map((k, gi) => {
        const cx = L + gw * gi + gw / 2;
        return (
          <g key={k}>
            {series.map((s, si) => {
              const v = data[s][k];
              const x = cx + (si - (series.length - 1) / 2) * (bw + 8) - bw / 2;
              return (
                <g key={s} tabIndex={0} role="img" aria-label={`${t(`results.ladder.steps.${k}`)}, ${t(`results.ladder.${s}`)}: ${n(v)} ${t('results.ladder.kg')}`}>
                  <rect x={x} y={sy(v)} width={bw} height={H - B - sy(v)} rx={4} fill={colors[s]} className="lad-bar" />
                  <text x={x + bw / 2} y={sy(v) - 8} textAnchor="middle" className="lad-val">{n(v)}</text>
                </g>
              );
            })}
            {wrap(t(`results.ladder.steps.${k}`), 22).map((line, li) => (
              <text key={li} x={cx} y={H - B + 22 + li * 16} textAnchor="middle" className="lad-cat">{line}</text>
            ))}
          </g>
        );
      })}
    </svg>
  );
}

function LadderBlock() {
  const { t, n } = useT();
  const [view, setView] = useState<View>('both');
  const gain = (k: keyof Ladder) => Math.round((FEA.braced[k] / FEA.plain[k] - 1) * 100);
  return (
    <>
      <p className="lead">{t('results.ladder.lead')}</p>
      <div className="res-toolbar">
        <span className="field-label">{t('results.ladder.view')}</span>
        <Seg value={view} onChange={setView} label={t('results.ladder.view')} options={(['plain', 'braced', 'both'] as View[]).map((v) => ({ id: v, label: t(`results.ladder.${v}`) }))} />
        <SrcChip s="fea" />
      </div>
      <div className="res-chart panel">
        <LadderChart view={view} />
      </div>
      <div className="grid grid-4 res-steps">
        {STEPS.map((k) => (
          <div key={k}>
            <div className="card">
              <h3>{t(`results.ladder.steps.${k}`)}</h3>
              <p>{t(`results.ladder.stepsP.${k}`)}</p>
              <div className="res-step-num num">
                <span>{n(FEA.plain[k])}</span>
                <i aria-hidden="true">→</i>
                <span className="hot">{n(FEA.braced[k])}</span>
                <small>{t('results.ladder.kg')} · +{gain(k)} %</small>
              </div>
            </div>
          </div>
        ))}
      </div>
      <p className="callout">{t('results.ladder.gain', { fail: gain('fail'), short: gain('short') })}</p>
    </>
  );
}

/* ───────────────────────── figures + lightbox ───────────────────────── */

function Figure({ id, file, w, h, onOpen }: { id: 'summary' | 'buckling'; file: string; w: number; h: number; onOpen: (src: string, alt: string) => void }) {
  const { t } = useT();
  const src = `${base}media/${file}`;
  const alt = t(`results.figures.${id}.alt`);
  return (
    <figure className="res-fig">
      <button className="res-fig-btn" onClick={() => onOpen(src, alt)} aria-label={`${t('results.figures.open')}: ${t(`results.figures.${id}.h`)}`}>
        <img src={src} alt={alt} width={w} height={h} loading="lazy" />
        <span className="res-fig-zoom" aria-hidden="true">⤢ {t('results.figures.open')}</span>
      </button>
      <figcaption>
        <h3>{t(`results.figures.${id}.h`)}</h3>
        <p>{t(`results.figures.${id}.p`)}</p>
      </figcaption>
    </figure>
  );
}

function Figures() {
  const { t, n } = useT();
  const [open, setOpen] = useState<{ src: string; alt: string } | null>(null);
  const dlg = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <>
      <p className="lead">{t('results.figures.lead')}</p>
      <div className="res-figs">
        <Figure id="summary" file="fea-summary.webp" w={1540} h={1430} onOpen={(src, alt) => setOpen({ src, alt })} />
        <div className="res-col">
          <Figure id="buckling" file="fea-buckling-mode1.webp" w={1120} h={910} onOpen={(src, alt) => setOpen({ src, alt })} />
          <div className="panel panel-pad">
            <h3>{t('results.figures.read.h')}</h3>
            <dl className="kv res-kv">
              <dt>{t('results.figures.read.stress', { kg: n(FEA.loadN / G, 0) })}</dt>
              <dd className="num">≈ {n(FEA.sigmaPeak500N)} {t('unit.mpa')}</dd>
              <dt>{t('results.figures.read.pcr')}</dt>
              <dd className="num">≈ 600 {t('unit.n')} ({n(FEA.plain.linear)} {t('unit.kg')})</dd>
              <dt>{t('results.figures.read.mode')}</dt>
              <dd>{t('results.figures.read.modeV')}</dd>
              <dt>{t('results.figures.read.brace')}</dt>
              <dd className="num">{n(FEA.braced.linear)} {t('unit.kg')}</dd>
            </dl>
          </div>
        </div>
      </div>
      <p className="tag-note">{t('results.figures.note')} <SrcChip s="fea" /></p>
      <dialog ref={dlg} className="res-dialog" onClose={() => setOpen(null)} onClick={(e) => e.target === dlg.current && setOpen(null)}>
        {open && <img src={open.src} alt={open.alt} />}
        <button className="btn btn-sm res-dialog-close" onClick={() => setOpen(null)}>✕ {t('results.figures.close')}</button>
      </dialog>
    </>
  );
}

/* ───────────────────────── video ───────────────────────── */

function VideoBlock() {
  const { t } = useT();
  return (
    <div className="split res-video">
      <div className="shot">
        <video controls preload="none" playsInline poster={`${base}media/class-presentation-kk-poster.webp`} src={`${base}media/class-presentation-kk.mp4`}>
          {t('results.video.no')}
        </video>
      </div>
      <div>
        <p className="lead">{t('results.video.lead')}</p>
        <p className="mute small">{t('results.video.credits')}</p>
        <div className="btn-row">
          <a className="btn btn-sm" href={`${base}media/class-presentation-kk.mp4`} download>{t('results.video.download')}</a>
          <Link to="/lab" className="btn btn-sm btn-ghost">{t('nav.lab')} →</Link>
          <Link to="/team" className="btn btn-sm btn-ghost">{t('nav.team')} →</Link>
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── model vs print ───────────────────────── */

function PrintBlock() {
  const { t, n } = useT();
  const [printed, setPrinted] = useState(true);
  const E = printed ? 1800 : 2000;
  const mass = printed ? GEO.massPrintedG : GEO.massModelG;
  const defl = TEST_SETUP.femDeflectionAt15kgMm * (1800 / E);
  const under = ((GEO.massModelG - GEO.massPrintedG) / GEO.massModelG) * 100;
  return (
    <div className="split res-print">
      <figure className="shot">
        <img src={`${base}media/photo-printed-truss.webp`} alt={t('results.print.photoAlt')} width={1600} height={720} loading="lazy" />
        <figcaption className="small mute res-photo-cap">{t('results.print.photo')}</figcaption>
      </figure>
      <div>
        <p className="lead">{t('results.print.lead')}</p>
        <Seg value={printed ? 'printed' : 'designed'} onChange={(v) => setPrinted(v === 'printed')} label={t('results.sec.print')} options={[{ id: 'designed', label: t('results.print.asDesigned') }, { id: 'printed', label: t('results.print.asPrinted') }]} />
        <dl className="kv res-kv">
          <dt>{t('results.print.mass')}</dt>
          <dd className="num">{n(mass, 1)} {t('unit.g')} <SrcChip s={printed ? 'weighed' : 'stl'} /></dd>
          <dt>{t('results.print.E')}</dt>
          <dd className="num">{n(E)} {t('unit.mpa')} <SrcChip s={printed ? 'model' : 'stl'} /></dd>
          <dt>{t('results.print.defl')}</dt>
          <dd className="num">{n(defl, 2)} {t('unit.mm')} <SrcChip s={printed ? 'fea' : 'model'} /></dd>
        </dl>
        <p className="callout warn">{t('results.print.under', { p: n(under, 1), g: n(GEO.massModelG - GEO.massPrintedG, 1) })}. {t('results.print.deflModel')}</p>
      </div>
    </div>
  );
}

/* ───────────────────────── experiment log ───────────────────────── */

const num = (s: string): number | undefined => {
  const v = parseFloat(s.replace(',', '.').trim());
  return Number.isFinite(v) ? v : undefined;
};

function download(name: string, mime: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/** 1-2-5 step for axis ticks */
function niceStep(x: number): number {
  const p = Math.pow(10, Math.floor(Math.log10(x)));
  const f = x / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}

function Parity({ pts }: { pts: Array<{ p: number; m: number; failed: boolean }> }) {
  const { t } = useT();
  const clip = useId();
  const W = 380, H = 320, L = 48, B = 42, T = 14, R = 14;
  const raw = Math.max(0.5, ...pts.flatMap((q) => [q.p, q.m])) * 1.08;
  const step = niceStep(raw / 4);
  const max = Math.ceil(raw / step) * step;
  const sx = (v: number) => L + (v / max) * (W - L - R);
  const sy = (v: number) => H - B - (v / max) * (H - B - T);
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => +(i * step).toFixed(3));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="load-chart res-parity" role="img" aria-label={t('results.log.chart.h')}>
      <clipPath id={clip}><rect x={L} y={T} width={W - L - R} height={H - B - T} /></clipPath>
      <g clipPath={`url(#${clip})`}>
        <polygon points={`${sx(0)},${sy(0)} ${sx(max)},${sy(max * 0.9)} ${sx(max)},${sy(max * 1.1)}`} fill="rgba(58,208,255,.08)" />
        <line x1={sx(0)} y1={sy(0)} x2={sx(max)} y2={sy(max)} stroke="#3ad0ff" strokeWidth="1.5" strokeDasharray="5 4" />
      </g>
      {ticks.map((v) => (
        <g key={v}>
          <line x1={sx(v)} x2={sx(v)} y1={H - B} y2={H - B + 4} stroke="#6c7a90" />
          <text x={sx(v)} y={H - B + 16} textAnchor="middle" className="lad-tick">{v}</text>
          <line x1={L - 4} x2={L} y1={sy(v)} y2={sy(v)} stroke="#6c7a90" />
          <text x={L - 8} y={sy(v) + 4} textAnchor="end" className="lad-tick">{v}</text>
        </g>
      ))}
      <rect x={L} y={T} width={W - L - R} height={H - B - T} fill="none" stroke="rgba(255,255,255,.12)" />
      <text x={(L + W - R) / 2} y={H - 6} textAnchor="middle" className="lad-axis">{t('results.log.chart.x')}</text>
      <text x={12} y={(T + H - B) / 2} textAnchor="middle" transform={`rotate(-90 12 ${(T + H - B) / 2})`} className="lad-axis">{t('results.log.chart.y')}</text>
      {pts.map((q, i) => (
        <circle key={i} cx={sx(q.p)} cy={sy(q.m)} r={5.5} fill={q.failed ? '#ff4d5e' : '#ff7a1a'} stroke="#0b0c0f" strokeWidth="1.5" />
      ))}
      <g className="lad-key">
        <line x1={L + 12} x2={L + 34} y1={T + 16} y2={T + 16} stroke="#3ad0ff" strokeDasharray="5 4" strokeWidth="1.5" />
        <text x={L + 40} y={T + 20} className="lad-tick">{t('results.log.chart.ideal')}</text>
        <rect x={L + 12} y={T + 28} width={22} height={9} fill="rgba(58,208,255,.18)" />
        <text x={L + 40} y={T + 36} className="lad-tick">{t('results.log.chart.band')}</text>
      </g>
    </svg>
  );
}

function AddForm() {
  const { t } = useT();
  const log = useLog();
  const [kg, setKg] = useState('15');
  const [x, setX] = useState('125');
  const [br, setBr] = useState(false);
  const [meas, setMeas] = useState('');
  const [mass, setMass] = useState('');
  const [note, setNote] = useState('');
  const kgV = num(kg);
  const xV = num(x);
  const ok = kgV != null && kgV > 0 && xV != null && xV >= 0 && xV <= GEO.spanMm;
  const go = () => {
    if (!ok || kgV == null || xV == null) return;
    const lc = loadCase({ kg: kgV, xMm: xV, bracing: br });
    log.add({ kg: kgV, xMm: xV, share: 0.5, bracing: br, predictedMm: lc.maxDeflMm, measuredMm: num(meas), massG: num(mass), note: note.trim() || undefined });
    setMeas('');
    setNote('');
  };
  return (
    <form className="res-add panel panel-pad" onSubmit={(e) => { e.preventDefault(); go(); }}>
      <h3>{t('results.log.add.h')}</h3>
      <div className="res-add-grid">
        <label className="field"><span className="field-label">{t('results.log.add.kg')}</span><input type="text" inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} /></label>
        <label className="field"><span className="field-label">{t('results.log.add.x')}</span><input type="text" inputMode="decimal" value={x} onChange={(e) => setX(e.target.value)} /></label>
        <label className="field"><span className="field-label">{t('results.log.add.meas')}</span><input type="text" inputMode="decimal" value={meas} onChange={(e) => setMeas(e.target.value)} /></label>
        <label className="field"><span className="field-label">{t('results.log.add.mass')}</span><input type="text" inputMode="decimal" value={mass} onChange={(e) => setMass(e.target.value)} /></label>
        <label className="field res-add-note"><span className="field-label">{t('results.log.add.note')}</span><input type="text" value={note} onChange={(e) => setNote(e.target.value)} maxLength={160} /></label>
        <div className="field res-add-sw"><Switch label={t('results.log.add.br')} checked={br} onChange={setBr} /></div>
      </div>
      <div className="btn-row">
        <button type="submit" className="btn btn-sm btn-primary" disabled={!ok}>{t('results.log.add.go')}</button>
        <span className="mute small">{t('results.log.add.hint')}</span>
      </div>
    </form>
  );
}

function Row({ e }: { e: LogEntry }) {
  const { t, n, locale } = useT();
  const log = useLog();
  const diff = e.measuredMm != null && e.predictedMm > 0 ? ((e.measuredMm - e.predictedMm) / e.predictedMm) * 100 : null;
  return (
    <tr>
      <td className="num">{new Date(e.t).toLocaleDateString(locale)}</td>
      <td className="num">{n(e.kg, 1)}</td>
      <td className="num">{n(e.xMm, 0)}</td>
      <td>{e.bracing ? t('results.log.yes') : t('results.log.no')}</td>
      <td className="num">{n(e.predictedMm, 2)}</td>
      <td>
        <input
          key={`m${e.id}${e.measuredMm ?? ''}`}
          className="res-cell num"
          type="text"
          inputMode="decimal"
          aria-label={t('results.log.col.meas')}
          defaultValue={e.measuredMm != null ? String(e.measuredMm) : ''}
          onBlur={(ev) => {
            const v = num(ev.target.value);
            if (v !== e.measuredMm) log.update(e.id, { measuredMm: v });
          }}
        />
      </td>
      <td className={`num ${diff != null && Math.abs(diff) > 10 ? 'res-off' : ''}`}>{diff == null ? t('results.log.stats.none') : `${diff > 0 ? '+' : ''}${n(diff, 0)} %`}</td>
      <td>
        <select className="res-cell" aria-label={t('results.log.col.out')} value={e.outcome ?? ''} onChange={(ev) => log.update(e.id, { outcome: (ev.target.value || undefined) as LogEntry['outcome'] })}>
          <option value="">{t('results.log.out.none')}</option>
          <option value="ok">{t('results.log.out.ok')}</option>
          <option value="failed">{t('results.log.out.failed')}</option>
        </select>
      </td>
      <td>
        <input key={`n${e.id}${e.note ?? ''}`} className="res-cell" type="text" aria-label={t('results.log.col.note')} maxLength={160} defaultValue={e.note ?? ''} onBlur={(ev) => ev.target.value !== (e.note ?? '') && log.update(e.id, { note: ev.target.value || undefined })} />
      </td>
      <td><button className="btn icon-btn" aria-label={t('results.log.col.del')} title={t('results.log.col.del')} onClick={() => log.remove(e.id)}>✕</button></td>
    </tr>
  );
}

function ExperimentLog() {
  const { t, n } = useT();
  const log = useLog();
  const [sure, setSure] = useState(false);
  const [msg, setMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const pairs = useMemo(
    () => log.entries.filter((e) => e.measuredMm != null && e.predictedMm > 0).map((e) => ({ p: e.predictedMm, m: e.measuredMm as number, failed: e.outcome === 'failed' })),
    [log.entries],
  );
  const stats = useMemo(() => {
    if (!pairs.length) return null;
    const k = pairs.length;
    return {
      n: k,
      mae: pairs.reduce((s, q) => s + Math.abs(q.m - q.p), 0) / k,
      mape: (pairs.reduce((s, q) => s + Math.abs(q.m - q.p) / q.p, 0) / k) * 100,
      ratio: pairs.reduce((s, q) => s + q.m / q.p, 0) / k,
    };
  }, [pairs]);
  const masses = log.entries.map((e) => e.massG).filter((v): v is number => v != null);
  const avgMass = masses.length ? masses.reduce((a, b) => a + b, 0) / masses.length : null;
  const rows = [...log.entries].sort((a, b) => b.t - a.t);

  const onImport = async (f: File | undefined) => {
    if (!f) return;
    try {
      const raw = JSON.parse(await f.text());
      const list = (Array.isArray(raw) ? raw : []).filter(
        (x): x is LogEntry => x && typeof x.kg === 'number' && typeof x.xMm === 'number' && typeof x.predictedMm === 'number',
      );
      if (!list.length) throw new Error('empty');
      const have = new Set(log.entries.map((e) => e.id));
      const fresh = list.map((x) => ({ ...x, id: typeof x.id === 'string' && !have.has(x.id) ? x.id : Math.random().toString(36).slice(2, 9), t: typeof x.t === 'number' ? x.t : Date.now() }));
      log.replace([...log.entries, ...fresh]);
      setMsg(t('results.log.importOk', { n: fresh.length }));
    } catch {
      setMsg(t('results.log.importBad'));
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  return (
    <>
      <p className="lead">{t('results.log.lead')}</p>

      <div className="res-log-top">
        <div className="res-stats">
          {([
            ['n', stats ? String(stats.n) : '0'],
            ['mae', stats ? n(stats.mae, 2) : t('results.log.stats.none')],
            ['mape', stats ? `${n(stats.mape, 0)} %` : t('results.log.stats.none')],
            ['ratio', stats ? `×${n(stats.ratio, 2)}` : t('results.log.stats.none')],
          ] as Array<[string, string]>).map(([k, v]) => (
            <div key={k} className="res-stat"><b className="num">{v}</b><span>{t(`results.log.stats.${k}`)}</span></div>
          ))}
          {stats && stats.n < 3 && <p className="mute small res-stat-note">{t('results.log.stats.need')}</p>}
          {avgMass != null && <p className="mute small res-stat-note">{t('results.log.mass', { m: n(avgMass, 1) })} <SrcChip s="weighed" /></p>}
        </div>
        <div className="res-parity-wrap">
          <h3>{t('results.log.chart.h')}</h3>
          <Parity pts={pairs} />
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="panel panel-pad res-empty">
          <p>{t('results.log.empty')}</p>
          <Link to="/bench" className="btn btn-sm btn-primary">{t('results.log.openBench')} →</Link>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data res-table">
            <thead>
              <tr>
                {(['t', 'kg', 'x', 'br', 'pred', 'meas', 'diff', 'out', 'note'] as const).map((c) => <th key={c}>{t(`results.log.col.${c}`)}</th>)}
                <th><span className="sr-only">{t('results.log.col.del')}</span></th>
              </tr>
            </thead>
            <tbody>{rows.map((e) => <Row key={e.id} e={e} />)}</tbody>
          </table>
        </div>
      )}

      <AddForm />

      <div className="btn-row res-actions">
        <button className="btn btn-sm" disabled={!rows.length} onClick={() => download('truss50-log.csv', 'text/csv;charset=utf-8', '﻿' + toCsv(log.entries))}>{t('results.log.csv')}</button>
        <button className="btn btn-sm" disabled={!rows.length} onClick={() => download('truss50-log.json', 'application/json', JSON.stringify(log.entries, null, 2))}>{t('results.log.json')}</button>
        <button className="btn btn-sm" onClick={() => fileRef.current?.click()}>{t('results.log.import')}</button>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden aria-label={t('results.log.import')} onChange={(e) => onImport(e.target.files?.[0])} />
        {sure ? (
          <span className="res-sure" role="alertdialog" aria-label={t('results.log.clearSure')}>
            {t('results.log.clearSure')}
            <button className="btn btn-sm btn-danger" onClick={() => { log.clear(); setSure(false); }}>{t('results.log.clearYes')}</button>
            <button className="btn btn-sm btn-ghost" onClick={() => setSure(false)}>{t('results.log.clearNo')}</button>
          </span>
        ) : (
          <button className="btn btn-sm btn-ghost" disabled={!rows.length} onClick={() => setSure(true)}>{t('results.log.clear')}</button>
        )}
        <span className="mute small" role="status">{msg}</span>
      </div>
    </>
  );
}

/* ───────────────────────── page ───────────────────────── */

export default function Results() {
  const { t } = useT();
  return (
    <>
      <header className="container page-title">
        <p className="eyebrow">▤ {t('nav.results')}</p>
        <h1>{t('results.title')}</h1>
        <p>{t('results.lead')}</p>
        <Kpis />
      </header>

      <section className="container section tight res-sec" id="ladder">
        <div className="section-head"><h2>{t('results.sec.ladder')}</h2></div>
        <LadderBlock />
      </section>

      <section className="container section tight res-sec" id="figures">
        <div className="section-head"><h2>{t('results.sec.figures')}</h2></div>
        <Figures />
      </section>

      <section className="container section tight res-sec" id="video">
        <div className="section-head"><h2>{t('results.sec.video')}</h2></div>
        <VideoBlock />
      </section>

      <section className="container section tight res-sec" id="print">
        <div className="section-head"><h2>{t('results.sec.print')}</h2></div>
        <PrintBlock />
      </section>

      <section className="container section tight res-sec" id="log">
        <div className="section-head"><h2>{t('results.sec.log')}</h2></div>
        <ExperimentLog />
      </section>
    </>
  );
}
