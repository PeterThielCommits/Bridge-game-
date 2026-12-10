import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Reveal } from '../app/motion';
import { PrintArea, printNow } from '../app/print';
import { Link } from '../app/router';
import { Section } from '../components/controls';
import bp from '../data/blueprint.json';
import { QUIZ_OK, variantMass, worksheetAnswers } from '../engineering/lesson';
import { useT } from '../i18n';
import '../styles/teach.css';

/* ───────────────────────── data ───────────────────────── */

const QUIZ_KEY = 'truss50.quiz.v1';
const LETTERS = ['A', 'B', 'C', 'D'];

const NAV = ['plans', 'protocol', 'sheets', 'quiz', 'glossary', 'cert'] as const;

function jump(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
}

/* ───────────────────────── projector mode ───────────────────────── */

function useProjector() {
  const [on, setOn] = useState(false);
  const toggle = useCallback(() => {
    setOn((v) => {
      const next = !v;
      document.documentElement.classList.toggle('projector', next);
      if (next) document.documentElement.requestFullscreen?.().catch(() => undefined);
      else if (document.fullscreenElement) document.exitFullscreen?.().catch(() => undefined);
      return next;
    });
  }, []);
  useEffect(() => {
    const onFs = () => {
      if (!document.fullscreenElement) {
        document.documentElement.classList.remove('projector');
        setOn(false);
      }
    };
    document.addEventListener('fullscreenchange', onFs);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      document.documentElement.classList.remove('projector');
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => undefined);
    };
  }, []);
  return [on, toggle] as const;
}

/* ───────────────────────── lesson plans ───────────────────────── */

function Plans() {
  const { t, list } = useT();
  return (
    <div className="tc-plans">
      {(['p1', 'p2', 'p3'] as const).map((p, i) => (
        <Reveal key={p} delay={i * 0.05}>
          <div className="tc-plan panel panel-pad">
            <Section title={t(`teach.plans.${p}.h`)} badge={`${t('teach.plans.meta.grade')} ${t(`teach.plans.${p}.grade`)}`} open={i === 0}>
              <p className="mute small">{t('teach.plans.meta.subject')}: {t(`teach.plans.${p}.subject`)} · 45 {t('unit.min')}</p>
              <h4>{t('teach.plans.meta.goals')}</h4>
              <ul>{list(`teach.plans.${p}.goals`).map((g) => <li key={g}>{g}</li>)}</ul>
              <h4>{t('teach.plans.meta.steps')}</h4>
              <ol className="tc-steps">{list(`teach.plans.${p}.steps`).map((s) => <li key={s}>{s}</li>)}</ol>
              <p><b>{t('teach.plans.meta.pages')}:</b> {t(`teach.plans.${p}.pages`)}</p>
              <p><b>{t('teach.plans.meta.hw')}:</b> {t(`teach.plans.${p}.hw`)}</p>
            </Section>
          </div>
        </Reveal>
      ))}
    </div>
  );
}

function Protocol() {
  const { t, list } = useT();
  return (
    <div className="split tc-protocol">
      <div>
        <p className="lead">{t('teach.protocol.lead')}</p>
        <ol className="tc-steps">{list('teach.protocol.steps').map((s) => <li key={s}>{s}</li>)}</ol>
        <p className="mute">{t('teach.protocol.record')}</p>
        <div className="btn-row"><Link to="/results" className="btn btn-sm btn-primary">{t('teach.protocol.open')} →</Link></div>
      </div>
      <div className="callout warn tc-safety">
        <h3>⚠ {t('teach.protocol.safetyH')}</h3>
        <ul>{list('teach.protocol.safety').map((s) => <li key={s}>{s}</li>)}</ul>
      </div>
    </div>
  );
}

/* ───────────────────────── worksheets ───────────────────────── */

function Paper({ variant, answers }: { variant: number; answers: boolean }) {
  const { t, list, n } = useT();
  const m = variantMass(variant);
  const a = worksheetAnswers(m);
  const values = [a.F, a.R, a.N, a.M, a.S, a.sigma, a.delta];
  const digits = [1, 1, 1, 2, 0, 1, 2];
  const tasks = list('teach.sheets.tasks');
  const keys = list('teach.sheets.keyLines');
  return (
    <article className="ws-paper">
      <header>
        <h3>{answers ? `${t('teach.sheets.keyH')}. ` : ''}{t('teach.sheets.title', { m })}</h3>
        <p className="ws-var">{t('teach.sheets.variant')} {variant}</p>
        {!answers && (
          <div className="ws-meta">
            <span>{t('teach.sheets.name')}: <i /></span>
            <span>{t('teach.sheets.cls')}: <i className="short" /></span>
            <span>{t('teach.sheets.date')}: <i className="short" /></span>
          </div>
        )}
      </header>
      <ol>
        {tasks.map((task, i) => (
          <li key={i}>
            <p>{task.replace('{m}', String(m))}</p>
            {answers ? (
              <p className="ws-key">{keys[i].replace('{m}', String(m)).replace('{v}', i < values.length ? n(values[i], digits[i]) : '')}</p>
            ) : (
              <p className="ws-line">{t('teach.sheets.answer')}: <i /></p>
            )}
          </li>
        ))}
      </ol>
      <footer>TRUSS·50 · CC BY 4.0</footer>
    </article>
  );
}

function Sheets() {
  const { t } = useT();
  const [variant, setVariant] = useState(1);
  const [key, setKey] = useState(false);
  const [printWhat, setPrintWhat] = useState<'sheet' | 'key'>('sheet');
  const doPrint = (what: 'sheet' | 'key') => {
    flushSync(() => setPrintWhat(what));
    printNow();
  };
  return (
    <>
      <p className="lead">{t('teach.sheets.lead')}</p>
      <div className="tc-toolbar">
        <label className="tc-variant">
          <span className="field-label">{t('teach.sheets.variant')}</span>
          <input type="number" min={1} max={99} value={variant} onChange={(e) => setVariant(Math.min(99, Math.max(1, Math.round(+e.target.value || 1))))} />
        </label>
        <button className="btn btn-sm" onClick={() => setVariant((v) => (v % 99) + 1)}>{t('teach.sheets.next')}</button>
        <button className="btn btn-sm" aria-pressed={key} onClick={() => setKey((v) => !v)}>{t('teach.sheets.key')}</button>
        <button className="btn btn-sm btn-primary" onClick={() => doPrint('sheet')}>⎙ {t('teach.sheets.print')}</button>
        <button className="btn btn-sm" onClick={() => doPrint('key')}>⎙ {t('teach.sheets.printKey')}</button>
      </div>
      <div className="ws-preview"><Paper variant={variant} answers={key} /></div>
      <PrintArea page="a4"><Paper variant={variant} answers={printWhat === 'key'} /></PrintArea>
    </>
  );
}

/* ───────────────────────── quiz ───────────────────────── */

function readAnswers(): number[] {
  try {
    const v = JSON.parse(localStorage.getItem(QUIZ_KEY) ?? '[]');
    return Array.isArray(v) ? v.map((x) => (typeof x === 'number' ? x : -1)).slice(0, QUIZ_OK.length) : [];
  } catch {
    return [];
  }
}

function Quiz({ onScore }: { onScore: (n: number | null) => void }) {
  const { t, list, n } = useT();
  const total = QUIZ_OK.length;
  const [ans, setAns] = useState<number[]>(() => Array.from({ length: total }, (_, i) => readAnswers()[i] ?? -1));
  const [checked, setChecked] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const answered = ans.filter((x) => x >= 0).length;
  const score = ans.reduce((s, a, i) => s + (a === QUIZ_OK[i] ? 1 : 0), 0);

  useEffect(() => {
    try {
      localStorage.setItem(QUIZ_KEY, JSON.stringify(ans));
    } catch {
      /* private mode */
    }
  }, [ans]);
  useEffect(() => onScore(checked ? score : null), [checked, score, onScore]);

  const pick = (q: number, o: number) => {
    if (checked) return;
    setAns((a) => a.map((x, i) => (i === q ? o : x)));
  };

  return (
    <>
      <p className="lead">{t('teach.quiz.lead')}</p>
      <div className="quiz-list">
        {QUIZ_OK.map((ok, q) => {
          const opts = list(`teach.quiz.items.q${q + 1}.o`);
          const right = ans[q] === ok;
          return (
            <fieldset key={q} className={`quiz-q ${checked ? (right ? 'is-right' : 'is-wrong') : ''}`} disabled={checked}>
              <legend><span className="num">{q + 1}</span> {t(`teach.quiz.items.q${q + 1}.q`)}</legend>
              <div className="quiz-opts">
                {opts.map((o, i) => (
                  <label key={o} className={`quiz-opt ${ans[q] === i ? 'sel' : ''} ${(checked || showKey) && i === ok ? 'ok' : ''} ${checked && ans[q] === i && i !== ok ? 'bad' : ''}`}>
                    <input type="radio" name={`q${q}`} checked={ans[q] === i} onChange={() => pick(q, i)} />
                    <b>{LETTERS[i]}</b>
                    <span>{o}</span>
                  </label>
                ))}
              </div>
              {checked && (
                <p className="quiz-why" role="status"><b>{right ? `✓ ${t('teach.quiz.right')}` : `✗ ${t('teach.quiz.wrong')}`}.</b> {t(`teach.quiz.items.q${q + 1}.why`)}</p>
              )}
            </fieldset>
          );
        })}
      </div>
      <div className="tc-toolbar">
        {checked ? (
          <>
            <strong className="quiz-score">{t('teach.quiz.score', { n: score, t: total })}</strong>
            <button className="btn btn-sm" onClick={() => { setAns(Array(total).fill(-1)); setChecked(false); setShowKey(false); }}>{t('teach.quiz.start')}</button>
          </>
        ) : (
          <>
            <button className="btn btn-sm btn-primary" disabled={answered === 0} onClick={() => setChecked(true)}>{t('teach.quiz.check')}</button>
            <span className="mute small">{t('teach.quiz.answered', { n: answered, t: total })}</span>
            <button className="btn btn-sm btn-ghost" aria-pressed={showKey} onClick={() => setShowKey((v) => !v)}>{t('teach.quiz.key')}</button>
            {showKey && <span className="mono small">{t('teach.quiz.keyAnswers', { k: QUIZ_OK.map((o, i) => `${n(i + 1)}${LETTERS[o]}`).join(' ') })}</span>}
          </>
        )}
      </div>
    </>
  );
}

/* ───────────────────────── glossary ───────────────────────── */

function Glossary() {
  const { t, list } = useT();
  const terms = list('teach.glossary.terms');
  const defs = list('teach.glossary.defs');
  return (
    <>
      <p className="lead">{t('teach.glossary.lead')}</p>
      <dl className="gloss">
        {terms.map((term, i) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd>{defs[i]}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

/* ───────────────────────── certificate ───────────────────────── */

function drawCertificate(c: HTMLCanvasElement, o: { name: string; title: string; awarded: string; text: string; score: string | null; dateLabel: string; date: string }) {
  const W = 1754, H = 1240;
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  if (!g) return;
  const grad = g.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#0b0c0f');
  grad.addColorStop(1, '#171c26');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  // blueprint dots
  g.fillStyle = 'rgba(255,255,255,0.05)';
  for (let x = 40; x < W; x += 40) for (let y = 40; y < H; y += 40) g.fillRect(x, y, 2, 2);
  // frame
  g.strokeStyle = '#ff7a1a';
  g.lineWidth = 6;
  g.strokeRect(50, 50, W - 100, H - 100);
  g.lineWidth = 2;
  g.strokeRect(70, 70, W - 140, H - 140);

  const DISPLAY = '"Unbounded Variable", "Unbounded", system-ui, sans-serif';
  const BODY = '"Inter Variable", Inter, system-ui, sans-serif';
  const MONO = '"JetBrains Mono Variable", ui-monospace, monospace';
  g.textAlign = 'center';
  g.fillStyle = '#ff7a1a';
  g.font = `600 30px ${MONO}`;
  g.fillText('T R U S S · 5 0', W / 2, 170);
  g.fillStyle = '#ffffff';
  g.font = `800 118px ${DISPLAY}`;
  g.fillText(o.title.toUpperCase(), W / 2, 330);
  g.fillStyle = '#9aa7b8';
  g.font = `500 36px ${BODY}`;
  g.fillText(o.awarded, W / 2, 410);
  g.fillStyle = '#ff9440';
  let size = 110;
  const name = o.name.trim() || '· · · · · · · · ·';
  g.font = `700 ${size}px ${DISPLAY}`;
  while (g.measureText(name).width > W - 330 && size > 36) {
    size -= 4;
    g.font = `700 ${size}px ${DISPLAY}`;
  }
  g.fillText(name, W / 2, 545);
  g.strokeStyle = 'rgba(255,255,255,0.25)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(W / 2 - 480, 580);
  g.lineTo(W / 2 + 480, 580);
  g.stroke();
  g.fillStyle = '#d6deea';
  g.font = `500 36px ${BODY}`;
  g.fillText(o.text, W / 2, 650);
  if (o.score) {
    g.fillStyle = '#3ad0ff';
    g.font = `600 40px ${MONO}`;
    g.fillText(o.score, W / 2, 720);
  }
  // the truss itself, drawn from the real front outline
  const f = bp.front;
  const sc = 900 / f.w;
  g.save();
  g.translate((W - f.w * sc) / 2, 800);
  g.scale(sc, sc);
  g.lineJoin = 'round';
  g.strokeStyle = '#ff7a1a';
  g.lineWidth = 2.4 / sc;
  g.stroke(new Path2D(f.d));
  g.restore();
  g.fillStyle = '#9aa7b8';
  g.font = `500 28px ${MONO}`;
  g.textAlign = 'left';
  g.fillText(`${o.dateLabel}: ${o.date}`, 140, H - 120);
  g.textAlign = 'right';
  g.fillText('PETG · 270 × 54.4 × 44 mm · 50 g', W - 140, H - 120);
}

function Certificate({ score }: { score: number | null }) {
  const { t, locale } = useT();
  const [name, setName] = useState('');
  const canvas = useRef<HTMLCanvasElement>(null);
  const title = t('teach.cert.title');
  const awarded = t('teach.cert.awarded');
  const text = t('teach.cert.text');
  const dateLabel = t('teach.cert.date');
  const scoreText = score != null ? t('teach.cert.score', { n: score, t: QUIZ_OK.length }) : null;
  const date = useMemo(() => new Date().toLocaleDateString(locale), [locale]);

  useEffect(() => {
    let live = true;
    const run = async () => {
      try {
        const sample = `${title}${awarded}${name}${text}0123456789`; // unicode-range subsets load only for characters that are used
        await Promise.all([
          document.fonts.load('800 118px "Unbounded Variable"', sample),
          document.fonts.load('700 110px "Unbounded Variable"', sample),
          document.fonts.load('500 36px "Inter Variable"', sample),
          document.fonts.load('600 30px "JetBrains Mono Variable"', sample),
        ]);
      } catch {
        /* fall back to system fonts */
      }
      if (live && canvas.current) drawCertificate(canvas.current, { name, title, awarded, text, score: scoreText, dateLabel, date });
    };
    void run();
    return () => {
      live = false;
    };
  }, [name, title, awarded, text, scoreText, dateLabel, date]);

  return (
    <div className="split tc-cert">
      <div>
        <p className="lead">{t('teach.cert.lead')}</p>
        <label className="field">
          <span className="field-label">{t('teach.cert.name')}</span>
          <input type="text" value={name} maxLength={42} placeholder={t('teach.cert.ph')} onChange={(e) => setName(e.target.value)} autoComplete="off" />
        </label>
        <button
          className="btn btn-primary"
          onClick={() =>
            canvas.current?.toBlob((b) => {
              if (!b) return;
              const url = URL.createObjectURL(b);
              const a = document.createElement('a');
              a.href = url;
              a.download = 'truss50-certificate.png';
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 2000);
            }, 'image/png')
          }
        >
          ⭳ {t('teach.cert.make')}
        </button>
      </div>
      <canvas ref={canvas} className="tc-cert-canvas" role="img" aria-label={`${title}: ${name || '…'}`} />
    </div>
  );
}

/* ───────────────────────── page ───────────────────────── */

export default function Teach() {
  const { t } = useT();
  const [projector, toggleProjector] = useProjector();
  const [score, setScore] = useState<number | null>(null);

  return (
    <>
      <header className="container page-title">
        <p className="eyebrow">✎ {t('nav.teach')}</p>
        <h1>{t('teach.title')}</h1>
        <p>{t('teach.lead')}</p>
        <div className="tc-top">
          <button className="btn btn-primary" aria-pressed={projector} onClick={toggleProjector}>▣ {projector ? t('teach.projector.off') : t('teach.projector.on')}</button>
          <span className="mute small">{t('teach.projector.hint')}</span>
        </div>
        <nav className="tc-nav" aria-label={t('nav.teach')}>
          {NAV.map((k) => <button key={k} className="chip" onClick={() => jump(`tc-${k}`)}>{t(`teach.nav.${k}`)}</button>)}
        </nav>
      </header>

      <section className="container section tight tc-sec" id="tc-plans">
        <div className="section-head"><h2>{t('teach.plans.h')}</h2><p>{t('teach.plans.lead')}</p></div>
        <Plans />
      </section>

      <section className="container section tight tc-sec" id="tc-protocol">
        <div className="section-head"><h2>{t('teach.protocol.h')}</h2></div>
        <Protocol />
      </section>

      <section className="container section tight tc-sec" id="tc-sheets">
        <div className="section-head"><h2>{t('teach.sheets.h')}</h2></div>
        <Sheets />
      </section>

      <section className="container section tight tc-sec" id="tc-quiz">
        <div className="section-head"><h2>{t('teach.quiz.h')}</h2></div>
        <Quiz onScore={setScore} />
      </section>

      <section className="container section tight tc-sec" id="tc-glossary">
        <div className="section-head"><h2>{t('teach.glossary.h')}</h2></div>
        <Glossary />
      </section>

      <section className="container section tight tc-sec" id="tc-cert">
        <div className="section-head"><h2>{t('teach.cert.h')}</h2></div>
        <Certificate score={score} />
      </section>
    </>
  );
}
