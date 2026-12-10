import { useEffect, useState } from 'react';

export interface Analysis {
  volume_mm3: number;
  mass_model_g: number;
  mass_printed_g: number;
  triangles: number;
  /** cross-section area (mm²) of each 1 mm slice from z = 0 upwards */
  area_by_z_mm: number[];
}

const base = (import.meta as unknown as { env: { BASE_URL: string } }).env.BASE_URL;
let cache: Promise<Analysis> | null = null;

export function loadAnalysis(): Promise<Analysis> {
  cache ??= fetch(`${base}models/analysis.json`).then((r) => {
    if (!r.ok) throw new Error(`analysis.json ${r.status}`);
    return r.json() as Promise<Analysis>;
  });
  return cache;
}

export function useAnalysis(): Analysis | null {
  const [a, setA] = useState<Analysis | null>(null);
  useEffect(() => {
    let alive = true;
    loadAnalysis()
      .then((v) => alive && setA(v))
      .catch(() => {
        cache = null;
      });
    return () => {
      alive = false;
    };
  }, []);
  return a;
}

/** Mass (g, scaled to the weighed 50 g print) deposited up to height zMm. */
export function printedMassAt(a: Analysis, zMm: number, printedG = a.mass_printed_g): number {
  const slices = a.area_by_z_mm;
  const total = slices.reduce((s, v) => s + v, 0);
  let acc = 0;
  const full = Math.floor(zMm);
  for (let i = 0; i < Math.min(full, slices.length); i++) acc += slices[i];
  if (full < slices.length) acc += slices[full] * (zMm - full);
  return (acc / total) * printedG;
}
