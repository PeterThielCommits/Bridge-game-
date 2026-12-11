import { Component, useEffect, useRef, type ReactNode } from 'react';
import { addAfterEffect, useThree } from '@react-three/fiber';

/**
 * Some phone GPUs / power-saving modes make a WebGL canvas silently draw garbage (a plain white rectangle) or drop
 * its context altogether, without any JavaScript error. This probe sits inside a <Canvas>, looks at the real pixels
 * a few frames after start and reports `onBad` so the page can switch to a lighter view instead of showing a blank screen.
 */
export function GlHealth({ onBad, checkWhite = false }: { onBad: (why: 'context-lost' | 'white') => void; checkWhite?: boolean }) {
  const gl = useThree((s) => s.gl);
  const cb = useRef(onBad);
  cb.current = onBad;
  useEffect(() => {
    const el = gl.domElement;
    let frame = 0;
    let done = false;
    const fail = (why: 'context-lost' | 'white') => {
      if (done) return;
      done = true;
      cb.current(why);
    };
    const lost = (e: Event) => {
      e.preventDefault();
      fail('context-lost');
    };
    el.addEventListener('webglcontextlost', lost);
    const off = addAfterEffect(() => {
      if (done) return;
      frame++;
      if (frame !== 12 && frame !== 50 && frame !== 140) return;
      const ctx = gl.getContext();
      if (ctx.isContextLost()) return fail('context-lost');
      if (checkWhite) {
        const w = el.width;
        const h = el.height;
        const px = new Uint8Array(4);
        let white = 0;
        for (const [x, y] of [[3, 3], [w - 4, 3], [3, h - 4], [w - 4, h - 4]]) {
          ctx.readPixels(x, y, 1, 1, ctx.RGBA, ctx.UNSIGNED_BYTE, px);
          if (px[0] > 245 && px[1] > 245 && px[2] > 245) white++;
        }
        if (white >= 3) return fail('white');
      }
      if (frame === 140) done = true;
    });
    return () => {
      done = true;
      off();
      el.removeEventListener('webglcontextlost', lost);
    };
  }, [gl, checkWhite]);
  return null;
}

/** Catches errors thrown while a <Canvas> is created or rendered (e.g. "Error creating WebGL context"). */
export class GlBoundary extends Component<{ onError: () => void; children: ReactNode }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError() {
    return { bad: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.bad ? null : this.props.children;
  }
}
