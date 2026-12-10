import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * Printing a part of a page without blank pages: the printable block is rendered in a portal directly under <body>,
 * hidden on screen; while printing from our buttons the app root is hidden and only that block remains.
 */
export function PrintArea({ children, page = 'a4' }: { children: ReactNode; page?: 'a4' | 'a3' }) {
  return createPortal(<div className={`print-area print-${page}`}>{children}</div>, document.body);
}

export function printNow() {
  const b = document.body;
  b.classList.add('print-mode');
  const done = () => {
    b.classList.remove('print-mode');
    window.removeEventListener('afterprint', done);
  };
  window.addEventListener('afterprint', done);
  window.print();
}
