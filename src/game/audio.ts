/**
 * Tiny synthesised sound effects (Web Audio, no files). The context is created lazily on the first
 * user gesture. Everything is silent while muted or when the browser has no Web Audio.
 */
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
let noiseBuf: AudioBuffer | null = null;

function ensure(): AudioContext | null {
  if (muted || typeof window === 'undefined') return null;
  if (!ctx) {
    const AC = (window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) as typeof AudioContext | undefined;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function noise(c: AudioContext) {
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = c.createBufferSource();
  s.buffer = noiseBuf;
  return s;
}

function tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.2, slideTo?: number, delay = 0) {
  const c = ensure();
  if (!c || !master) return;
  const t = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function burst(dur: number, freq: number, q: number, vol: number, type: BiquadFilterType = 'bandpass', slideTo?: number) {
  const c = ensure();
  if (!c || !master) return;
  const t = c.currentTime;
  const n = noise(c);
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t);
  if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(f).connect(g).connect(master);
  n.start(t, Math.random());
  n.stop(t + dur + 0.05);
}

export const sfx = {
  setMuted(m: boolean) {
    muted = m;
    if (ctx) void (m ? ctx.suspend() : ctx.resume());
  },
  unlock() {
    ensure();
  },
  click: () => tone(620, 0.07, 'triangle', 0.12, 880),
  select: () => {
    tone(440, 0.08, 'triangle', 0.12);
    tone(660, 0.1, 'triangle', 0.1, undefined, 0.06);
  },
  step: () => burst(0.05, 700 + Math.random() * 300, 3, 0.18),
  creak: () => tone(95 + Math.random() * 40, 0.5, 'sawtooth', 0.05, 70 + Math.random() * 30),
  gust: () => burst(1.4, 500, 0.7, 0.16, 'bandpass', 1500),
  rumble: () => burst(1.8, 70, 0.8, 0.5, 'lowpass', 40),
  crack: () => {
    burst(0.35, 3000, 0.5, 0.55, 'highpass');
    burst(0.9, 160, 0.9, 0.6, 'lowpass', 45);
    tone(140, 0.6, 'sawtooth', 0.15, 40);
  },
  splash: () => burst(0.9, 1200, 0.6, 0.3, 'lowpass', 300),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.24, 'triangle', 0.16, undefined, i * 0.09)),
  star: (i: number) => tone(660 + i * 180, 0.22, 'sine', 0.18),
  fail: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.28, 'sawtooth', 0.09, f * 0.96, i * 0.13)),
};
