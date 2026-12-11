import QRCode from 'qrcode';

/**
 * Designer QR codes as pure SVG.
 *
 * Scannability comes first: error correction level H, a 4-module quiet zone on a white plate,
 * dark modules on white (contrast well above 10:1), and a logo that covers well under 5 % of the area.
 * The style: rounded modules, rounded finder "eyes" with a coloured pupil, a logo medallion in the centre.
 */

export type QrKind = 'site' | 'telegram';

export interface QrOptions {
  text: string;
  kind: QrKind;
  /** unique per instance on the page: used for gradient ids */
  id: string;
  /** accessible name */
  label: string;
}

const QUIET = 4;

const THEME: Record<QrKind, { ink: [string, string]; eye: [string, string]; ring: [string, string] }> = {
  site: { ink: ['#0a0f1a', '#14305a'], eye: ['#d9480f', '#9a3412'], ring: ['#ff7a1a', '#ffd23f'] },
  telegram: { ink: ['#0a0f1a', '#0c3b63'], eye: ['#0e7bbd', '#0a4f86'], ring: ['#3ad0ff', '#229ed9'] },
};

const TRUSS = 'M9 44h46M15 20h34M9 44l9-24 9 24 9-24 9 24 4-24';
const PLANE = 'M21.9 4.2 2.8 11.6c-1.3.5-1.3 1.3-.2 1.6l4.9 1.5 1.9 5.8c.2.6.4.8.9.8s.7-.2 1-.5l2.4-2.3 4.9 3.6c.9.5 1.5.2 1.7-.8l3.2-15.1c.3-1.3-.5-1.9-1.6-1.4zM8.5 13.7l9.7-6.1c.5-.3.9-.1.5.2l-8.3 7.5-.3 3.4z';

export function qrMatrix(text: string) {
  const q = QRCode.create(text, { errorCorrectionLevel: 'H' });
  const n = q.modules.size;
  const data = q.modules.data as unknown as ArrayLike<number>;
  return { n, dark: (x: number, y: number) => !!data[y * n + x] };
}

const rr = (x: number, y: number, s: number, r: number) =>
  `M${x + r} ${y}h${s - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${s - 2 * r}a${r} ${r} 0 0 1 -${r} ${r}h-${s - 2 * r}a${r} ${r} 0 0 1 -${r} -${r}v-${s - 2 * r}a${r} ${r} 0 0 1 ${r} -${r}z`;

/** rounded 7×7 finder ring with a 5×5 hole (even-odd) at module (ox, oy) */
const ring = (ox: number, oy: number) => rr(ox, oy, 7, 2.1) + rr(ox + 1, oy + 1, 5, 1.2);
const pupil = (ox: number, oy: number) => rr(ox + 2, oy + 2, 3, 0.95);

const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

export function buildQrSvg(o: QrOptions): string {
  const { n, dark } = qrMatrix(o.text);
  const N = n + 2 * QUIET;
  const th = THEME[o.kind];
  const c = n / 2;
  const logoR = Math.max(4.2, n * 0.1); // medallion radius in modules
  const clear = logoR + 1.1;

  const inFinder = (x: number, y: number) => (x < 8 && y < 8) || (x >= n - 8 && y < 8) || (x < 8 && y >= n - 8);

  let mods = '';
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (!dark(x, y) || inFinder(x, y)) continue;
      if (Math.hypot(x + 0.5 - c, y + 0.5 - c) < clear) continue;
      mods += `M${x + QUIET + 0.14} ${y + QUIET + 0.14}h.72v.72h-.72z`;
    }
  }

  const corners: Array<[number, number]> = [[0, 0], [n - 7, 0], [0, n - 7]];
  const rings = corners.map(([x, y]) => ring(x + QUIET, y + QUIET)).join('');
  const pupils = corners.map(([x, y]) => pupil(x + QUIET, y + QUIET)).join('');

  const cx = c + QUIET;
  const icon =
    o.kind === 'telegram'
      ? `<circle cx="${cx}" cy="${cx}" r="${logoR - 0.5}" fill="url(#${o.id}-e)"/><g transform="translate(${cx - logoR * 0.62} ${cx - logoR * 0.55}) scale(${(logoR * 1.24) / 24})"><path d="${PLANE}" fill="#fff"/></g>`
      : `<circle cx="${cx}" cy="${cx}" r="${logoR - 0.5}" fill="#0d121a"/><g transform="translate(${cx - logoR * 0.66} ${cx - logoR * 0.62}) scale(${(logoR * 1.32) / 64})" fill="none" stroke="#ff7a1a" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><path d="${TRUSS}"/></g>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${N} ${N}" role="img" aria-label="${esc(o.label)}" shape-rendering="geometricPrecision">
<defs>
<linearGradient id="${o.id}-d" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${th.ink[0]}"/><stop offset="1" stop-color="${th.ink[1]}"/></linearGradient>
<linearGradient id="${o.id}-e" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${th.eye[0]}"/><stop offset="1" stop-color="${th.eye[1]}"/></linearGradient>
<linearGradient id="${o.id}-r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${th.ring[0]}"/><stop offset="1" stop-color="${th.ring[1]}"/></linearGradient>
</defs>
<rect width="${N}" height="${N}" rx="2.4" fill="#fff"/>
<path d="${mods}" fill="url(#${o.id}-d)" stroke="url(#${o.id}-d)" stroke-width=".28" stroke-linejoin="round"/>
<path d="${rings}" fill="url(#${o.id}-d)" fill-rule="evenodd"/>
<path d="${pupils}" fill="url(#${o.id}-e)"/>
<circle cx="${cx}" cy="${cx}" r="${logoR + 0.55}" fill="#fff"/>
<circle cx="${cx}" cy="${cx}" r="${logoR + 0.1}" fill="none" stroke="url(#${o.id}-r)" stroke-width=".55"/>
${icon}
</svg>`;
}

/** SVG string → PNG blob of the given pixel size (browser only). */
export function svgToPng(svg: string, px: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    img.onload = () => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = px;
      const g = cv.getContext('2d')!;
      g.drawImage(img, 0, 0, px, px);
      URL.revokeObjectURL(url);
      cv.toBlob((b) => (b ? resolve(b) : reject(new Error('png'))), 'image/png');
    };
    img.onerror = () => reject(new Error('svg'));
    img.src = url;
  });
}
