import { useEffect, useState } from 'react';
import { loadBridge, type BridgeData } from './bridgeData';

const base = (import.meta as unknown as { env: { BASE_URL: string } }).env.BASE_URL;
export const MODEL_URL = `${base}models/bridge.glb`;
export const LOD_URL = `${base}models/bridge-lod.glb`;

export interface BridgeState {
  /** best available data: full mesh when loaded, LOD meanwhile */
  data: BridgeData | null;
  lod: BridgeData | null;
  full: BridgeData | null;
  error: string | null;
}

/** Loads the 30k-triangle LOD first (≈140 kB) and then the 140k-triangle full mesh. */
export function useBridge(opts: { fullMesh?: boolean } = {}): BridgeState {
  const wantFull = opts.fullMesh ?? true;
  const [s, setS] = useState<BridgeState>({ data: null, lod: null, full: null, error: null });
  useEffect(() => {
    let alive = true;
    loadBridge(LOD_URL)
      .then((lod) => alive && setS((p) => ({ ...p, lod, data: p.full ?? lod })))
      .catch((e) => alive && setS((p) => ({ ...p, error: String(e) })));
    if (wantFull)
      loadBridge(MODEL_URL)
        .then((full) => alive && setS((p) => ({ ...p, full, data: full })))
        .catch((e) => alive && setS((p) => ({ ...p, error: String(e) })));
    return () => {
      alive = false;
    };
  }, [wantFull]);
  return s;
}
