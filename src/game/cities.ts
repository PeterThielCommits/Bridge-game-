import type { EnvId } from '../three/Stage';

/** Hazards of a mission. Values are game-model inputs (see sim.ts), not site surveys. */
export interface Hazards {
  /** design gust, m/s */
  windMs: number;
  /** peak ground acceleration as a fraction of g */
  pga: number;
  /** the crowd walks in step (Millennium-Bridge effect) */
  march: boolean;
  /** permanent extra load along the span, kg per metre (padlocks etc.) */
  deadKgPerM: number;
  /** deck temperature, °C */
  tempC: number;
  /** relative humidity 0…1: wood and nylon take up water and lose strength */
  humidity: number;
}

export type Scenery = 'lab' | 'steppe' | 'mountain' | 'canal' | 'seine' | 'tokyo' | 'desert' | 'bay';

export interface City {
  id: string;
  scenery: Scenery;
  lat: number;
  lon: number;
  /** width of the gap to cross, m */
  gapM: number;
  /** pedestrian density on the deck, people per m² (0 = nobody) */
  density: number;
  /** cargo hung at midspan, kg (the class test of the lab level) */
  payloadKg: number;
  /** mass of the player on the bridge, kg */
  walkerKg: number;
  hazards: Hazards;
  /** budget, USD */
  budget: number;
  env: EnvId;
}

const H = (h: Partial<Hazards> = {}): Hazards => ({ windMs: 0, pga: 0, march: false, deadKgPerM: 0, tempC: 20, humidity: 0.3, ...h });

export const CITIES: City[] = [
  { id: 'lab', scenery: 'lab', lat: 49.0, lon: 66.9, gapM: 0.25, density: 0, payloadKg: 18, walkerKg: 0, hazards: H(), budget: 5, env: 'studio' },
  { id: 'astana', scenery: 'steppe', lat: 51.17, lon: 71.43, gapM: 60, density: 1.5, payloadKg: 0, walkerKg: 70, hazards: H({ windMs: 16, tempC: 18, humidity: 0.25 }), budget: 16_000_000, env: 'sunset' },
  { id: 'venice', scenery: 'canal', lat: 45.44, lon: 12.33, gapM: 110, density: 4, payloadKg: 0, walkerKg: 70, hazards: H({ march: true, tempC: 29, humidity: 0.9 }), budget: 100_000_000, env: 'sunset' },
  { id: 'almaty', scenery: 'mountain', lat: 43.24, lon: 76.89, gapM: 120, density: 2, payloadKg: 0, walkerKg: 70, hazards: H({ pga: 0.25, tempC: 24, humidity: 0.3 }), budget: 250_000_000, env: 'day' },
  { id: 'paris', scenery: 'seine', lat: 48.86, lon: 2.34, gapM: 200, density: 3, payloadKg: 0, walkerKg: 70, hazards: H({ deadKgPerM: 120, windMs: 10, tempC: 22, humidity: 0.8 }), budget: 1_300_000_000, env: 'night' },
  { id: 'tokyo', scenery: 'tokyo', lat: 35.68, lon: 139.69, gapM: 130, density: 4, payloadKg: 0, walkerKg: 70, hazards: H({ pga: 0.35, windMs: 20, tempC: 30, humidity: 0.8 }), budget: 80_000_000, env: 'neon' },
  { id: 'dubai', scenery: 'desert', lat: 25.2, lon: 55.27, gapM: 200, density: 2, payloadKg: 0, walkerKg: 70, hazards: H({ tempC: 65, windMs: 12, humidity: 0.1 }), budget: 250_000_000, env: 'sunset' },
  { id: 'sf', scenery: 'bay', lat: 37.77, lon: -122.42, gapM: 400, density: 3, payloadKg: 0, walkerKg: 70, hazards: H({ windMs: 30, pga: 0.3, tempC: 14, humidity: 0.8 }), budget: 30_000_000_000, env: 'night' },
];

export const cityById = (id: string): City => CITIES.find((c) => c.id === id) ?? CITIES[0];
export const cityIndex = (id: string) => Math.max(0, CITIES.findIndex((c) => c.id === id));

/** material id → index of the first city where it is available */
export const MATERIAL_UNLOCK: Record<string, number> = {
  petg: 0, pla: 0, abs: 1, pa12: 2, pc: 3, petgcf: 4, wood: 4, alu: 5, steel: 5, cfrp: 6,
};
