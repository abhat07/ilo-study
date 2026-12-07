import { describe, expect, it } from 'vitest';
import { makeAgent, step } from '../src/reef/swim';
import { rng } from '../src/reef/art';

const W = 480, SAND = 200;
const run = (agents: ReturnType<typeof makeAgent>[], secs: number, r: () => number, cursor: any = null) => { for (let t = 0; t < secs * 60; t++) step(agents, 1 / 60, cursor, SAND - 22, r); };

describe('fish steer themselves', () => {
  it('stay in the water for minutes on end, and actually move about', () => {
    const r = rng('t1');
    const fish = Array.from({ length: 8 }, (_, i) => makeAgent('fish', 'g' + i, 40 + i * 50, 60 + i * 10, 1, 12, 22, SAND - 22, W, r));
    const xs = new Set<number>();
    for (let k = 0; k < 120; k++) {
      run(fish, 1, r);
      for (const a of fish) {
        expect(a.x).toBeGreaterThan(-5); expect(a.x).toBeLessThan(W + 5);
        expect(a.y).toBeGreaterThan(10); expect(a.y).toBeLessThan(SAND);
        xs.add(Math.round(a.x / 60));
      }
    }
    expect(xs.size).toBeGreaterThan(5);
  });
  it('a school stays together', () => {
    const r = rng('t2');
    const school = Array.from({ length: 12 }, (_, i) => makeAgent('school', 'chromis', 200 + (i % 4) * 6, 90 + i, 0.7, 12, 25, SAND - 30, W, r));
    run(school, 60, r);
    const cx = school.reduce((s, a) => s + a.x, 0) / school.length;
    expect(Math.max(...school.map((a) => Math.abs(a.x - cx)))).toBeLessThan(90);
  });
  it('a fast cursor nearby makes a fish dart away, then glide with its tail nearly still', () => {
    const r = rng('t3');
    const a = makeAgent('fish', 'g', 200, 100, 1, 12, 22, SAND - 22, W, r);
    step([a], 1 / 60, { x: 215, y: 100, speed: 500 }, SAND - 22, r);
    expect(a.mode).toBe('dart');
    run([a], 0.6, r);
    expect(a.mode).toBe('glide');
    expect(a.x).toBeLessThan(200);
    run([a], 0.8, r);
    expect(a.amp).toBeLessThan(6);
  });
});
