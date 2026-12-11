import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { useT } from '../i18n';
import { buildQrSvg, svgToPng, type QrKind } from '../qr/qrSvg';
import '../styles/qr.css';

/** Where the project is published. The page replaces it with the address it is really served from. */
const SITE_FALLBACK = 'https://peterthielcommits.github.io/Bridge-game-/';
const TG_HANDLE = 'AIMLENGINEER1530';
const TG_URL = `https://t.me/${TG_HANDLE}`;
const KEY = 'truss50.qrUrl';
const base = (import.meta as unknown as { env: { BASE_URL: string } }).env.BASE_URL;

const isHttp = (v: string) => /^https?:\/\/[^\s/$.?#][^\s]*$/i.test(v) && v.length < 600;

function defaultSiteUrl(): string {
  if (typeof window === 'undefined') return SITE_FALLBACK;
  const { hostname, protocol } = window.location;
  const local = /^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(hostname) || !/^https?:$/.test(protocol);
  if (local) return SITE_FALLBACK;
  return new URL(base, window.location.href).href.split('#')[0];
}

function initialSiteUrl(): string {
  try {
    const saved = window.localStorage.getItem(KEY);
    if (saved && isHttp(saved)) return saved;
  } catch {
    /* storage can be blocked: use the default */
  }
  return defaultSiteUrl();
}

const pretty = (u: string) => u.replace(/^https?:\/\//i, '').replace(/\/$/, '');

function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

function Icon({ d, size = 18 }: { d: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={d} />
    </svg>
  );
}
const I = {
  full: 'M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2-2v-3M16 21h3a2 2 0 0 0 2-2v-3',
  exit: 'M18 6 6 18M6 6l12 12',
  img: 'M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2',
  copy: 'M9 9h10v10H9zM5 15V5h10',
  scan: 'M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M4 12h16',
};

interface CardProps {
  kind: QrKind;
  svg: string;
  title: string;
  sub: string;
  lead: string;
  hint: string;
  chip: string;
  chipHref: string;
  eyebrow: string;
  kiosk: boolean;
  onPng: () => void;
  onSvg: () => void;
  pngLabel: string;
  svgLabel: string;
}

function QrCard(p: CardProps) {
  const h = useId();
  return (
    <section className={`qr-card qr-${p.kind}`} aria-labelledby={h}>
      <div className="qr-frame">
        <div className="qr-plate" dangerouslySetInnerHTML={{ __html: p.svg }} />
        <span className="qr-corner c1" aria-hidden="true" />
        <span className="qr-corner c2" aria-hidden="true" />
        <span className="qr-corner c3" aria-hidden="true" />
        <span className="qr-corner c4" aria-hidden="true" />
        <span className="qr-scan" aria-hidden="true" />
      </div>
      <div className="qr-copy">
        <p className="qr-eyebrow">{p.eyebrow}</p>
        <h2 id={h} className="qr-title">
          {p.title}
        </h2>
        <p className="qr-sub">{p.sub}</p>
        <p className="qr-lead">{p.lead}</p>
        <a className="qr-chip" href={p.chipHref} target="_blank" rel="noopener noreferrer">
          {p.chip}
        </a>
        <p className="qr-hint">
          <Icon d={I.scan} size={16} />
          {p.hint}
        </p>
        {!p.kiosk && (
          <div className="btn-row qr-actions">
            <button type="button" className="btn btn-sm" onClick={p.onPng}>
              <Icon d={I.img} size={15} />
              {p.pngLabel}
            </button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={p.onSvg}>
              <Icon d={I.img} size={15} />
              {p.svgLabel}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

export default function Qr() {
  const { t } = useT();
  const [kiosk, setKiosk] = useState(false);
  const [siteUrl, setSiteUrl] = useState(initialSiteUrl);
  const [draft, setDraft] = useState(siteUrl);
  const [flash, setFlash] = useState('');

  const tgSvg = useMemo(() => buildQrSvg({ text: TG_URL, kind: 'telegram', id: 'qrt', label: t('qr.tg.alt') }), [t]);
  const siteSvg = useMemo(() => buildQrSvg({ text: siteUrl, kind: 'site', id: 'qrs', label: t('qr.site.alt') }), [siteUrl, t]);

  const say = useCallback((m: string) => {
    setFlash(m);
    window.setTimeout(() => setFlash(''), 2200);
  }, []);

  const toggle = useCallback(async () => {
    if (kiosk) {
      setKiosk(false);
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
      return;
    }
    setKiosk(true);
    await document.documentElement.requestFullscreen?.().catch(() => undefined);
  }, [kiosk]);

  useEffect(() => {
    const onFs = () => {
      if (!document.fullscreenElement) setKiosk(false);
    };
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'Escape') setKiosk(false);
      if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey && !e.altKey) void toggle();
    };
    document.addEventListener('fullscreenchange', onFs);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      window.removeEventListener('keydown', onKey);
    };
  }, [toggle]);

  // leaving the page must also leave full screen
  useEffect(
    () => () => {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    },
    [],
  );

  const valid = isHttp(draft.trim());
  const applyDraft = (v: string) => {
    setDraft(v);
    const s = v.trim();
    if (isHttp(s)) {
      setSiteUrl(s);
      try {
        window.localStorage.setItem(KEY, s);
      } catch {
        /* ignore */
      }
    }
  };

  const savePng = async (svg: string, name: string) => download(await svgToPng(svg, 2048), `${name}.png`);
  const saveSvg = (svg: string, name: string) => download(new Blob([svg], { type: 'image/svg+xml' }), `${name}.svg`);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(siteUrl);
      say(t('qr.ctl.copied'));
    } catch {
      say(siteUrl);
    }
  };

  return (
    <div className={`qr-stage ${kiosk ? 'is-kiosk' : ''}`}>
      <div className="qr-bg" aria-hidden="true">
        <span className="qr-glow g1" />
        <span className="qr-glow g2" />
        <svg className="qr-truss" viewBox="0 0 1200 160" preserveAspectRatio="xMidYMax slice" focusable="false">
          <path pathLength={1} d="M0 140H1200M60 60H1140M0 140 60 60 160 140 260 60 360 140 460 60 560 140 660 60 760 140 860 60 960 140 1060 60 1140 60 1200 140" />
        </svg>
      </div>

      <h1 className="sr-only">{t('qr.eyebrow')}</h1>

      <div className="qr-wrap">
        {/* the Telegram card sits on top, as requested */}
        <QrCard
          kind="telegram"
          svg={tgSvg}
          eyebrow={`✈ ${t('qr.ctl.tgName')}`}
          title={t('qr.tg.title')}
          sub={t('qr.tg.sub')}
          lead={t('qr.tg.lead')}
          hint={t('qr.tg.hint')}
          chip={`@${TG_HANDLE}`}
          chipHref={TG_URL}
          kiosk={kiosk}
          pngLabel={t('qr.ctl.png')}
          svgLabel={t('qr.ctl.svg')}
          onPng={() => void savePng(tgSvg, 'telegram-qr')}
          onSvg={() => saveSvg(tgSvg, 'telegram-qr')}
        />
        <QrCard
          kind="site"
          svg={siteSvg}
          eyebrow={`◆ ${t('qr.ctl.siteName')}`}
          title={t('qr.site.title')}
          sub={t('qr.site.sub')}
          lead={t('qr.site.lead')}
          hint={t('qr.site.hint')}
          chip={pretty(siteUrl)}
          chipHref={siteUrl}
          kiosk={kiosk}
          pngLabel={t('qr.ctl.png')}
          svgLabel={t('qr.ctl.svg')}
          onPng={() => void savePng(siteSvg, 'truss50-site-qr')}
          onSvg={() => saveSvg(siteSvg, 'truss50-site-qr')}
        />
      </div>

      {!kiosk && (
        <div className="qr-bar">
          <div className="qr-url field">
            <label htmlFor="qr-url">{t('qr.ctl.url')}</label>
            <input id="qr-url" type="url" inputMode="url" spellCheck={false} autoComplete="off" value={draft} aria-invalid={!valid} onChange={(e) => applyDraft(e.target.value)} />
            <p className={`small ${valid ? 'mute' : 'qr-bad'}`}>{valid ? t('qr.ctl.urlHelp') : t('qr.ctl.bad')}</p>
          </div>
          <div className="btn-row">
            <button type="button" className="btn btn-sm" onClick={() => void copy()}>
              <Icon d={I.copy} size={15} />
              {t('qr.ctl.copy')}
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => void toggle()} title="F">
              <Icon d={I.full} size={15} />
              {t('qr.ctl.full')}
            </button>
          </div>
        </div>
      )}

      {kiosk && (
        <button type="button" className="qr-exit" onClick={() => void toggle()} aria-label={t('qr.ctl.exit')} title={t('qr.ctl.exit')}>
          <Icon d={I.exit} size={18} />
        </button>
      )}

      <p className={`qr-toast ${flash ? 'on' : ''}`} role="status" aria-live="polite">
        {flash}
      </p>
    </div>
  );
}
