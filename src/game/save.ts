import { create } from 'zustand';
import { CITIES, MATERIAL_UNLOCK } from './cities';
import type { Build } from './sim';

const KEY = 'truss50.quest.v1';

export interface Saved {
  /** best stars per city id */
  stars: Record<string, number>;
  /** heaviest load that a finished crash test reached, real kg */
  record: Record<string, number>;
  /** last build per city */
  builds: Record<string, Build>;
  color: string;
  finish: 'satin' | 'gloss' | 'matte' | 'metal' | 'glow';
  muted: boolean;
}

interface QuestState extends Saved {
  set: (p: Partial<Saved>) => void;
  win: (city: string, stars: number) => void;
  recordTest: (city: string, kg: number) => void;
  remember: (city: string, b: Build) => void;
  wipe: () => void;
}

const initial: Saved = { stars: {}, record: {}, builds: {}, color: '#0b0c0f', finish: 'satin', muted: false };

function load(): Saved {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...initial, ...(JSON.parse(raw) as Partial<Saved>) };
  } catch {
    /* private mode or a corrupt value: start fresh */
  }
  return initial;
}

function persist(s: Saved) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ stars: s.stars, record: s.record, builds: s.builds, color: s.color, finish: s.finish, muted: s.muted }));
  } catch {
    /* ignore */
  }
}

export const useQuest = create<QuestState>((set, get) => ({
  ...load(),
  set: (p) => {
    set(p);
    persist(get());
  },
  win: (city, stars) => {
    if (stars > (get().stars[city] ?? 0)) {
      set({ stars: { ...get().stars, [city]: stars } });
      persist(get());
    }
  },
  recordTest: (city, kg) => {
    if (kg > (get().record[city] ?? 0)) {
      set({ record: { ...get().record, [city]: kg } });
      persist(get());
    }
  },
  remember: (city, b) => {
    set({ builds: { ...get().builds, [city]: b } });
    persist(get());
  },
  wipe: () => {
    set({ ...initial });
    persist(initial);
  },
}));

/** a mission is open when the previous one has at least one star */
export function isOpen(stars: Record<string, number>, index: number) {
  return index === 0 || (stars[CITIES[index - 1].id] ?? 0) >= 1;
}

export const totalStars = (stars: Record<string, number>) => CITIES.reduce((a, c) => a + (stars[c.id] ?? 0), 0);

/** materials that are available in mission `index` */
export const materialsFor = (index: number) => Object.entries(MATERIAL_UNLOCK).filter(([, at]) => at <= index).map(([id]) => id);
