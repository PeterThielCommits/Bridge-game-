import { useEffect, useMemo, useRef } from 'react';
import { useT } from '../i18n';
import { prefersReducedMotion } from '../three/webgl';
import { earthCanvas } from './earth';
import type { Pin } from './Globe';

const px = (lon: number) => ((lon + 180) / 360) * 100;
const py = (lat: number) => ((90 - lat) / 180) * 100;

interface FlatMapProps {
  pins: Pin[];
  selected: string | null;
  onSelect: (id: string) => void;
}

/**
 * The same world as the 3D globe, but flat and made of plain DOM + a 2D canvas: it works on any device, even when WebGL
 * is missing, blocked by power saving or draws a blank screen. The map scrolls with a finger or the mouse wheel.
 */
export function FlatMap({ pins, selected, onSelect }: FlatMapProps) {
  const { t } = useT();
  const bitmap = useMemo(() => earthCanvas(1800), []);
  const host = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const btns = useRef(new Map<string, HTMLButtonElement>());

  useEffect(() => {
    const h = host.current;
    if (!h) return;
    bitmap.className = 'flat-bitmap';
    h.appendChild(bitmap);
    return () => {
      if (bitmap.parentNode === h) h.removeChild(bitmap);
    };
  }, [bitmap]);

  // start over Eurasia, where the first cities are
  useEffect(() => {
    const s = scroller.current;
    const inner = s?.firstElementChild as HTMLElement | null;
    if (!s || !inner) return;
    s.scrollLeft = (inner.offsetWidth * px(66)) / 100 - s.clientWidth / 2;
    s.scrollTop = (inner.offsetHeight * py(46)) / 100 - s.clientHeight / 2;
  }, []);

  useEffect(() => {
    if (!selected) return;
    btns.current.get(selected)?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', inline: 'center', block: 'center' });
  }, [selected]);

  return (
    <div className="flat-map" ref={scroller} role="group" aria-label={t('game.map.pick')}>
      <div className="flat-inner">
        <div className="flat-host" ref={host} aria-hidden="true" />
        <svg className="flat-arcs" viewBox="0 0 360 180" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          {pins.slice(1).map((p, i) => (
            <line key={p.id} className={pins[i].state === 'done' ? 'lit' : ''} x1={px(pins[i].lon) * 3.6} y1={py(pins[i].lat) * 1.8} x2={px(p.lon) * 3.6} y2={py(p.lat) * 1.8} />
          ))}
        </svg>
        {pins.map((p, i) => (
          <button
            key={p.id}
            type="button"
            ref={(el) => {
              if (el) btns.current.set(p.id, el);
              else btns.current.delete(p.id);
            }}
            className={`flat-pin is-${p.state} ${p.id === selected ? 'is-sel' : ''} ${i % 2 ? 'below' : ''}`}
            style={{ left: `${px(p.lon)}%`, top: `${py(p.lat)}%` }}
            aria-pressed={p.id === selected}
            onClick={() => onSelect(p.id)}
          >
            <span className="dot" aria-hidden="true" />
            <span className="lab">
              {p.state === 'locked' ? '🔒 ' : ''}
              {p.label}
              {p.state === 'done' && <span className="g-pin-stars"> {'★'.repeat(p.stars)}</span>}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
