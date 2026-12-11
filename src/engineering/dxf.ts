import bp from '../data/blueprint.json';

/** Sub-paths of an SVG path made only of M/L/Z commands (the pipeline writes exactly that). */
export function parsePath(d: string): Array<Array<[number, number]>> {
  const out: Array<Array<[number, number]>> = [];
  for (const part of d.split('M').slice(1)) {
    const pts: Array<[number, number]> = [];
    for (const m of part.matchAll(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g)) pts.push([parseFloat(m[1]), parseFloat(m[2])]);
    if (pts.length > 2) out.push(pts);
  }
  return out;
}

interface Layer {
  name: string;
  color: number;
}

const LAYERS: Layer[] = [
  { name: 'FRONT', color: 7 },
  { name: 'TOP', color: 7 },
  { name: 'LEFT', color: 7 },
  { name: 'SECTION_A', color: 1 },
  { name: 'SECTION_B', color: 3 },
];

/**
 * R12 ASCII DXF with the outlines of the drawing at true size (1:1, millimetres):
 * front, top and left views and the two sections, each as closed polylines on its own layer.
 * Opens in any CAD / laser-cutting program; a few lines of code, no dependencies.
 */
export function buildDxf(): string {
  const rows: Array<string | number> = [];
  const put = (...v: Array<string | number>) => rows.push(...v);

  put(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$INSUNITS', 70, 4, 0, 'ENDSEC');
  put(0, 'SECTION', 2, 'TABLES');
  put(0, 'TABLE', 2, 'LTYPE', 70, 1, 0, 'LTYPE', 2, 'CONTINUOUS', 70, 0, 3, 'Solid line', 72, 65, 73, 0, 40, 0, 0, 'ENDTAB');
  put(0, 'TABLE', 2, 'LAYER', 70, LAYERS.length);
  for (const l of LAYERS) put(0, 'LAYER', 2, l.name, 70, 0, 62, l.color, 6, 'CONTINUOUS');
  put(0, 'ENDTAB', 0, 'ENDSEC');
  put(0, 'SECTION', 2, 'ENTITIES');

  const poly = (layer: string, pts: Array<[number, number]>) => {
    put(0, 'POLYLINE', 8, layer, 66, 1, 70, 1);
    for (const [x, y] of pts) put(0, 'VERTEX', 8, layer, 10, x.toFixed(3), 20, y.toFixed(3), 30, 0);
    put(0, 'SEQEND', 8, layer);
  };

  // y of SVG paths runs down: flip it, then shift every view to its own place on the sheet
  const view = (layer: string, d: string, h: number, dx: number, dy: number, mirror = false, w = 0) => {
    for (const ring of parsePath(d)) poly(layer, ring.map(([x, y]) => [dx + (mirror ? w - x : x), dy + (h - y)]));
  };
  const f = bp.front, t = bp.top, e = bp.end, a = bp.section_rib, b = bp.section_chord;
  const GAP = 24;
  view('FRONT', f.d, f.h, 0, t.h + GAP);
  view('TOP', t.d, t.h, 0, 0);
  view('LEFT', e.d, e.h, f.w + GAP, t.h + GAP, true, e.w);
  // sections keep absolute y in x, so move them to a common origin first
  view('SECTION_A', a.d.replace(/(-?\d+(?:\.\d+)?),/g, (_, x) => `${parseFloat(x) - a.x0},`), a.h, f.w + GAP, 0);
  view('SECTION_B', b.d.replace(/(-?\d+(?:\.\d+)?),/g, (_, x) => `${parseFloat(x) - b.x0},`), b.h, f.w + GAP + a.w + GAP, 0);

  put(0, 'ENDSEC', 0, 'EOF');
  return rows.join('\n') + '\n';
}
