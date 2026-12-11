import { Reveal } from '../app/motion';
import { Link } from '../app/router';
import { PEOPLE } from '../data/team';
import { useT } from '../i18n';

const base = (import.meta as unknown as { env: { BASE_URL: string } }).env.BASE_URL;

const initials = (name: string) =>
  name
    .split(' ')
    .map((w) => w[0])
    .join('');

function TrussArt() {
  return (
    <svg className="team-art" viewBox="0 0 600 140" aria-hidden="true" focusable="false">
      <g fill="none" strokeLinejoin="round" strokeLinecap="round">
        <path className="team-art-line" pathLength={1} d="M10 110H590M70 30H530M10 110L70 30 130 110 190 30 250 110 310 30 370 110 430 30 490 110 530 30 590 110" />
        {[10, 130, 250, 370, 490].map((x) => (
          <circle key={x} className="team-art-node" cx={x} cy={110} r={5} />
        ))}
      </g>
    </svg>
  );
}

export default function Team() {
  const { t, lang, list } = useT();
  const video = `${base}media/class-presentation-kk.mp4`;
  return (
    <>
      <header className="container page-title team-hero">
        <p className="eyebrow">★ {t('team.eyebrow')}</p>
        <h1 className="team-title">{t('team.title')}</h1>
        <p>{t('team.lead')}</p>
        <TrussArt />
      </header>

      <section className="container section tight" aria-labelledby="crew-h">
        <Reveal className="section-head">
          <h2 id="crew-h">{t('team.crew')}</h2>
          <p>{t('team.crewLead')}</p>
        </Reveal>
        <ul className="team-grid">
          {PEOPLE.map((p, i) => (
            <li key={p.id}>
              <Reveal delay={i * 0.07}>
                <article className="team-card" style={{ ['--c' as string]: p.color }}>
                  <div className="team-avatar" aria-hidden="true">
                    <span>{initials(p.name)}</span>
                  </div>
                  <div className="team-body">
                    <h3>{p.name}</h3>
                    {lang === 'en' && <p className="team-latin">{p.latin}</p>}
                    <p className="team-role">{t(`team.people.${p.id}.role`)}</p>
                    <p className="team-desc">{t(`team.people.${p.id}.desc`)}</p>
                  </div>
                </article>
              </Reveal>
            </li>
          ))}
        </ul>
      </section>

      <section className="container section tight">
        <div className="split team-split">
          <Reveal>
            <div className="card team-about">
              <h2>{t('team.about.title')}</h2>
              <p>{t('team.about.p')}</p>
              <ul className="team-facts">
                {list('team.about.facts').map((f) => (
                  <li key={f} className="chip chip-accent">
                    {f}
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>
          <Reveal delay={0.08}>
            <div className="card team-tools">
              <h2>{t('team.tools.title')}</h2>
              <p>{t('team.tools.p')}</p>
              <ul className="team-list">
                {list('team.tools.list').map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="container section tight" aria-labelledby="credits-h">
        <div className="split team-split">
          <Reveal>
            <figure className="shot">
              <video controls preload="none" playsInline poster={`${base}media/class-presentation-kk-poster.webp`} src={`${video}#t=126`}>
                {t('team.video.no')}
              </video>
            </figure>
          </Reveal>
          <Reveal delay={0.08}>
            <h2 id="credits-h">{t('team.video.title')}</h2>
            <p className="lead">{t('team.video.p')}</p>
            <div className="btn-row">
              <a className="btn btn-sm" href={`${video}#t=126`} target="_blank" rel="noreferrer">
                ▶ {t('team.video.from')}
              </a>
              <Link to="/play" className="btn btn-sm btn-primary">
                ▶ {t('cta.play')}
              </Link>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="container section tight">
        <Reveal>
          <div className="team-thanks">
            <p className="team-thanks-big">{t('team.thanks')}</p>
            <p className="mute small">{t('team.thanksNote')}</p>
          </div>
        </Reveal>
      </section>
    </>
  );
}
