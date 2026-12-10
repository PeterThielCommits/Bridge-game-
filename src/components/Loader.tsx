import { useT } from '../i18n';

/** Animated truss that draws itself while a lazy chunk or model loads. */
export function Loader({ label }: { label?: string }) {
  const { t } = useT();
  return (
    <div className="loader" role="status" aria-live="polite">
      <svg viewBox="0 0 120 60" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M6 50h108M16 10h88M6 50l15-40 15 40 15-40 15 40 15-40 15 40" />
      </svg>
      <span>{label ?? t('ui.loading')}</span>
    </div>
  );
}
