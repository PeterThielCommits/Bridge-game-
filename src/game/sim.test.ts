import { describe, expect, it } from 'vitest';
import { CITIES, MATERIAL_UNLOCK } from './cities';
import { evaluate, massKg, scaleFor, quakeFactor, windKnock, crowdShareAt, runAt, type Build } from './sim';
import { MATERIALS } from '../engineering/materials';
import { ladder } from '../engineering/capacity';

const lab = CITIES[0];
const petgLab: Build = { material: 'petg', scale: 1, bracing: false };

describe('lab level = the real print', () => {
  it('uses the printed 50 g PETG numbers at scale 1', () => {
    const ev = evaluate(lab, petgLab);
    const l = ladder('petg');
    expect(ev.cap.short).toBeCloseTo(l.short, 6);
    expect(ev.cap.fail).toBeCloseTo(l.fail, 6);
    expect(massKg(petgLab) * 1000).toBeCloseTo(55.7 * 0.9, 0); // massSameGeometry uses the printed 50 g
  });
  it('18 kg: plain PETG is safe (2 stars); the top bracing from the FEA study earns the third', () => {
    const plain = evaluate(lab, petgLab);
    expect(plain.cross && plain.safe).toBe(true);
    expect(plain.long).toBe(false);
    expect(plain.stars).toBe(2);
    const braced = evaluate(lab, { ...petgLab, bracing: true });
    expect(braced.stars).toBe(3);
  });
  it('tiny PA12 print cannot carry it safely for long', () => {
    expect(evaluate(lab, { material: 'pa12', scale: 1, bracing: false }).stars).toBeLessThan(3);
  });
});

describe('scaling laws', () => {
  it('capacity ∝ s², mass ∝ s³', () => {
    const a = evaluate(CITIES[1], { material: 'steel', scale: 10, bracing: false });
    const b = evaluate(CITIES[1], { material: 'steel', scale: 20, bracing: false });
    expect(b.cap.fail / a.cap.fail).toBeCloseTo(4, 6);
    expect(b.massKg / a.massKg).toBeCloseTo(8, 6);
  });
  it('quake and wind factors', () => {
    expect(quakeFactor(0)).toBe(1);
    expect(quakeFactor(0.4)).toBeCloseTo(2, 9);
    expect(windKnock(0, false)).toBe(1);
    expect(windKnock(30, true)).toBeGreaterThan(windKnock(30, false));
  });
  it('crowd share peaks in the middle and is zero at the ends', () => {
    expect(crowdShareAt(0)).toBe(0);
    expect(crowdShareAt(0.5)).toBe(1);
    expect(crowdShareAt(0.55)).toBe(1);
    expect(crowdShareAt(1)).toBe(0);
  });
});

describe('hazards', () => {
  it('PLA melts on the Dubai deck, PETG does not (much)', () => {
    const dubai = CITIES.find((c) => c.id === 'dubai')!;
    const s = scaleFor(dubai);
    const pla = evaluate(dubai, { material: 'pla', scale: s, bracing: true });
    const petg = evaluate(dubai, { material: 'petg', scale: s, bracing: true });
    expect(pla.heat).toBeLessThan(0.2);
    expect(petg.heat).toBeGreaterThan(0.5);
    expect(pla.cross).toBe(false);
    expect(pla.cause).toBe('heat');
  });
  it('bracing only helps (capacity never drops)', () => {
    for (const c of CITIES) for (const m of MATERIALS) {
      const s = scaleFor(c);
      const a = evaluate(c, { material: m.id, scale: s, bracing: false });
      const b = evaluate(c, { material: m.id, scale: s, bracing: true });
      expect(b.cap.fail).toBeGreaterThanOrEqual(a.cap.fail - 1e-9);
    }
  });
});

describe('every mission can be won', () => {
  const choices = (c: (typeof CITIES)[number]) => {
    const i = CITIES.indexOf(c);
    const out: Array<{ id: string; stars: number }> = [];
    for (const m of MATERIALS) {
      if (MATERIAL_UNLOCK[m.id] > i) continue; // not unlocked yet
      for (const bracing of [false, true]) {
        const ev = evaluate(c, { material: m.id, scale: scaleFor(c), bracing });
        out.push({ id: m.id + (bracing ? '+br' : ''), stars: ev.inBudget ? ev.stars : 0 });
      }
    }
    return out;
  };
  for (const c of CITIES) {
    it(`${c.id}: a 3-star build exists with what is unlocked, and the choice matters`, () => {
      const g = choices(c);
      const three = g.filter((x) => x.stars === 3);
      expect(three.length).toBeGreaterThan(0);
      // the first two levels are gentle: from the third on, a wrong material costs stars
      if (CITIES.indexOf(c) >= 2) {
        expect(three.length / g.length).toBeLessThan(0.75);
        expect(g.some((x) => x.stars < 3)).toBe(true);
      }
    });
  }
  it('the finale needs the carbon-fibre composite', () => {
    const sf = CITIES.find((c) => c.id === 'sf')!;
    const best = choices(sf).filter((x) => x.stars === 3);
    expect(best.every((x) => x.id.startsWith('cfrp'))).toBe(true);
  });
  it('humidity hurts wood and nylon, not PETG', () => {
    expect(evaluate(CITIES[2], { material: 'wood', scale: 100, bracing: false }).moisture).toBeLessThan(0.5);
    expect(evaluate(CITIES[2], { material: 'petg', scale: 100, bracing: false }).moisture).toBe(1);
  });
});

describe('the run', () => {
  it('load builds up to the middle and the peak equals the evaluated demand', () => {
    const c = CITIES[1];
    const b: Build = { material: 'alu', scale: scaleFor(c), bracing: true };
    const ev = evaluate(c, b);
    const mid = runAt(c, b, 0.5);
    expect(mid.kg).toBeCloseTo(ev.demand.totalKg, 6);
    expect(runAt(c, b, 0.05).kg).toBeLessThan(mid.kg);
  });
  it('the imperfection factor moves the breaking point', () => {
    const c = CITIES[0];
    const ev = evaluate(c, petgLab);
    expect(runAt(c, petgLab, 0.5, ev.cap.fail * 0.9, 1).broken).toBe(true);
    expect(runAt(c, petgLab, 0.5, ev.cap.fail * 0.9, 1.3).broken).toBe(false);
  });
});
