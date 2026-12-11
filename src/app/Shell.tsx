import { Suspense, useEffect, useState } from 'react';
import { Link, useRoute } from './router';
import { NAV_ORDER, ROUTES } from './routes';
import { LANGS, useLang, useT } from '../i18n';
import { Loader } from '../components/Loader';
import NotFound from '../pages/NotFound';
import '../styles/team.css';

function Logo() {
  return (
    <Link to="/" className="logo" aria-label="TRUSS·50">
      <svg viewBox="0 0 64 64" aria-hidden>
        <rect width="64" height="64" rx="14" fill="#0d121a" stroke="rgba(150,185,235,.25)" />
        <g fill="none" stroke="#ff7a1a" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
          <path d="M9 44h46M15 20h34M9 44l9-24 9 24 9-24 9 24 4-24" />
        </g>
      </svg>
      <span>
        TRUSS<b>·50</b>
      </span>
    </Link>
  );
}

function LangSwitch() {
  const { lang, setLang } = useLang();
  const { t } = useT();
  return (
    <div className="lang" role="group" aria-label={t('ui.language')}>
      {LANGS.map((l) => (
        <button key={l.id} aria-pressed={lang === l.id} title={l.name} onClick={() => setLang(l.id)}>
          {l.short}
        </button>
      ))}
    </div>
  );
}

function Header({ solid, current }: { solid: boolean; current: string }) {
  const { t } = useT();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 12);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  useEffect(() => setOpen(false), [current]);
  return (
    <>
      <header className={`header ${scrolled ? 'scrolled' : ''} ${solid ? 'solid' : ''}`}>
        <div className="container">
          <Logo />
          <nav className="nav" aria-label="Main">
            {NAV_ORDER.map((k) => (
              <Link key={k} to={`/${k}`} aria-current={current === k ? 'page' : undefined}>
                {t(`nav.${k}`)}
              </Link>
            ))}
          </nav>
          <div className="header-tools">
            <LangSwitch />
            <Link to="/play" className="btn btn-primary btn-sm hide-sm">
              ▶ {t('nav.play')}
            </Link>
            <button className="btn btn-ghost icon-btn burger" aria-label={t('nav.menu')} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
              {open ? '✕' : '☰'}
            </button>
          </div>
        </div>
      </header>
      {open && (
        <div className="drawer" role="dialog" aria-label={t('nav.menu')}>
          <Link to="/">{t('nav.home')}</Link>
          {NAV_ORDER.map((k) => (
            <Link key={k} to={`/${k}`}>
              {t(`nav.${k}`)}
            </Link>
          ))}
          <Link to="/team">{t('nav.team')}</Link>
          <Link to="/qr">{t('nav.qr')}</Link>
          <Link to="/play" style={{ color: 'var(--accent)' }}>
            ▶ {t('nav.play')}
          </Link>
        </div>
      )}
    </>
  );
}

function Footer() {
  const { t } = useT();
  const dl = (f: string) => `./downloads/Bridge_truss_55g_PETG.${f}`;
  return (
    <footer className="footer">
      <div className="container">
        <div className="footer-grid">
          <div>
            <Logo />
            <p style={{ marginTop: 14, maxWidth: 380 }}>{t('footer.line')}</p>
            <p className="footer-made">
              <Link to="/team">{t('footer.made')}</Link>
            </p>
          </div>
          <div>
            <h4>{t('footer.sections')}</h4>
            <ul>
              {NAV_ORDER.map((k) => (
                <li key={k}>
                  <Link to={`/${k}`}>{t(`nav.${k}`)}</Link>
                </li>
              ))}
              <li>
                <Link to="/play">{t('nav.play')}</Link>
              </li>
              <li>
                <Link to="/team">{t('nav.team')}</Link>
              </li>
              <li>
                <Link to="/qr">{t('nav.qr')}</Link>
              </li>
            </ul>
          </div>
          <div>
            <h4>{t('footer.files')}</h4>
            <ul>
              {['stl', 'step', '3mf'].map((f) => (
                <li key={f}>
                  <a href={dl(f)} download>
                    .{f.toUpperCase()}
                  </a>
                </li>
              ))}
              <li>
                <a href="./models/bridge.glb" download>
                  .GLB
                </a>
              </li>
            </ul>
          </div>
        </div>
        <small>
          {t('footer.license')} {t('footer.disclaimer')}
        </small>
      </div>
    </footer>
  );
}

export function Shell() {
  const route = useRoute();
  const { t, lang } = useT();
  const first = route.parts[0] ?? '';
  const def = ROUTES[first];
  const Page = def?.page;
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [first]);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = `${def ? t(`nav.${def.key}`) : '404'} · TRUSS·50 — ${t('brand.tag')}`;
  }, [lang, def, t]);
  const immersive = !!def?.immersive;
  return (
    <>
      <a href="#main" className="skip" onClick={(e) => (e.preventDefault(), document.getElementById('main')?.focus())}>
        {t('ui.skip')}
      </a>
      <Header solid={immersive} current={def?.key ?? ''} />
      <main id="main" tabIndex={-1} className={`main ${immersive ? '' : first === '' ? '' : 'padded'}`}>
        <Suspense fallback={<Loader />}>{Page ? <Page route={route} /> : <NotFound />}</Suspense>
      </main>
      {!immersive && <Footer />}
    </>
  );
}
