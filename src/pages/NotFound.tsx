import { Link } from '../app/router';
import { useT } from '../i18n';

export default function NotFound() {
  const { t } = useT();
  return (
    <section className="container" style={{ padding: '120px 0', textAlign: 'center' }}>
      <p className="eyebrow">404</p>
      <h1>?</h1>
      <Link to="/" className="btn btn-primary">
        {t('nav.home')}
      </Link>
    </section>
  );
}
