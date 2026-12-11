import { feature, mesh } from 'topojson-client';
import landTopo from 'world-atlas/land-110m.json';
import countriesTopo from 'world-atlas/countries-110m.json';

type Ring = number[][];

function ringsOf(g: unknown): Ring[] {
  const geo = g as { type: string; coordinates: unknown; geometry?: unknown; features?: unknown[] };
  if (geo.type === 'FeatureCollection') return (geo.features ?? []).flatMap(ringsOf);
  if (geo.type === 'Feature') return ringsOf(geo.geometry);
  if (geo.type === 'Polygon') return geo.coordinates as Ring[];
  if (geo.type === 'MultiPolygon') return (geo.coordinates as Ring[][]).flat();
  return [];
}

/**
 * The equirectangular map of the Earth (2:1) as a plain 2D canvas: dark ocean with a graticule, land, coast, borders.
 * Used both as the globe texture and as the flat-map fallback. `width` only sets the bitmap size, the drawing is
 * done in a fixed 2048 × 1024 coordinate system.
 */
export function earthCanvas(width = 2048): HTMLCanvasElement {
  const W = 2048;
  const H = 1024;
  const k = width / W;
  const cv = document.createElement('canvas');
  cv.width = Math.round(W * k);
  cv.height = Math.round(H * k);
  const c = cv.getContext('2d')!;
  c.setTransform(k, 0, 0, k, 0, 0);
  const X = (lon: number) => ((lon + 180) / 360) * W;
  const Y = (lat: number) => ((90 - lat) / 180) * H;
  const grad = c.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#0a1d33');
  grad.addColorStop(0.5, '#06182b');
  grad.addColorStop(1, '#0a1d33');
  c.fillStyle = grad;
  c.fillRect(0, 0, W, H);
  c.strokeStyle = 'rgba(58,208,255,0.10)';
  c.lineWidth = 1;
  for (let lon = -180; lon <= 180; lon += 15) {
    c.beginPath();
    c.moveTo(X(lon), 0);
    c.lineTo(X(lon), H);
    c.stroke();
  }
  for (let lat = -75; lat <= 75; lat += 15) {
    c.beginPath();
    c.moveTo(0, Y(lat));
    c.lineTo(W, Y(lat));
    c.stroke();
  }
  type Topo = Parameters<typeof feature>[0];
  const land = feature(landTopo as unknown as Topo, (landTopo as unknown as { objects: { land: never } }).objects.land);
  c.beginPath();
  for (const ring of ringsOf(land)) {
    // unwrap longitudes across the antimeridian, then draw the ring at -360/0/+360 so it wraps cleanly
    const pts: [number, number][] = [];
    let shift = 0;
    ring.forEach(([lon, lat], i) => {
      if (i && Math.abs(lon + shift - pts[i - 1][0]) > 180) shift += lon + shift < pts[i - 1][0] ? 360 : -360;
      pts.push([lon + shift, lat]);
    });
    for (const off of [-360, 0, 360]) {
      pts.forEach(([lon, lat], i) => (i ? c.lineTo(X(lon + off), Y(lat)) : c.moveTo(X(lon + off), Y(lat))));
      c.closePath();
    }
  }
  const fill = c.createLinearGradient(0, 0, 0, H);
  fill.addColorStop(0, '#1d3a4f');
  fill.addColorStop(0.5, '#27495d');
  fill.addColorStop(1, '#1d3a4f');
  c.fillStyle = fill;
  c.fill('evenodd');
  c.strokeStyle = 'rgba(58,208,255,0.75)';
  c.lineWidth = 1.6;
  c.stroke();
  // country borders
  const cs = countriesTopo as unknown as { objects: { countries: never } };
  const borders = mesh(countriesTopo as unknown as Topo, cs.objects.countries, (a: unknown, b: unknown) => a !== b) as unknown as {
    coordinates: number[][][];
  };
  c.strokeStyle = 'rgba(255,255,255,0.16)';
  c.lineWidth = 0.9;
  c.beginPath();
  for (const line of borders.coordinates) {
    let prev = 0;
    line.forEach(([lon, lat], i) => {
      // do not draw a line across the whole map where a border crosses the antimeridian
      if (!i || Math.abs(lon - prev) > 180) c.moveTo(X(lon), Y(lat));
      else c.lineTo(X(lon), Y(lat));
      prev = lon;
    });
  }
  c.stroke();
  return cv;
}
