import { expect, it } from 'vitest';
import { Walker, type Joint } from '../src/valley/walk';
import joints from '../art/valley/baryonyx/baryonyx-walk-joints.json';

const runs: Record<string, (t: number) => { speed: number; turn: number }> = {
  walk: () => ({ speed: 1.3, turn: 0 }),
  turn: (t) => ({ speed: 1.1, turn: t < 6 ? 0.35 : -0.35 }),
  spot: () => ({ speed: 0, turn: 0.4 }),
  'stop and start': (t) => ({ speed: t < 5 ? 1.3 : t < 9 ? 0 : 1.3, turn: 0 }),
};

it.each(Object.keys(runs))('%s: planted toes stay put, legs reach the ground, no foot goes under it', (name) => {
  const w = new Walker(joints as Joint[], 1), last: ([number, number] | null)[] = [null, null];
  let steps = 0;
  for (let i = 0; i < 12 * 60; i++) {
    w.step(1 / 60, runs[name](i / 60));
    expect(w.over).toBeLessThan(0.002);
    expect(w.wp.flat().concat(w.wq.flat()).every(Number.isFinite)).toBe(true);
    w.feet.forEach((f, k) => {
      const p = w.toWorld(w.wp[w.names['toe3b' + (k ? 'R' : 'L')]]);
      expect(p[1]).toBeGreaterThan(0.03); // the toe joint sits 5 cm up inside the foot
      if (f.swing || f.age < 0.12) { if (last[k]) steps++; last[k] = null; return; } // heel pad still rolling down
      last[k] ??= [p[0], p[2]];
      expect(Math.hypot(p[0] - last[k][0], p[2] - last[k][1])).toBeLessThan(0.01);
    });
  }
  expect(steps).toBeGreaterThan(5);
});
