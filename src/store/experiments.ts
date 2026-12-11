import { create } from 'zustand';

/** One line of the experiment log: what the model predicted and (optionally) what you measured. */
export interface LogEntry {
  id: string;
  /** epoch ms */
  t: number;
  kg: number;
  xMm: number;
  /** 0.5 = on the centre line, 1 = at an edge */
  share: number;
  bracing: boolean;
  predictedMm: number;
  measuredMm?: number;
  /** weighed mass of the printed bridge, g */
  massG?: number;
  /** "ok" | "failed": what happened in the real test, if you recorded it */
  outcome?: 'ok' | 'failed';
  note?: string;
}

const KEY = 'truss50.log.v1';

function read(): LogEntry[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? (v as LogEntry[]) : [];
  } catch {
    return [];
  }
}

function write(v: LogEntry[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(v));
  } catch {
    /* private mode / quota: keep working in memory */
  }
}

interface LogState {
  entries: LogEntry[];
  add: (e: Omit<LogEntry, 'id' | 't'>) => void;
  update: (id: string, patch: Partial<LogEntry>) => void;
  remove: (id: string) => void;
  clear: () => void;
  replace: (v: LogEntry[]) => void;
}

export const useLog = create<LogState>((set, get) => {
  const commit = (entries: LogEntry[]) => {
    write(entries);
    set({ entries });
  };
  return {
    entries: read(),
    add: (e) => commit([...get().entries, { ...e, id: Math.random().toString(36).slice(2, 9), t: Date.now() }]),
    update: (id, patch) => commit(get().entries.map((x) => (x.id === id ? { ...x, ...patch } : x))),
    remove: (id) => commit(get().entries.filter((x) => x.id !== id)),
    clear: () => commit([]),
    replace: (v) => commit(v),
  };
});

export function toCsv(entries: LogEntry[]): string {
  const head = ['date', 'load_kg', 'position_mm', 'share', 'bracing', 'predicted_mm', 'measured_mm', 'mass_g', 'outcome', 'note'];
  const esc = (s: unknown) => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const rows = entries.map((e) => [new Date(e.t).toISOString(), e.kg, e.xMm, e.share, e.bracing, e.predictedMm.toFixed(3), e.measuredMm ?? '', e.massG ?? '', e.outcome ?? '', esc(e.note)].join(','));
  return [head.join(','), ...rows].join('\n');
}
