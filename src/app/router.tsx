import { useEffect, useState, type AnchorHTMLAttributes } from 'react';

/** Tiny hash router: "#/studio", "#/play/astana". Works on any static host. */
export interface Route {
  path: string;
  parts: string[];
}

function read(): Route {
  const raw = (typeof location !== 'undefined' ? location.hash : '').replace(/^#/, '') || '/';
  const path = raw.split('?')[0] || '/';
  return { path, parts: path.split('/').filter(Boolean) };
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(read);
  useEffect(() => {
    const on = () => setRoute(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export function navigate(to: string) {
  location.hash = `#${to}`;
}

export function Link({ to, children, ...rest }: { to: string } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a href={`#${to}`} {...rest}>
      {children}
    </a>
  );
}

/** query string stored after "?" in the hash, e.g. "#/studio?c=ff7a1a&f=gloss" */
export function hashQuery(): URLSearchParams {
  const h = location.hash;
  const i = h.indexOf('?');
  return new URLSearchParams(i >= 0 ? h.slice(i + 1) : '');
}

export function setHashQuery(path: string, q: Record<string, string>) {
  const s = new URLSearchParams(q).toString();
  history.replaceState(null, '', `#${path}${s ? `?${s}` : ''}`);
}
