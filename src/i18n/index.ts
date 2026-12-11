import { create } from 'zustand';
import { useCallback } from 'react';

export type Lang = 'ru' | 'en' | 'kk';

export const LANGS: { id: Lang; short: string; name: string; locale: string }[] = [
  { id: 'kk', short: 'ҚАЗ', name: 'Қазақша', locale: 'kk-KZ' },
  { id: 'ru', short: 'RU', name: 'Русский', locale: 'ru-RU' },
  { id: 'en', short: 'EN', name: 'English', locale: 'en-US' },
];

export type Tree = { [k: string]: string | string[] | Tree };
export type Shape<T> = { [K in keyof T]: T[K] extends string ? string : T[K] extends string[] ? string[] : Shape<T[K]> };

/** Declares one namespace in three languages. `en` and `kk` must have exactly the keys of `ru` (checked by TypeScript). */
export function ns<T extends Tree>(ru: T, en: Shape<T>, kk: Shape<T>) {
  return { ru, en, kk } as { ru: Tree; en: Tree; kk: Tree };
}

type NsModule = { default: { ru: Tree; en: Tree; kk: Tree } };
const modules = import.meta.glob('./ns/*.ts', { eager: true }) as Record<string, NsModule>;

export const DICT: Record<Lang, Record<string, Tree>> = { ru: {}, en: {}, kk: {} };
for (const [file, mod] of Object.entries(modules)) {
  const name = file.replace('./ns/', '').replace('.ts', '');
  for (const l of ['ru', 'en', 'kk'] as Lang[]) {
    DICT[l][name] = mod.default[l];
    // the shared "common" namespace is addressable without prefix: t('nav.home'), t('unit.kg')
    if (name === 'common') Object.assign(DICT[l], mod.default[l]);
  }
}

function lookup(lang: Lang, path: string): string | string[] | undefined {
  const [first, ...rest] = path.split('.');
  let cur: unknown = DICT[lang][first];
  for (const k of rest) cur = (cur as Tree | undefined)?.[k];
  return typeof cur === 'string' || Array.isArray(cur) ? (cur as string | string[]) : undefined;
}

export function translate(lang: Lang, path: string, vars?: Record<string, string | number>): string {
  const v = lookup(lang, path) ?? lookup('en', path) ?? lookup('ru', path);
  if (typeof v !== 'string') return `⟦${path}⟧`;
  return vars ? v.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`)) : v;
}

export function translateList(lang: Lang, path: string): string[] {
  const v = lookup(lang, path) ?? lookup('en', path);
  return Array.isArray(v) ? v : [];
}

/** Kazakh is the main language of the site: it is used unless the visitor has picked another one. */
export const DEFAULT_LANG: Lang = 'kk';

function detect(): Lang {
  try {
    const saved = localStorage.getItem('truss50.lang') as Lang | null;
    if (saved && ['ru', 'en', 'kk'].includes(saved)) return saved;
  } catch {
    /* SSR / privacy mode */
  }
  return DEFAULT_LANG;
}

interface LangState {
  lang: Lang;
  setLang: (l: Lang) => void;
}

export const useLang = create<LangState>((set) => ({
  lang: detect(),
  setLang: (lang) => {
    try {
      localStorage.setItem('truss50.lang', lang);
    } catch {
      /* ignore */
    }
    document.documentElement.lang = lang;
    set({ lang });
  },
}));

export function useT() {
  const lang = useLang((s) => s.lang);
  const t = useCallback((path: string, vars?: Record<string, string | number>) => translate(lang, path, vars), [lang]);
  const list = useCallback((path: string) => translateList(lang, path), [lang]);
  const locale = LANGS.find((l) => l.id === lang)!.locale;
  const n = useCallback(
    (v: number, digits = 0) => v.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits }),
    [locale],
  );
  return { t, list, lang, n, locale };
}
