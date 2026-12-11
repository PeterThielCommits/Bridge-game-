import { describe, expect, it } from 'vitest';
import { buildQrSvg, qrMatrix } from './qrSvg';

const SITE = 'https://peterthielcommits.github.io/Bridge-game-/';
const TG = 'https://t.me/AIMLENGINEER1530';

describe('designer QR', () => {
  it('builds a valid matrix with the three finder patterns', () => {
    for (const text of [SITE, TG]) {
      const { n, dark } = qrMatrix(text);
      expect((n - 17) % 4).toBe(0); // 21 + 4·(version − 1)
      for (const [ox, oy] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
        for (let i = 0; i < 7; i++) {
          expect(dark(ox + i, oy)).toBe(true); // top edge of the 7×7 ring
        }
        expect(dark(ox + 3, oy + 3)).toBe(true); // centre of the pupil
        expect(dark(ox + 1, oy + 1)).toBe(false); // gap between ring and pupil
      }
    }
  });

  it('keeps the logo medallion well under the error-correction budget (H ≈ 30 %)', () => {
    for (const text of [SITE, TG]) {
      const { n } = qrMatrix(text);
      const r = Math.max(4.2, n * 0.1) + 1.1; // cleared radius in modules, as in buildQrSvg
      expect((Math.PI * r * r) / (n * n)).toBeLessThan(0.12);
    }
  });

  it('emits a standalone, labelled SVG with a quiet zone and an escaped label', () => {
    const svg = buildQrSvg({ text: TG, kind: 'telegram', id: 'x', label: 'a "b" <c>' });
    const { n } = qrMatrix(TG);
    expect(svg).toContain(`viewBox="0 0 ${n + 8} ${n + 8}"`); // 4-module quiet zone on each side
    expect(svg).toContain('aria-label="a &quot;b&quot; &lt;c>"');
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('url(#x-d)');
  });

  it('uses different artwork for the two kinds', () => {
    const a = buildQrSvg({ text: SITE, kind: 'site', id: 'a', label: 'a' });
    const b = buildQrSvg({ text: SITE, kind: 'telegram', id: 'a', label: 'a' });
    expect(a).not.toBe(b);
  });
});
