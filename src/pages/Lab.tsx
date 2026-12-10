import { useMemo, useState } from 'react';
import { Tex } from '../components/Tex';
import { SliderField } from '../components/controls';
import { Reveal } from '../app/motion';
import { useT } from '../i18n';
import { GEO, G, trussMembers, trussNodes } from '../engineering/geometry';
import { TEX, chordForceN, diagonalForceN, diagonalLengthMm, eulerN, inertiaMm4, massG, momentNmm, panelAngleDeg, reactionN, stressMPa } from '../engineering/formulas';
import { FEA, maxSelfSupportingScale } from '../engineering/capacity';
import { PETG } from '../engineering/materials';
import { solveBridge } from '../engineering/truss';
import { KT, loadCase } from '../three/loadCase';
import '../styles/lab.css';

type Src = 'stl' | 'video' | 'fea' | 'weighed' | 'model' | 'assumed';
const SRC_CLASS: Record<Src, string> = { stl: 'chip-blue', video: 'chip-accent', fea: 'chip-accent', weighed: 'chip-ok', model: 'chip-warn', assumed: 'chip-warn' };

function SrcChip({ s }: { s: Src }) {
  const { t } = useT();
  return <span className={`chip ${SRC_CLASS[s]}`}>{t(`lab.src.${s}`)}</span>;
}

function Chain() {
  const { t, lang } = useT();
  const [kg, setKg] = useState(15);
  const [E, setE] = useState(1800);
  const f = (v: number, d = 1) => (lang === 'en' ? v.toFixed(d) : v.toFixed(d).replace('.', '{,}'));
  const p = (v: number, d = 1) => (lang === 'en' ? v.toFixed(d) : v.toFixed(d).replace('.', ','));
  const F = kg * G;
  const m = massG(GEO.volumeMm3, GEO.rhoGcm3);
  const theta = panelAngleDeg();
  const R = reactionN(F);
  const Nd = diagonalForceN(F);
  const M = momentNmm(F);
  const S = chordForceN(F);
  const A = GEO.sections.topChord.areaMm2;
  const sigma = stressMPa(S, A);
  const site = useMemo(() => loadCase({ kg, xMm: 125, bracing: false }), [kg]);
  const I = inertiaMm4(GEO.sections.topChord.wMm, GEO.sections.topChord.hMm);
  const Pcr = eulerN(E, I, GEO.panelMm, 1);
  const kgU = t('unit.kg');
  const steps: Array<{ tex: string[]; res: string; src: Src; extra?: string }> = [
    { tex: [TEX.mass, String.raw`m = ${f(GEO.rhoGcm3, 2)} \cdot ${f(GEO.volumeMm3 / 1000, 2)}\ \text{cm}^3 = ${f(m, 1)}\ \text{${t('unit.g')}}`], res: `${p(m, 1)} ${t('unit.g')}`, src: 'stl', extra: `${t('lab.src.weighed')}: ${p(GEO.massPrintedG, 1)} ${t('unit.g')}` },
    { tex: [TEX.angle, String.raw`\tan\theta = \frac{${f(GEO.clearHeightMm, 0)}}{${f(GEO.panelMm / 2, 2)}} = ${f(Math.tan((theta * Math.PI) / 180), 2)} \Rightarrow \theta \approx ${f(theta, 1)}^\circ`, TEX.diagonal + String.raw`= ${f(diagonalLengthMm(), 1)}\ \text{${t('unit.mm')}}`], res: `${p(theta, 1)}°`, src: 'video' },
    { tex: [TEX.weight, String.raw`F = ${f(kg, 1)} \cdot ${f(G, 3)} = ${f(F, 1)}\ \text{${t('unit.n')}}`], res: `${p(F, 1)} ${t('unit.n')}`, src: 'video' },
    { tex: [TEX.reaction, String.raw`R = \frac{${f(F, 1)}}{4} = ${f(R, 1)}\ \text{${t('unit.n')}}`], res: `${p(R, 1)} ${t('unit.n')}`, src: 'video' },
    { tex: [TEX.diagForce, String.raw`N_d = \frac{${f(R, 1)}}{\sin 60^\circ} = ${f(Nd, 1)}\ \text{${t('unit.n')}}`], res: `${p(Nd, 1)} ${t('unit.n')}`, src: 'video' },
    { tex: [TEX.moment, String.raw`M = \frac{${f(F, 1)} \cdot ${GEO.spanMm}}{4} = ${f(M / 1000, 2)}\ \text{${t('unit.n')}·${t('unit.m')}}`], res: `${p(M / 1000, 2)} ${t('unit.n')}·${t('unit.m')}`, src: 'video' },
    { tex: [TEX.chordForce, String.raw`S = \frac{${f(M, 0)}}{2 \cdot ${f(GEO.clearHeightMm, 0)}} = ${f(S, 1)}\ \text{${t('unit.n')}}`], res: `${p(S, 1)} ${t('unit.n')}`, src: 'video' },
    { tex: [TEX.stress, String.raw`\sigma = \frac{${f(S, 1)}}{${f(A, 2)}} = ${f(sigma, 1)}\ \text{${t('unit.mpa')}}`], res: `${p(sigma, 1)} ${t('unit.mpa')}`, src: 'video', extra: `FEM (${t('lab.src.fea')}): 11,2 ${t('unit.mpa')} @ 15 ${kgU}` },
    { tex: [String.raw`\delta_{\text{FEM}} = 0{,}09\ \text{mm/kg} \cdot ${f(kg, 1)}\ \text{kg} = ${f(0.09 * kg, 2)}\ \text{mm}`, String.raw`\delta_{\text{site}} = ${f(site.maxDeflMm, 2)}\ \text{mm}`], res: `${p(site.maxDeflMm, 2)} ${t('unit.mm')}`, src: 'model' },
    { tex: [TEX.euler, String.raw`I = \frac{4{,}4 \cdot 4{,}4^3}{12} = ${f(I, 1)}\ \text{mm}^4,\quad P_{cr} = \frac{\pi^2 \cdot ${f(E, 0)} \cdot ${f(I, 1)}}{(1 \cdot ${f(GEO.panelMm, 1)})^2} = ${f(Pcr, 0)}\ \text{${t('unit.n')}}`], res: `${p(Pcr, 0)} ${t('unit.n')} · ×${p(Pcr / S, 1)}`, src: 'model' },
  ];
  const keys = ['mass', 'angle', 'weight', 'reaction', 'diag', 'moment', 'chord', 'stress', 'fem', 'euler'] as const;
  return (
    <div className="chain-layout">
      <aside className="chain-inputs panel panel-pad">
        <h3>{t('lab.chain.load')}</h3>
        <SliderField label={t('lab.chain.load')} value={kg} min={1} max={60} step={0.5} onChange={setKg} format={(v) => `${v.toFixed(1).replace('.', lang === 'en' ? '.' : ',')} ${kgU}`} />
        <SliderField label={t('lab.chain.young')} value={E} min={1000} max={3500} step={50} onChange={setE} format={(v) => `${v} ${t('unit.mpa')}`} />
        <p className="tag-note">{t('lab.chain.youngNote')}</p>
      </aside>
      <ol className="chain-steps">
        {steps.map((s, i) => (
          <Reveal key={i}>
            <li className="chain-step">
              <header>
                <h3>{t(`lab.chain.${keys[i]}.h`)}</h3>
                <SrcChip s={s.src} />
              </header>
              <p>{t(`lab.chain.${keys[i]}.p`)}</p>
              {s.tex.map((x, j) => (
                <Tex key={j} tex={x} block className="formula" />
              ))}
              <div className="step-result">
                <span>{t('lab.chain.result')}</span>
                <b>{s.res}</b>
                {s.extra && <em>{s.extra}</em>}
              </div>
            </li>
          </Reveal>
        ))}
      </ol>
    </div>
  );
}

function SolverSvg({ kg, x }: { kg: number; x: number }) {
  const { t, n } = useT();
  const nodes = useMemo(trussNodes, []);
  const members = useMemo(trussMembers, []);
  const res = useMemo(() => solveBridge(kg * G, x, 1800), [kg, x]);
  const sx = (mm: number) => 50 + mm * 3.2;
  const sz = (mm: number) => 250 - mm * 4.6;
  const maxN = res.maxAbsN || 1;
  const ex = Math.min(40, 16 / Math.max(res.midDeflectionMm * 4.6, 0.001));
  const dp = (i: number): [number, number] => [sx(nodes[i].x + res.u[i][0] * ex), sz(nodes[i].z + res.u[i][1] * ex)];
  return (
    <svg viewBox="0 0 900 300" className="solver-svg" role="img" aria-label={t('lab.sec.solver')}>
      <defs>
        <marker id="arr" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#e9eef6" /></marker>
      </defs>
      <rect x="0" y="0" width="900" height="300" fill="none" />
      {members.map((m) => {
        const N = res.N[m.id];
        const a = nodes[m.a], b = nodes[m.b];
        const w = 2 + 9 * (Math.abs(N) / maxN);
        const col = Math.abs(N) < 0.005 * maxN ? '#6c7a90' : N > 0 ? '#3ad0ff' : '#ff7a1a';
        return <line key={m.id} x1={sx(a.x)} y1={sz(a.z)} x2={sx(b.x)} y2={sz(b.z)} stroke={col} strokeWidth={w} strokeLinecap="round" opacity="0.92" />;
      })}
      {members.map((m) => {
        const [x1, y1] = dp(m.a), [x2, y2] = dp(m.b);
        return <line key={`d${m.id}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#e9eef6" strokeWidth="1" strokeDasharray="4 4" opacity="0.7" />;
      })}
      {nodes.map((nd) => (
        <circle key={nd.id} cx={sx(nd.x)} cy={sz(nd.z)} r="4.5" fill="#05070a" stroke="#e9eef6" strokeWidth="1.5" />
      ))}
      {kg > 0 && (
        <g>
          <line x1={sx(x)} y1={36} x2={sx(x)} y2={sz(GEO.zTopMm) - 10} stroke="#e9eef6" strokeWidth="2.5" markerEnd="url(#arr)" />
          <text x={sx(x)} y={26} textAnchor="middle" fill="#ffd23f" fontSize="14" fontFamily="var(--font-mono)">{n(kg, 1)} {t('unit.kg')}</text>
        </g>
      )}
      {[0, GEO.spanMm].map((px, i) => (
        <g key={px}>
          <path d={`M${sx(px)} ${sz(0) + 24} l-9 16 h18 z`} fill="none" stroke="#6c7a90" strokeWidth="2" />
          <text x={sx(px)} y={sz(0) + 62} textAnchor="middle" fill="#a2afc3" fontSize="12" fontFamily="var(--font-mono)">{n(i === 0 ? res.reactions.left : res.reactions.right, 1)} {t('unit.n')}</text>
        </g>
      ))}
      <g fontSize="12" fontFamily="var(--font-mono)" fill="#a2afc3">
        <line x1="640" y1="286" x2="670" y2="286" stroke="#3ad0ff" strokeWidth="4" /><text x="676" y="290">{t('lab.solver.tension')}</text>
        <line x1="740" y1="286" x2="770" y2="286" stroke="#ff7a1a" strokeWidth="4" /><text x="776" y="290">{t('lab.solver.compression')}</text>
      </g>
    </svg>
  );
}

function Solver() {
  const { t, n } = useT();
  const [kg, setKg] = useState(15);
  const [x, setX] = useState(125);
  const members = useMemo(trussMembers, []);
  const res = useMemo(() => solveBridge(kg * G, x, 1800), [kg, x]);
  const maxN = res.maxAbsN || 1;
  return (
    <div>
      <p className="lead">{t('lab.solver.lead')}</p>
      <div className="solver-controls">
        <SliderField label={t('lab.solver.load')} value={kg} min={0} max={60} step={0.5} onChange={setKg} format={(v) => `${n(v, 1)} ${t('unit.kg')}`} />
        <SliderField label={t('lab.solver.pos')} value={x} min={0} max={250} step={1} onChange={setX} format={(v) => `${n(v)} ${t('unit.mm')}`} />
      </div>
      <div className="panel panel-pad"><SolverSvg kg={kg} x={x} /></div>
      <dl className="kv solver-kv">
        <dt>{t('lab.solver.defl')}</dt><dd>{n(res.midDeflectionMm, 2)} {t('unit.mm')}</dd>
        <dt>{t('lab.solver.maxN')}</dt><dd>{n(res.maxAbsN, 1)} {t('unit.n')}</dd>
        <dt>{t('lab.solver.reactions')}</dt><dd>{n(res.reactions.left, 1)} / {n(res.reactions.right, 1)} {t('unit.n')}</dd>
      </dl>
      <div className="table-wrap">
        <table className="data">
          <thead><tr><th>{t('lab.solver.member')}</th><th>{t('lab.solver.kind')}</th><th>{t('lab.solver.force')}</th><th>{t('lab.solver.stress')}</th><th>{t('lab.solver.state')}</th></tr></thead>
          <tbody>
            {members.map((m) => {
              const N = res.N[m.id];
              const state = Math.abs(N) < 0.005 * maxN ? 'zero' : N > 0 ? 'tension' : 'compression';
              return (
                <tr key={m.id}>
                  <td className="num">#{m.id}</td>
                  <td>{t(`lab.solver.kinds.${m.kind}`)}</td>
                  <td className="num">{n(N, 1)}</td>
                  <td className="num">{n(res.sigma[m.id], 2)}</td>
                  <td><span className={`chip ${state === 'tension' ? 'chip-blue' : state === 'compression' ? 'chip-accent' : ''}`}>{t(`lab.solver.${state}`)}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="tag-note">{t('lab.solver.note')}</p>
    </div>
  );
}

function ScaleLaw() {
  const { t, n } = useT();
  const [lg, setLg] = useState(0.5);
  const s = Math.pow(10, lg);
  const massGs = GEO.massPrintedG * s ** 3;
  const cap = FEA.plain.short * s * s;
  const ratio = (cap * 1000) / massGs;
  const smax = maxSelfSupportingScale(FEA.plain.short, GEO.massPrintedG);
  const fmtMass = (g: number) => (g >= 1e6 ? `${n(g / 1e6, 1)} ${t('unit.t')}` : g >= 1000 ? `${n(g / 1000, 1)} ${t('unit.kg')}` : `${n(g, 0)} ${t('unit.g')}`);
  const W = 420, H = 220, L = 40, B = 28;
  const X = (v: number) => L + (v / 3.2) * (W - L - 10);
  const Y = (v: number) => H - B - ((v - 1) / 10) * (H - B - 12);
  const line = (f: (l: number) => number) => Array.from({ length: 33 }, (_, i) => `${X(i * 0.1)},${Y(f(i * 0.1))}`).join(' ');
  return (
    <div className="split">
      <div>
        <p className="lead">{t('lab.scale.lead')}</p>
        <Tex tex={TEX.squareCube} block className="formula" />
        <SliderField label={t('lab.scale.s')} value={lg} min={0} max={3.2} step={0.01} onChange={setLg} format={() => `×${n(s, s < 10 ? 1 : 0)}`} />
        <dl className="kv">
          <dt>{t('lab.scale.length')}</dt><dd>{n(0.27 * s, s < 10 ? 2 : 1)} {t('unit.m')}</dd>
          <dt>{t('lab.scale.mass')}</dt><dd>{fmtMass(massGs)}</dd>
          <dt>{t('lab.scale.cap')}</dt><dd>{fmtMass(cap * 1000)}</dd>
          <dt>{t('lab.scale.ratio')}</dt><dd>{n(ratio, ratio < 10 ? 1 : 0)}</dd>
        </dl>
        <div className="callout">
          <b>{t('lab.scale.smax')}</b><br />
          {t('lab.scale.smaxVal', { s: n(Math.round(smax / 10) * 10), l: n((GEO.spanMm / 1000) * smax, 0) })}
        </div>
        <p className="tag-note">{t('lab.scale.note')}</p>
      </div>
      <div className="panel panel-pad">
        <svg viewBox={`0 0 ${W} ${H}`} className="scale-svg" role="img" aria-label={t('lab.sec.scale')}>
          <polyline fill="none" stroke="#3ad0ff" strokeWidth="2.4" points={line((l) => Math.log10(FEA.plain.short * 1000) + 2 * l)} />
          <polyline fill="none" stroke="#ff7a1a" strokeWidth="2.4" points={line((l) => Math.log10((GEO.massPrintedG / 2) * 1) + 3 * l)} />
          <line x1={X(lg)} x2={X(lg)} y1={12} y2={H - B} stroke="#fff" strokeDasharray="3 3" />
          <line x1={L} y1={H - B} x2={W - 10} y2={H - B} stroke="#6c7a90" />
          <line x1={L} y1={12} x2={L} y2={H - B} stroke="#6c7a90" />
          {[0, 1, 2, 3].map((v) => <text key={v} x={X(v)} y={H - 10} textAnchor="middle" fontSize="10" fill="#a2afc3" fontFamily="var(--font-mono)">×{10 ** v}</text>)}
          <text x={X(1.5)} y={Y(Math.log10(FEA.plain.short * 1000) + 3) - 10} textAnchor="middle" fontSize="11" fill="#3ad0ff">{t('lab.scale.cap')} ∝ s²</text>
          <text x={X(2.35)} y={Y(Math.log10(GEO.massPrintedG / 2) + 7.05) + 20} textAnchor="middle" fontSize="11" fill="#ff7a1a">{t('lab.scale.mass')} ∝ s³</text>
        </svg>
      </div>
    </div>
  );
}

export default function Lab() {
  const { t, n } = useT();
  const rows: Array<[string, string, Src]> = [
    ['span', `${GEO.spanMm} ${t('unit.mm')}`, 'stl'],
    ['panels', `${GEO.panels}`, 'stl'],
    ['theta', `${GEO.angleDeg}°`, 'video'],
    ['h', `${GEO.clearHeightMm} ${t('unit.mm')}`, 'video'],
    ['rho', `${n(PETG.rho, 2)} ${t('unit.g')}/${t('unit.cm3')}`, 'assumed'],
    ['vol', `${n(GEO.volumeMm3 / 1000, 2)} ${t('unit.cm3')}`, 'stl'],
    ['mpm', `${n(GEO.massModelG, 1)} ${t('unit.g')}`, 'stl'],
    ['mpr', `${n(GEO.massPrintedG, 1)} ${t('unit.g')}`, 'weighed'],
    ['e', `1800 ${t('unit.mpa')}`, 'fea'],
    ['femd', `1,35 ${t('unit.mm')}`, 'fea'],
    ['fems', `11,2 ${t('unit.mpa')}`, 'fea'],
    ['lin', `${FEA.plain.linear} / ${FEA.braced.linear} ${t('unit.kg')}`, 'fea'],
    ['fail', `${FEA.plain.fail} / ${FEA.braced.fail} ${t('unit.kg')}`, 'fea'],
    ['shortv', `${FEA.plain.short} / ${FEA.braced.short} ${t('unit.kg')}`, 'fea'],
    ['longv', `${FEA.plain.long} / ${FEA.braced.long} ${t('unit.kg')}`, 'fea'],
    ['brace', `+${n(GEO.braceMassG, 1)} ${t('unit.g')}`, 'fea'],
    ['kt', `≈ ${n(KT, 2)}`, 'model'],
  ];
  return (
    <>
      <header className="container page-title">
        <p className="eyebrow">∑ {t('nav.lab')}</p>
        <h1>{t('lab.title')}</h1>
        <p>{t('lab.lead')}</p>
      </header>
      <section className="container section tight">
        <h2>{t('lab.sec.chain')}</h2>
        <Chain />
      </section>
      <section className="container section tight">
        <h2>{t('lab.sec.solver')}</h2>
        <Solver />
      </section>
      <section className="container section tight">
        <h2>{t('lab.sec.scale')}</h2>
        <ScaleLaw />
      </section>
      <section className="container section tight">
        <h2>{t('lab.sec.consts')}</h2>
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>{t('lab.consts.head.name')}</th><th>{t('lab.consts.head.value')}</th><th>{t('lab.consts.head.source')}</th></tr></thead>
            <tbody>
              {rows.map(([k, v, s]) => (
                <tr key={k}><td>{t(`lab.consts.rows.${k}`)}</td><td className="num">{v}</td><td><SrcChip s={s} /></td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
