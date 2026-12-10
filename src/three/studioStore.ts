import { create } from 'zustand';
import type { ClipAxis, Finish, ViewMode } from './BridgeMesh';
import type { EnvId } from './Stage';
import type { PaintMode } from './paint';
import { DEFAULT_PART_COLORS } from './paint';

export const BLACK = '#0b0c0f';

export interface StudioState {
  color: string;
  finish: Finish;
  view: ViewMode;
  paintMode: PaintMode;
  partColors: string[];
  env: EnvId;
  autoRotate: boolean;
  floor: boolean;
  hueCycle: boolean;
  explode: number;
  clipOn: boolean;
  clipAxis: ClipAxis;
  clipPos: number;
  dims: boolean;
  bracing: boolean;
  loadKg: number;
  loadX: number;
  exaggeration: number;
  buckle: number;
  printOn: boolean;
  printProgress: number;
  printPlaying: boolean;
  set: (p: Partial<StudioState>) => void;
  reset: () => void;
}

const initial = {
  color: BLACK,
  finish: 'satin' as Finish,
  view: 'solid' as ViewMode,
  paintMode: 'plain' as PaintMode,
  partColors: DEFAULT_PART_COLORS,
  env: 'studio' as EnvId,
  autoRotate: true,
  floor: true,
  hueCycle: false,
  explode: 0,
  clipOn: false,
  clipAxis: 'x' as ClipAxis,
  clipPos: 0,
  dims: false,
  bracing: false,
  loadKg: 0,
  loadX: 125,
  exaggeration: 25,
  buckle: 0,
  printOn: false,
  printProgress: 1,
  printPlaying: false,
};

export const useStudio = create<StudioState>((set) => ({
  ...initial,
  set: (p) => set(p),
  reset: () => set({ ...initial }),
}));

/** Share links keep the "look" only: colour, finish, view, environment. */
export function encodeLook(s: StudioState): Record<string, string> {
  return { c: s.color.replace('#', ''), f: s.finish, v: s.view, e: s.env, p: s.paintMode === 'part' ? s.partColors.map((c) => c.replace('#', '')).join('') : '' };
}

export function decodeLook(q: URLSearchParams): Partial<StudioState> {
  const out: Partial<StudioState> = {};
  const c = q.get('c');
  if (c && /^[0-9a-fA-F]{6}$/.test(c)) out.color = `#${c}`;
  const f = q.get('f') as Finish | null;
  if (f && ['matte', 'satin', 'gloss', 'metal', 'glass', 'glow', 'print'].includes(f)) out.finish = f;
  const v = q.get('v') as ViewMode | null;
  if (v && ['solid', 'wire', 'xray', 'blueprint'].includes(v)) out.view = v;
  const e = q.get('e') as EnvId | null;
  if (e && ['studio', 'sunset', 'neon', 'day', 'night'].includes(e)) out.env = e;
  const p = q.get('p');
  if (p && /^[0-9a-fA-F]{36}$/.test(p)) {
    out.partColors = Array.from({ length: 6 }, (_, i) => `#${p.slice(i * 6, i * 6 + 6)}`);
    out.paintMode = 'part';
  }
  return out;
}
