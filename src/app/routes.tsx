import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { Route } from './router';

type Page = LazyExoticComponent<ComponentType<{ route: Route }>>;

export interface RouteDef {
  key: string;
  page: Page;
  /** full-screen experience: no footer, solid header */
  immersive?: boolean;
  /** hide the main navigation entry (e.g. game sub-routes) */
  nav?: boolean;
}

export const ROUTES: Record<string, RouteDef> = {
  '': { key: 'home', page: lazy(() => import('../pages/Home')) },
  studio: { key: 'studio', page: lazy(() => import('../pages/Studio')), immersive: true },
  lab: { key: 'lab', page: lazy(() => import('../pages/Lab')) },
  materials: { key: 'materials', page: lazy(() => import('../pages/Materials')) },
  results: { key: 'results', page: lazy(() => import('../pages/Results')) },
  blueprint: { key: 'blueprint', page: lazy(() => import('../pages/Blueprint')) },
  bench: { key: 'bench', page: lazy(() => import('../pages/Bench')), immersive: true },
  play: { key: 'play', page: lazy(() => import('../pages/Play')), immersive: true },
  teach: { key: 'teach', page: lazy(() => import('../pages/Teach')) },
  team: { key: 'team', page: lazy(() => import('../pages/Team')) },
  qr: { key: 'qr', page: lazy(() => import('../pages/Qr')), immersive: true },
};

export const NAV_ORDER = ['studio', 'lab', 'materials', 'results', 'blueprint', 'bench', 'teach'] as const;
