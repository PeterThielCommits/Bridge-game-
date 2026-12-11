import { useMemo } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';

/** Renders LaTeX with KaTeX. Input is always one of our own constants (never user text). */
export function Tex({ tex, block = false, className }: { tex: string; block?: boolean; className?: string }) {
  const html = useMemo(() => katex.renderToString(tex, { displayMode: block, throwOnError: false, strict: 'ignore', trust: false }), [tex, block]);
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}
