import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { Seg, Swatches, Switch } from '../components/controls';
import { Loader } from '../components/Loader';
import { useT } from '../i18n';
import { hasWebGL } from '../three/webgl';
import type { Finish } from '../three/BridgeMesh';
import { MATERIALS } from '../engineering/materials';
import { CITIES, MATERIAL_UNLOCK, cityById, cityIndex, type City } from '../game/cities';
import { evaluate, scaleFor, spanM, type Build, type Evaluation } from '../game/sim';
import { isOpen, totalStars, useQuest } from '../game/save';
import { fmtMass, fmtMoney } from '../game/format';
import { sfx } from '../game/audio';
import type { Input, Live } from '../game/Level';
import type { Pin } from '../game/Globe';
import '../styles/game.css';

const Globe = lazy(() => import('../game/Globe').then((m) => ({ default: m.Globe })));
const FlatMap = lazy(() => import('../game/FlatMap').then((m) => ({ default: m.FlatMap })));

const VIEW_KEY = 'truss50.view';
const savedView = (): 'globe' | 'map' => {
  try {
    return localStorage.getItem(VIEW_KEY) === 'map' ? 'map' : 'globe';
  } catch {
    return 'globe';
  }
};
const Level = lazy(() => import('../game/Level').then((m) => ({ default: m.Level })));

type Screen = 'map' | 'build' | 'run' | 'test';

const SWATCHES = [
  ['black', '#0b0c0f'], ['graphite', '#3a3f4b'], ['white', '#f2f2f2'], ['orange', '#ff7a1a'], ['cyan', '#16c7ff'], ['red', '#e02e3c'],
  ['green', '#2fbf71'], ['yellow', '#ffd23f'], ['purple', '#8b5cf6'], ['pink', '#ff5fa2'], ['silver', '#c9d1dc'], ['gold', '#d4a84a'],
] as const;
const FINISHES: Finish[] = ['satin', 'matte', 'gloss', 'metal', 'glass', 'glow', 'print'];

const defaultBuild = (c: City): Build => ({ material: 'petg', scale: scaleFor(c), bracing: false });

/** Polls a ref ten times a second so the HUD reads fresh numbers without re-rendering the 3D scene. */
function useLive(ref: MutableRefObject<Live>, active: boolean) {
  const [v, setV] = useState<Live>(ref.current);
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setV({ ...ref.current }), 100);
    return () => window.clearInterval(id);
  }, [ref, active]);
  return v;
}

function Stars({ n, of = 3 }: { n: number; of?: number }) {
  return (
    <span className="g-stars" role="img" aria-label={`${n} / ${of}`}>
      {Array.from({ length: of }, (_, i) => (
        <span key={i} className={i < n ? 'on' : ''} aria-hidden>
          ★
        </span>
      ))}
    </span>
  );
}

export default function Play() {
  const { t, list, n } = useT();
  const q = useQuest();
  const [screen, setScreen] = useState<Screen>('map');
  const [sel, setSel] = useState<string | null>(null);
  const [cityId, setCityId] = useState('lab');
  const city = cityById(cityId);
  const idx = cityIndex(cityId);
  const [build, setBuild] = useState<Build>(() => defaultBuild(city));
  const [attempt, setAttempt] = useState(0);
  const [outcome, setOutcome] = useState<{ kind: 'win' | 'lose'; ev: Evaluation } | null>(null);
  const [testOut, setTestOut] = useState<{ kg: number; pred: number } | null>(null);
  const [banner, setBanner] = useState<{ key: string; id: number } | null>(null);
  const [stress, setStress] = useState(false);
  const [auto, setAuto] = useState(false);
  const [confirmWipe, setConfirmWipe] = useState(false);
  const webgl = useMemo(hasWebGL, []);
  const [view, setView] = useState<'globe' | 'map'>(() => (hasWebGL() ? savedView() : 'map'));
  const [fellBack, setFellBack] = useState(false);
  const pickView = (v: 'globe' | 'map') => {
    setView(v);
    setFellBack(false);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* ignore */
    }
  };
  // the 3D globe could not be shown on this device: switch to the flat map and remember it
  const globeFailed = () => {
    setView('map');
    setFellBack(true);
    try {
      localStorage.setItem(VIEW_KEY, 'map');
    } catch {
      /* ignore */
    }
  };
  const input = useRef<Input>({ dir: 0, auto: false, hold: false });
  const live = useRef<Live>({ x01: 0, kg: 0, ratio: 0, creaking: false, deflMm: 0, exag: 1, extraKg: 0 });
  const pending = useRef<{ kind: 'win' | 'lose'; ev: Evaluation } | null>(null);
  const pendingTest = useRef<{ kg: number; pred: number } | null>(null);
  const hud = useLive(live, screen === 'run' || screen === 'test');
  const ev = useMemo(() => evaluate(city, build), [city, build]);
  const U = { g: t('game.u.g'), kg: t('game.u.kg'), t: t('game.u.t'), kt: t('game.u.kt') };
  const mass = (kg: number) => fmtMass(kg, U);

  useEffect(() => sfx.setMuted(q.muted), [q.muted]);

  // ── pins on the globe ─────────────────────────────────────────────────
  const pins: Pin[] = useMemo(
    () =>
      CITIES.map((c, i) => {
        const stars = q.stars[c.id] ?? 0;
        const state = !isOpen(q.stars, i) ? 'locked' : stars > 0 ? 'done' : 'open';
        return { id: c.id, lat: c.lat, lon: c.lon, label: t(`game.cities.${c.id}.name`), state, stars };
      }),
    [q.stars, t],
  );

  // ── flow ──────────────────────────────────────────────────────────────
  const openCity = useCallback(
    (id: string) => {
      const c = cityById(id);
      const saved = q.builds[id];
      const ok = saved && MATERIAL_UNLOCK[saved.material] <= cityIndex(id);
      setCityId(id);
      setBuild(ok ? { ...saved, scale: scaleFor(c) } : defaultBuild(c));
      setOutcome(null);
      setTestOut(null);
      setBanner(null);
      setScreen('build');
      sfx.select();
    },
    [q.builds],
  );

  const startRun = useCallback(() => {
    input.current = { dir: 0, auto: false, hold: false };
    setAuto(false);
    pending.current = null;
    pendingTest.current = null;
    setOutcome(null);
    setTestOut(null);
    setBanner({ key: 'start', id: Date.now() });
    q.remember(cityId, build);
    setAttempt((a) => a + 1);
    setScreen('run');
    sfx.click();
  }, [q, cityId, build]);

  const startTest = useCallback(() => {
    input.current = { dir: 0, auto: false, hold: false };
    pendingTest.current = null;
    setOutcome(null);
    setTestOut(null);
    setStress(true);
    setAttempt((a) => a + 1);
    setScreen('test');
    sfx.click();
  }, []);

  const toMap = useCallback(() => {
    setSel(cityId);
    setScreen('map');
    setOutcome(null);
    setTestOut(null);
    sfx.click();
  }, [cityId]);

  const onEvent = useCallback((key: string) => setBanner({ key, id: Date.now() }), []);

  const onFinish = useCallback(() => {
    const e = evaluate(city, build);
    q.win(city.id, e.stars);
    setOutcome({ kind: 'win', ev: e });
    sfx.win();
    for (let i = 0; i < e.stars; i++) window.setTimeout(() => sfx.star(i), 500 + i * 260);
  }, [city, build, q]);

  const onBreak = useCallback(
    (kg: number) => {
      const e = evaluate(city, build);
      if (screen === 'test') {
        q.recordTest(city.id, kg);
        pending.current = null;
        pendingTest.current = { kg, pred: e.cap.fail };
      } else {
        pending.current = { kind: 'lose', ev: e };
      }
      sfx.fail();
    },
    [city, build, q, screen],
  );

  const onSettled = useCallback(() => {
    if (screen === 'run' && pending.current) setOutcome(pending.current);
    if (screen === 'test' && pendingTest.current) {
      setTestOut(pendingTest.current);
      pendingTest.current = null;
    }
  }, [screen]);

  // ── keyboard ──────────────────────────────────────────────────────────
  useEffect(() => {
    const typing = (el: EventTarget | null) => el instanceof HTMLInputElement && el.type !== 'checkbox' && el.type !== 'range';
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      if (screen === 'run' && !outcome) {
        if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') input.current.dir = 1;
        else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') input.current.dir = -1;
        else if (e.key === ' ') {
          e.preventDefault();
          input.current.auto = !input.current.auto;
          setAuto(input.current.auto);
        }
      }
      if (screen === 'test' && !testOut && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        input.current.hold = true;
      }
      if (e.key === 'Escape') {
        if (screen === 'run' || screen === 'test') {
          setOutcome(null);
          setTestOut(null);
          setScreen('build');
        } else if (screen === 'build') toMap();
      }
    };
    const up = (e: KeyboardEvent) => {
      if (['ArrowRight', 'd', 'D', 'ArrowLeft', 'a', 'A'].includes(e.key)) input.current.dir = 0;
      if (e.key === ' ' || e.key === 'Enter') input.current.hold = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [screen, outcome, testOut, toMap]);

  useEffect(() => {
    if (!banner) return;
    const id = window.setTimeout(() => setBanner(null), 3800);
    return () => window.clearTimeout(id);
  }, [banner]);

  if (!webgl && screen !== 'map') {
    return (
      <div className="game">
        <div className="studio-msg">
          <h1>{t('game.title')}</h1>
          <p>{t('game.ui.webgl')}</p>
        </div>
      </div>
    );
  }

  const chips = (c: City) => {
    const h = c.hazards;
    const out: string[] = [];
    if (c.payloadKg) out.push(t('game.hz.payload', { kg: c.payloadKg }));
    if (c.density) out.push(t('game.hz.density', { d: n(c.density, 1) }));
    if (h.windMs) out.push(t('game.hz.wind', { v: h.windMs }));
    if (h.pga) out.push(t('game.hz.quake', { a: n(h.pga, 2) }));
    if (h.march) out.push(t('game.hz.march'));
    if (h.deadKgPerM) out.push(t('game.hz.dead', { kg: h.deadKgPerM }));
    if (h.tempC >= 40) out.push(t('game.hz.heat', { t: h.tempC }));
    if (h.humidity >= 0.6) out.push(t('game.hz.humid', { h: Math.round(h.humidity * 100) }));
    return out;
  };

  const selCity = sel ? cityById(sel) : null;
  const selIdx = selCity ? cityIndex(selCity.id) : 0;
  const selOpen = selCity ? isOpen(q.stars, selIdx) : false;
  const total = CITIES.length * 3;

  // ── MAP ───────────────────────────────────────────────────────────────
  if (screen === 'map') {
    return (
      <div className="game" data-testid="game-map">
        <div className="game-stage globe-bg">
          <Suspense fallback={<Loader />}>
            {view === 'globe' && webgl ? (
              <Globe pins={pins} selected={sel} onSelect={(id) => (sfx.click(), setSel(id))} onFail={globeFailed} />
            ) : (
              <FlatMap pins={pins} selected={sel} onSelect={(id) => (sfx.click(), setSel(id))} />
            )}
          </Suspense>
          {webgl && (
            <div className="g-view">
              <div className="seg" role="group" aria-label={t('game.ui.view')}>
                <button type="button" aria-pressed={view === 'globe'} onClick={() => pickView('globe')}>
                  {t('game.ui.viewGlobe')}
                </button>
                <button type="button" aria-pressed={view === 'map'} onClick={() => pickView('map')}>
                  {t('game.ui.viewMap')}
                </button>
              </div>
              {fellBack && (
                <p className="g-notice" role="status">
                  {t('game.ui.fellBack')}
                </p>
              )}
            </div>
          )}
        </div>
        <div className="g-side panel">
          <header className="g-head">
            <h1>{t('game.title')}</h1>
            <p className="dim">{t('game.lead')}</p>
            <div className="g-row">
              <span className="chip chip-accent">{t('game.map.stars', { n: totalStars(q.stars), m: total })}</span>
              <button className="btn btn-sm btn-ghost" onClick={() => q.set({ muted: !q.muted })} aria-pressed={!q.muted} title={t('game.ui.sound')}>
                {q.muted ? '🔇' : '🔊'}
              </button>
            </div>
          </header>
          {selCity ? (
            <article className="g-card" aria-live="polite">
              <div className="eyebrow">{t('game.map.mission', { n: selIdx + 1, m: CITIES.length })}</div>
              <h2>{t(`game.cities.${selCity.id}.name`)}</h2>
              <p className="mute g-country">{t(`game.cities.${selCity.id}.country`)}</p>
              <p>{t(`game.cities.${selCity.id}.goal`)}</p>
              {selOpen ? (
                <>
                  <dl className="g-facts">
                    <div>
                      <dt>{t('game.map.gap')}</dt>
                      <dd>{selCity.gapM < 1 ? `${Math.round(selCity.gapM * 1000)} mm` : `${selCity.gapM} m`}</dd>
                    </div>
                    <div>
                      <dt>{t('game.map.budget')}</dt>
                      <dd>{fmtMoney(selCity.budget)}</dd>
                    </div>
                    <div>
                      <dt>★</dt>
                      <dd>
                        <Stars n={q.stars[selCity.id] ?? 0} />
                      </dd>
                    </div>
                  </dl>
                  <div className="g-chips">
                    {chips(selCity).map((c) => (
                      <span key={c} className="chip">
                        {c}
                      </span>
                    ))}
                  </div>
                  <p className="g-fact">{t(`game.cities.${selCity.id}.fact`)}</p>
                  {q.record[selCity.id] != null && (
                    <p className="mute">
                      {t('game.map.record')}: {mass(q.record[selCity.id])}
                    </p>
                  )}
                  <button className="btn btn-primary" onClick={() => openCity(selCity.id)}>
                    {t('game.map.go')} →
                  </button>
                </>
              ) : (
                <p className="chip chip-warn">🔒 {t('game.map.locked')}</p>
              )}
            </article>
          ) : (
            <p className="g-pick">
              {t('game.map.pick')}
              <br />
              <span className="mute">{t('game.map.hint')}</span>
            </p>
          )}
          <nav className="g-list" aria-label={t('game.map.pick')}>
            {CITIES.map((c, i) => {
              const open = isOpen(q.stars, i);
              return (
                <button key={c.id} className={`g-list-item ${sel === c.id ? 'is-sel' : ''}`} onClick={() => (sfx.click(), setSel(c.id))} aria-pressed={sel === c.id}>
                  <span className="num">{i + 1}</span>
                  <span className="nm">{t(`game.cities.${c.id}.name`)}</span>
                  <span className="st">{open ? <Stars n={q.stars[c.id] ?? 0} /> : '🔒'}</span>
                </button>
              );
            })}
          </nav>
          <p className="g-model mute">{t('game.model')}</p>
          <button
            className="btn btn-sm btn-ghost"
            onClick={() => {
              if (confirmWipe) {
                q.wipe();
                setConfirmWipe(false);
                setSel(null);
              } else setConfirmWipe(true);
            }}
          >
            {confirmWipe ? t('game.ui.resetAsk') : t('game.ui.reset')}
          </button>
        </div>
      </div>
    );
  }

  // ── LEVEL (build / run / test) ────────────────────────────────────────
  const phase = screen;
  const failKg = ev.cap.fail;
  const scaleMax = Math.max(failKg * 1.2, 1e-9);
  const shortPct = Math.min(100, (ev.cap.short / scaleMax) * 100);
  const failPct = Math.min(100, (failKg / scaleMax) * 100);
  const loadPct = Math.min(100, (hud.kg / scaleMax) * 100);
  const gaugeClass = hud.ratio >= 0.95 ? 'danger' : hud.creaking ? 'caution' : 'safe';
  const isLast = idx === CITIES.length - 1;
  const knocks: string[] = [];
  if (ev.heat < 0.97) knocks.push(t('game.build.knock.heat', { v: n(ev.heat, 2) }));
  if (ev.wind < 0.99) knocks.push(t('game.build.knock.wind', { v: n(ev.wind, 2) }));
  if (ev.moisture < 0.99) knocks.push(t('game.build.knock.moist', { v: n(ev.moisture, 2) }));
  if (ev.demand.quake > 1.01) knocks.push(t('game.build.knock.quake', { v: n(ev.demand.quake, 2) }));
  const costPct = Math.min(100, (ev.cost / city.budget) * 100);
  const selfPct = Math.min(100, (ev.demand.selfKg / Math.max(ev.demand.totalKg / ev.demand.quake, 1e-9)) * 100);
  const holdProps = (apply: (on: boolean) => void) => ({
    onPointerDown: (e: React.PointerEvent) => {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      apply(true);
    },
    onPointerUp: () => apply(false),
    onPointerCancel: () => apply(false),
    onPointerLeave: () => apply(false),
  });
  const gauge = (title: string, state: string, hint: string) => (
    <div className="g-gauge panel" data-state={gaugeClass}>
      <div className="g-gauge-head">
        <span>{title}</span>
        <b>{mass(hud.kg)}</b>
        <span className={`chip chip-${gaugeClass === 'safe' ? 'ok' : gaugeClass === 'caution' ? 'warn' : 'danger'}`}>{state}</span>
      </div>
      <div className="g-gauge-bar" style={{ ['--s' as string]: `${shortPct}%`, ['--f' as string]: `${failPct}%` }}>
        <i style={{ left: `${loadPct}%` }} />
      </div>
      <div className="g-gauge-legend">
        <span>0</span>
        <span style={{ left: `${shortPct}%` }}>{mass(ev.cap.short)}</span>
        <span style={{ left: `${failPct}%` }}>{mass(ev.cap.fail)}</span>
      </div>
      <small className="mute">{hint}</small>
    </div>
  );

  return (
    <div className="game" data-testid="game-level">
      <Suspense fallback={<Loader />}>
        <Level
          city={city}
          build={build}
          color={q.color}
          finish={q.finish as Finish}
          phase={phase}
          attempt={attempt}
          stress={stress}
          input={input}
          live={live}
          onEvent={onEvent}
          onFinish={onFinish}
          onBreak={onBreak}
          onSettled={onSettled}
        />
      </Suspense>

      <div className="g-top">
        <button className="btn btn-sm" onClick={toMap}>
          ← {t('game.ui.map')}
        </button>
        <div className="g-title">
          <span className="eyebrow">{t('game.map.mission', { n: idx + 1, m: CITIES.length })}</span>
          <b>{t(`game.cities.${city.id}.name`)}</b>
        </div>
        <div className="g-top-right">
          {phase !== 'build' && <Switch label={t('studio.paint.stress')} checked={stress} onChange={setStress} />}
          <button className="btn btn-sm btn-ghost" onClick={() => q.set({ muted: !q.muted })} aria-pressed={!q.muted} title={t('game.ui.sound')}>
            {q.muted ? '🔇' : '🔊'}
          </button>
          <button className="btn btn-sm btn-ghost" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())} title={t('game.ui.fullscreen')}>
            ⛶
          </button>
        </div>
      </div>

      {/* ── BUILD ─────────────────────────────────────────────────── */}
      {phase === 'build' && (
        <aside className="g-build panel" aria-label={t('game.build.title')}>
          <h2>{t('game.build.title')}</h2>
          <p className="g-goal">{t(`game.cities.${city.id}.goal`)}</p>
          <div className="g-chips">
            {chips(city).map((c) => (
              <span key={c} className="chip">
                {c}
              </span>
            ))}
          </div>

          <h3>{t('game.build.material')}</h3>
          <div className="g-mats" role="group" aria-label={t('game.build.material')}>
            {MATERIALS.map((m) => {
              const open = MATERIAL_UNLOCK[m.id] <= idx;
              return (
                <button
                  key={m.id}
                  className={`g-mat ${build.material === m.id ? 'is-on' : ''}`}
                  aria-pressed={build.material === m.id}
                  disabled={!open}
                  title={open ? '' : t('game.build.locked', { n: MATERIAL_UNLOCK[m.id] + 1 })}
                  onClick={() => (sfx.click(), setBuild({ ...build, material: m.id }))}
                >
                  <i style={{ background: m.color }} aria-hidden />
                  <span>{t(`materials.names.${m.id}`)}</span>
                  <small>{open ? `$${m.priceKg}/${t('game.u.kg')}` : `🔒 ${MATERIAL_UNLOCK[m.id] + 1}`}</small>
                </button>
              );
            })}
          </div>

          <Switch label={t('game.build.bracing')} checked={build.bracing} onChange={(bracing) => (sfx.click(), setBuild({ ...build, bracing }))} />
          <p className="mute g-hint">{t('game.build.bracingHint')}</p>

          <h3>{t('game.build.colour')}</h3>
          <Swatches colors={SWATCHES.map(([id, hex]) => ({ hex, name: t(`studio.colors.${id}`) }))} value={q.color} onChange={(color) => q.set({ color })} />
          <Seg value={q.finish as Finish} options={FINISHES.map((f) => ({ id: f, label: t(`studio.finish.${f}`) }))} onChange={(finish) => q.set({ finish: finish as never })} label={t('game.build.finish')} />

          <h3>{t('game.build.forecast')}</h3>
          <div className={`g-forecast s${ev.stars}`}>
            <Stars n={ev.stars} />
            <b>{ev.inBudget ? list('game.build.outcome')[ev.stars] : t('game.build.over')}</b>
            <span className="mute">{t('game.build.safety', { n: n(Math.min(ev.safety, 999), 1) })}</span>
          </div>
          <div className="g-chips">
            {knocks.map((k) => (
              <span key={k} className="chip chip-warn">
                {k}
              </span>
            ))}
          </div>

          <dl className="g-facts">
            <div>
              <dt>{t('game.build.scale', { s: n(build.scale, build.scale < 10 ? 1 : 0) })}</dt>
              <dd>{t('game.build.span', { m: spanM(build) < 1 ? `${Math.round(spanM(build) * 1000)} mm` : `${n(spanM(build), 1)} m` })}</dd>
            </div>
            <div title={t('game.build.massHint')}>
              <dt>{t('game.build.mass')}</dt>
              <dd>{mass(ev.massKg)}</dd>
            </div>
          </dl>
          <div className="g-bar" data-over={!ev.inBudget} role="img" aria-label={`${t('game.build.cost')} ${fmtMoney(ev.cost)} / ${fmtMoney(city.budget)}`}>
            <span style={{ width: `${costPct}%` }} />
            <label>
              {t('game.build.cost')}: {fmtMoney(ev.cost)} / {fmtMoney(city.budget)}
            </label>
          </div>
          <div className="g-bar self" role="img" aria-label={t('game.res.self')}>
            <span style={{ width: `${selfPct}%` }} />
            <label>
              {t('game.res.self')}: {Math.round(selfPct)} %
            </label>
          </div>

          <button className="btn btn-primary g-go" disabled={!ev.inBudget} onClick={startRun}>
            ▶ {t('game.build.start')}
          </button>
        </aside>
      )}

      {/* ── RUN ───────────────────────────────────────────────────── */}
      {phase === 'run' && (
        <>
          {banner && !outcome && (
            <div className="g-banner" role="status" key={banner.id}>
              {t(`game.run.ev.${banner.key}`)}
            </div>
          )}
          {city.id === 'lab' && hud.x01 < 0.12 && !outcome && (
            <ul className="g-tip panel">
              {list('game.run.tut').map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          )}
          {gauge(t('game.run.load'), t(`game.run.${gaugeClass}`), t('studio.load.exagNote', { n: n(hud.exag, 0) }))}
          {!outcome && (
            <div className="g-pad">
              <Switch label={t('game.run.auto')} checked={auto} onChange={(v) => ((input.current.auto = v), setAuto(v))} />
              <button className="g-walk g-back" aria-label="←" {...holdProps((on) => (input.current.dir = on ? -1 : 0))}>
                ◀
              </button>
              <button className="g-walk" aria-label={t('game.run.hold')} {...holdProps((on) => (input.current.dir = on ? 1 : 0))}>
                ▶ <span>{t('game.run.hold')}</span>
              </button>
            </div>
          )}
          <p className="g-keys mute">{t('game.run.keys')}</p>
        </>
      )}

      {/* ── TEST ──────────────────────────────────────────────────── */}
      {phase === 'test' && (
        <>
          {gauge(t('game.test.title'), hud.creaking ? t('game.test.caution') : t('game.test.safe'), t('game.test.lead'))}
          {!testOut && (
            <div className="g-pad">
              <button className="g-walk" aria-label={t('game.test.hold')} {...holdProps((on) => (input.current.hold = on))}>
                ⬇ <span>{t('game.test.hold')}</span>
              </button>
            </div>
          )}
          {testOut && (
            <div className="g-modal" role="dialog" aria-modal="true" aria-label={t('game.test.title')}>
              <div className="panel g-result">
                <h2>{t('game.res.lose')}</h2>
                <p>
                  {t('game.test.broke', {
                    kg: mass(testOut.kg),
                    p: mass(testOut.pred),
                    d: n(Math.abs((testOut.kg / testOut.pred - 1) * 100), 1),
                  })}
                </p>
                <p className="mute">
                  {t('game.test.record')}: {mass(q.record[city.id] ?? testOut.kg)}
                </p>
                <div className="g-actions">
                  <button className="btn btn-primary" onClick={startTest}>
                    {t('game.test.again')}
                  </button>
                  <button className="btn" onClick={() => (setScreen('build'), setTestOut(null))}>
                    {t('game.res.rebuild')}
                  </button>
                  <button className="btn btn-ghost" onClick={toMap}>
                    {t('game.res.toMap')}
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* ── RESULT ────────────────────────────────────────────────── */}
      {outcome && phase === 'run' && (
        <div className="g-modal" role="dialog" aria-modal="true" aria-label={outcome.kind === 'win' ? t('game.res.win') : t('game.res.lose')}>
          <div className="panel g-result">
            <h2>{outcome.kind === 'win' ? t('game.res.win') : t('game.res.lose')}</h2>
            <div className="g-bigstars">
              <Stars n={outcome.ev.stars} />
              <span>{list('game.res.stars')[outcome.ev.stars]}</span>
            </div>
            {outcome.kind === 'lose' && outcome.ev.cause && (
              <div className="g-cause">
                <p>
                  <b>{t(`game.res.cause.${outcome.ev.cause}`)}</b>
                </p>
                <p className="dim">{t(`game.res.tip.${outcome.ev.cause}`)}</p>
              </div>
            )}
            {outcome.kind === 'win' && (
              <ul className="g-rules">
                {list('game.res.starRule').map((r, i) => (
                  <li key={r} className={outcome.ev.stars > i ? 'ok' : ''}>
                    {r}
                  </li>
                ))}
              </ul>
            )}
            <h3>{t('game.res.load')}</h3>
            <table className="g-loads">
              <tbody>
                {(
                  [
                    ['self', outcome.ev.demand.selfKg],
                    ['dead', outcome.ev.demand.deadKg],
                    ['crowd', outcome.ev.demand.crowdKg],
                    ['payload', outcome.ev.demand.payloadKg],
                    ['walker', outcome.ev.demand.walkerKg],
                  ] as const
                )
                  .filter(([, v]) => v > 0)
                  .map(([k, v]) => (
                    <tr key={k}>
                      <th>{t(`game.res.${k}`)}</th>
                      <td>{mass(v)}</td>
                    </tr>
                  ))}
                <tr className="tot">
                  <th>
                    {t('game.res.total')}
                    {outcome.ev.demand.quake > 1.01 ? ` (×${n(outcome.ev.demand.quake, 2)})` : ''}
                  </th>
                  <td>{mass(outcome.ev.demand.totalKg)}</td>
                </tr>
                <tr>
                  <th>{t('game.res.cap')}</th>
                  <td>{mass(outcome.ev.cap.short)}</td>
                </tr>
                <tr>
                  <th>{t('game.res.fail')}</th>
                  <td>{mass(outcome.ev.cap.fail)}</td>
                </tr>
              </tbody>
            </table>
            <p className="mute g-learn">{t('game.res.learn', { s: n(build.scale, 0), s2: n(build.scale ** 2, 0), s3: n(build.scale ** 3, 0) })}</p>
            {outcome.kind === 'win' && isLast && <p className="chip chip-ok">{t('game.res.finished')}</p>}
            <div className="g-actions">
              {outcome.kind === 'win' && !isLast && (
                <button className="btn btn-primary" onClick={() => openCity(CITIES[idx + 1].id)}>
                  {t('game.res.next')} →
                </button>
              )}
              {outcome.kind === 'win' && (
                <button className="btn" onClick={startTest}>
                  {t('game.res.test')}
                </button>
              )}
              {outcome.kind === 'lose' && (
                <button className="btn btn-primary" onClick={() => (setScreen('build'), setOutcome(null))}>
                  {t('game.res.rebuild')}
                </button>
              )}
              <button className="btn" onClick={startRun}>
                {t('game.res.retry')}
              </button>
              <button className="btn btn-ghost" onClick={toMap}>
                {t('game.res.toMap')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
