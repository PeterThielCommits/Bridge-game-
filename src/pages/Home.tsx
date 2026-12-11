import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { Stage } from '../three/Stage';
import { BridgeMesh } from '../three/BridgeMesh';
import { useBridge } from '../three/useBridge';
import { hasWebGL, isLowEnd, prefersReducedMotion } from '../three/webgl';
import { loadCase } from '../three/loadCase';
import { LoadBlock } from '../three/overlays';
import type { PaintMode } from '../three/paint';
import { Link } from '../app/router';
import { Reveal } from '../app/motion';
import { PEOPLE } from '../data/team';
import { useT } from '../i18n';
import { GEO } from '../engineering/geometry';
import { FEA } from '../engineering/capacity';
import '../styles/home.css';

const base = (import.meta as unknown as { env: { BASE_URL: string } }).env.BASE_URL;

interface StepDef {
  explode: number;
  kg: number;
  paint: PaintMode;
  cam: [number, number, number];
  look: [number, number, number];
  print?: boolean;
  to: string;
}

const STEPS: StepDef[] = [
  { explode: 0, kg: 0, paint: 'plain', cam: [3.5, 1.75, 4.6], look: [0, 0.2, 0], to: '/studio' },
  { explode: 1, kg: 0, paint: 'part', cam: [3.0, 1.9, 4.8], look: [0, 0.42, 0], to: '/studio' },
  { explode: 0, kg: 15, paint: 'stress', cam: [0.6, 0.7, 4.5], look: [0, 0.2, 0], to: '/lab' },
  { explode: 0, kg: 49, paint: 'stress', cam: [-2.2, 2.1, 3.7], look: [0, 0.2, 0], to: '/bench' },
  { explode: 0, kg: 0, paint: 'plain', cam: [3.2, 1.5, 4.1], look: [0, 0.2, 0], print: true, to: '/studio' },
];

function CameraRig({ step, wide }: { step: StepDef; wide: boolean }) {
  const { camera, size, pointer } = useThree();
  const reduce = useMemo(prefersReducedMotion, []);
  const cur = useRef({ p: new THREE.Vector3(...step.cam), l: new THREE.Vector3(...step.look) });
  useFrame((_, dt) => {
    const k = reduce ? 1 : 1 - Math.exp(-dt * 2.6);
    cur.current.p.lerp(new THREE.Vector3(...step.cam), k);
    cur.current.l.lerp(new THREE.Vector3(...step.look), k);
    const px = reduce ? 0 : pointer.x * 0.22;
    const py = reduce ? 0 : pointer.y * 0.1;
    camera.position.set(cur.current.p.x + px, cur.current.p.y + py, cur.current.p.z);
    camera.lookAt(cur.current.l);
    // keep the bridge clear of the text card: right on wide screens, up on phones
    const w = size.width;
    const h = size.height;
    (camera as THREE.PerspectiveCamera).setViewOffset(w, h, wide ? -0.2 * w : 0, wide ? 0 : 0.14 * h, w, h);
  });
  return null;
}

function HomeScene({ stepIndex }: { stepIndex: number }) {
  const step = STEPS[stepIndex];
  const { data, lod } = useBridge({ fullMesh: !isLowEnd() });
  const [v, setV] = useState({ explode: 0, kg: 0, print: 1 });
  const wide = typeof window !== 'undefined' && window.innerWidth > 860;
  const reduce = useMemo(prefersReducedMotion, []);
  const live = useRef({ explode: 0, kg: 0, print: 1 });

  // ease numeric scene values towards the active step; loop the print animation while on the print step
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let printT = 0;
    const cur = live.current;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const k = reduce ? 1 : 1 - Math.exp(-dt * 3.2);
      let moving = false;
      const ease = (a: number, b: number) => {
        const d = b - a;
        if (Math.abs(d) < 0.002) return b;
        moving = true;
        return a + d * k;
      };
      cur.explode = ease(cur.explode, step.explode);
      cur.kg = ease(cur.kg, step.kg);
      if (step.print) {
        printT += dt;
        cur.print = reduce ? 1 : Math.min(1, (printT % 11) / 9.5);
        moving = true;
      } else cur.print = ease(cur.print, 1);
      setV({ ...cur });
      if (moving) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [step, reduce]);

  const lc = useMemo(() => (v.kg > 0.05 ? loadCase({ kg: v.kg, xMm: 125, bracing: false }) : null), [v.kg]);
  const ex = lc ? Math.min(8, 16 / Math.max(lc.maxDeflMm, 0.01)) : 8;
  const deformOpts = useMemo(
    () => ({ u: lc ? lc.res.u : null, exaggeration: ex, buckle: lc ? lc.buckleMm : 0, explode: v.explode }),
    [lc, ex, v.explode],
  );
  const printing = !!step.print && v.print < 1;
  return (
    <Stage env="studio" controls={false} floor camera={STEPS[0].cam}>
      <CameraRig step={step} wide={wide} />
      {data && (
        <BridgeMesh
          data={data}
          lod={lod}
          finish={step.print ? 'print' : 'satin'}
          paintMode={step.paint}
          util={lc?.util}
          deform={deformOpts}
          printY={printing ? Math.max(0.0006, v.print * GEO.heightMm * 0.01) : null}
        />
      )}
      {lc && <LoadBlock kg={Math.round(v.kg)} xMm={125} lift={lc.res.u[3][1] * ex * 0.01} unit="kg" />}
    </Stage>
  );
}

const ICONS: Record<string, string> = { studio: '◈', lab: '∑', materials: '⬡', results: '▥', blueprint: '▣', bench: '⚖', play: '▶', teach: '✎' };

export default function Home() {
  const { t, n } = useT();
  const [active, setActive] = useState(0);
  const [inStory, setInStory] = useState(true);
  const storyRef = useRef<HTMLDivElement>(null);
  const refs = useRef<Array<HTMLElement | null>>([]);
  const webgl = useMemo(hasWebGL, []);
  const cap = FEA.plain;

  useEffect(() => {
    const io = new IntersectionObserver(
      (es) => es.forEach((e) => e.isIntersecting && setActive(Number((e.target as HTMLElement).dataset.step))),
      { rootMargin: '-45% 0px -45% 0px' },
    );
    refs.current.forEach((el) => el && io.observe(el));
    const io2 = new IntersectionObserver(([e]) => setInStory(e.isIntersecting), { rootMargin: '0px 0px -40% 0px' });
    if (storyRef.current) io2.observe(storyRef.current);
    return () => (io.disconnect(), io2.disconnect());
  }, []);

  const labels = [t('home.steps0'), ...(['s1', 's2', 's3', 's4'] as const).map((k) => t(`home.steps.${k}.h`))];

  return (
    <>
      <div className="scrolly" ref={storyRef}>
        <div className="scrolly-stage" aria-hidden="true">
          {webgl ? <HomeScene stepIndex={active} /> : <img className="scrolly-fallback" src={`${base}media/photo-printed-truss.webp`} alt="" />}
        </div>

        <nav className={`step-dots ${inStory ? '' : 'hidden'}`} aria-label={t('home.more')}>
          {labels.map((l, i) => (
            <button key={i} aria-label={l} aria-current={active === i} onClick={() => refs.current[i]?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' })} />
          ))}
        </nav>

        <section className="step step-hero" data-step={0} ref={(el) => void (refs.current[0] = el)}>
          <div className="container">
            <div className="hero-copy">
              <p className="eyebrow">{t('home.hero.eyebrow')}</p>
              <h1>
                {t('home.hero.pre')} <em>{t('home.hero.w')}</em> {t('home.hero.mid')} <em>{t('home.hero.l')}</em> {t('home.hero.post')}
              </h1>
              <p className="lead">{t('home.hero.lead')}</p>
              <div className="hero-actions">
                <Link to="/studio" className="btn btn-primary">{t('cta.studio')}</Link>
                <Link to="/play" className="btn">▶ {t('cta.play')}</Link>
              </div>
              <div className="kpis">
                <div className="kpi"><b>{n(GEO.massPrintedG)}<small>{t('unit.g')}</small></b><span>{t('home.kpi.mass')} · {t('home.tag.measured')}</span></div>
                <div className="kpi"><b>{n(cap.short)}<small>{t('unit.kg')}</small></b><span>{t('home.kpi.safe')} · {t('home.tag.fea')}</span></div>
                <div className="kpi"><b>×{n(Math.round((cap.short * 1000) / GEO.massPrintedG))}</b><span>{t('home.kpi.ratio')}</span></div>
                <div className="kpi"><b>{GEO.angleDeg}<small>°</small></b><span>{t('home.kpi.angle')} · {t('home.tag.video')}</span></div>
              </div>
              <p className="scroll-hint mute">↓ {t('home.hero.scroll')}</p>
            </div>
          </div>
        </section>

        {(['s1', 's2', 's3', 's4'] as const).map((k, i) => (
          <section key={k} className="step" data-step={i + 1} ref={(el) => void (refs.current[i + 1] = el)}>
            <div className="container">
              <div className="step-card">
                <p className="eyebrow">{t(`home.steps.${k}.k`)}</p>
                <h2>{t(`home.steps.${k}.h`)}</h2>
                <p>{t(`home.steps.${k}.p`)}</p>
                <Link to={STEPS[i + 1].to} className="more-link">{t('home.more')} →</Link>
              </div>
            </div>
          </section>
        ))}
      </div>

      <div className="after">
        <section className="section container">
          <Reveal className="section-head">
            <h2>{t('home.facts.title')}</h2>
            <p>{t('home.facts.lead')}</p>
          </Reveal>
          <Reveal>
            <div className="panel panel-pad facts">
              <dl className="kv">
                <dt>{t('home.facts.mass')}</dt><dd>{n(GEO.massPrintedG, 1)} {t('unit.g')} · {t('home.tag.measured')}</dd>
                <dt>{t('home.facts.massModel')}</dt><dd>{n(GEO.massModelG, 1)} {t('unit.g')} · {t('home.tag.model')}</dd>
                <dt>{t('home.facts.volume')}</dt><dd>{n(GEO.volumeMm3 / 1000, 1)} {t('unit.cm3')}</dd>
                <dt>{t('home.facts.size')}</dt><dd>270 × {n(54.4, 1)} × 44 {t('unit.mm')}</dd>
              </dl>
              <dl className="kv">
                <dt>{t('home.facts.span')}</dt><dd>{GEO.spanMm} {t('unit.mm')}</dd>
                <dt>{t('home.facts.panels')}</dt><dd>{GEO.panels} / {GEO.angleDeg}°</dd>
                <dt>{t('home.facts.chord')}</dt><dd>{n(4.4, 1)}×{n(4.4, 1)} / {n(4.4, 1)}×{n(3.6, 1)} {t('unit.mm')}</dd>
                <dt>{t('home.facts.diag')}</dt><dd>{n(4.4, 1)}×{n(3.46, 2)} {t('unit.mm')}</dd>
                <dt>{t('home.facts.material')}</dt><dd>PETG, ρ = {n(GEO.rhoGcm3, 2)} {t('unit.g')}/{t('unit.cm3')}</dd>
              </dl>
            </div>
            <p className="tag-note">{t('home.facts.factsNote')}</p>
          </Reveal>
        </section>

        <section className="section container">
          <Reveal className="section-head">
            <h2>{t('home.explore.title')}</h2>
          </Reveal>
          <div className="grid grid-4">
            {(['studio', 'lab', 'materials', 'results', 'blueprint', 'bench', 'play', 'teach'] as const).map((k, i) => (
              <Reveal key={k} delay={(i % 4) * 0.06}>
                <Link to={`/${k}`} className={`card hover ${k === 'play' ? 'card-hot' : ''}`}>
                  <span className="ico" aria-hidden>{ICONS[k]}</span>
                  <h3>{t(`home.explore.${k}.h`)}</h3>
                  <p>{t(`home.explore.${k}.p`)}</p>
                  <span className="more">{t('home.more')} →</span>
                </Link>
              </Reveal>
            ))}
          </div>
        </section>

        <section className="section container">
          <Reveal className="section-head">
            <h2>{t('home.honest.title')}</h2>
            <p>{t('home.honest.lead')}</p>
          </Reveal>
          <div className="grid grid-3">
            <Reveal><div className="card"><span className="chip chip-accent">{t('ui.fea')}</span><h3>{t('home.honest.fea')}</h3><p>{t('home.honest.feaP')}</p></div></Reveal>
            <Reveal delay={0.07}><div className="card"><span className="chip chip-blue">{t('ui.estimate')}</span><h3>{t('home.honest.est')}</h3><p>{t('home.honest.estP')}</p></div></Reveal>
            <Reveal delay={0.14}><div className="card"><span className="chip chip-ok">{t('ui.measured')}</span><h3>{t('home.honest.meas')}</h3><p>{t('home.honest.measP')}</p></div></Reveal>
          </div>
        </section>

        <section className="section container">
          <Reveal className="section-head">
            <h2>{t('home.media.title')}</h2>
          </Reveal>
          <div className="split media-split">
            <Reveal>
              <figure className="shot">
                <img src={`${base}media/photo-printed-truss.webp`} alt={t('home.media.photo')} loading="lazy" />
              </figure>
              <figcaption>{t('home.media.photo')}</figcaption>
            </Reveal>
            <Reveal delay={0.08}>
              <figure className="shot">
                <video controls preload="none" playsInline poster={`${base}media/class-presentation-kk-poster.webp`} src={`${base}media/class-presentation-kk.mp4`} />
              </figure>
              <figcaption>{t('home.media.video')}</figcaption>
              <p className="small mute">{t('home.media.transcript')}</p>
            </Reveal>
          </div>
        </section>

        <section className="section container">
          <Reveal>
            <div className="team-strip">
              <div>
                <p className="eyebrow">★ {t('team.eyebrow')}</p>
                <h2>{t('team.strip.title')}</h2>
                <p>{t('team.strip.p')}</p>
                <Link to="/team" className="btn">{t('team.strip.cta')} →</Link>
              </div>
              <ul className="team-chips">
                {PEOPLE.map((p) => (
                  <li key={p.id} className="team-chip" style={{ ['--c' as string]: p.color }}>
                    <b>{p.name}</b>
                    <span>{t(`team.people.${p.id}.role`)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>
        </section>

        <section className="section container">
          <Reveal>
            <div className="cta-panel">
              <h2>{t('home.cta.title')}</h2>
              <p>{t('home.cta.p')}</p>
              <Link to="/play" className="btn btn-primary">▶ {t('home.cta.go')}</Link>
            </div>
          </Reveal>
        </section>
      </div>
    </>
  );
}
