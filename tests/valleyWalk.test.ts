import { expect, it } from 'vitest';
import type { Command } from '../src/valley/motion';
import { Walker, type Joint } from '../src/valley/walk';
import { Walker4 } from '../src/valley/walk4';
import joints from '../art/valley/baryonyx/baryonyx-walk-joints.json';
import { landing, NEW, soles, walkerOf } from './helpers/valleyRoutes';
import joints4 from '../art/valley/triceratops/triceratops-walk-joints.json';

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

const runs4: typeof runs = {
  walk: () => ({ speed: 1, turn: 0 }),
  slow: () => ({ speed: 0.5, turn: 0 }),
  turn: (t) => ({ speed: 0.9, turn: t < 8 ? 0.18 : -0.18 }),
  spot: (t) => ({ speed: 0, turn: t < 9 ? 0.2 : 0 }),
  'stop and start': (t) => ({ speed: t < 5 ? 1 : t < 10.5 ? 0 : 1, turn: 0 }),
};

it.each(Object.keys(runs4))('Triceratops %s: one foot up at most, no skid on landing, planted feet stay put', (name) => {
  const w = new Walker4(joints4 as Joint[], 1), last: ([number, number] | null)[] = [null, null, null, null], before: [number, number][] = [];
  let steps = 0;
  for (let i = 0; i < 16 * 120; i++) {
    w.step(1 / 120, runs4[name](i / 120));
    expect(w.over).toBeLessThan(0.002);
    expect(w.wp.flat().concat(w.wq.flat()).every(Number.isFinite)).toBe(true);
    expect(w.feet.filter((f) => f.swing).length).toBeLessThan(2);
    w.feet.forEach((f, k) => {
      const now: [number, number] = [f.at[0], f.at[2]], was = before[k];
      before[k] = now;
      if (f.swing) { last[k] = null; return; }
      if (!last[k]) { last[k] = now; if (i) { steps++; expect(Math.hypot(now[0] - was[0], now[1] - was[1])).toBeLessThan(0.002); } } // under 0.25 m/s as it touches down; it was 1 m/s
      expect(Math.hypot(now[0] - last[k][0], now[1] - last[k][1])).toBeLessThan(0.01);
    });
  }
  expect(steps).toBeGreaterThan(8);
});

it.each(Object.keys(NEW) as (keyof typeof NEW)[])('%s walks, turns, turns on the spot, stops, sets off and looks round: one foot up, feet stay put and above ground', (kind) => {
  const { joints: js, speed: v, turn: r } = NEW[kind], long = kind === 'diplodocus' ? 1.5 : 1;
  const runs: Record<string, (t: number) => Command> = { walk: () => ({ speed: v, turn: 0 }), slow: () => ({ speed: v / 2, turn: 0 }), turn: (t) => ({ speed: v * 0.9, turn: t < 8 * long ? r : -r }), spot: (t) => ({ speed: 0, turn: t < 9 * long ? r * 1.1 : 0 }), stop: (t) => ({ speed: t < 5 * long ? v : t < 10.5 * long ? 0 : v, turn: 0 }), look: (t) => ({ speed: v, turn: 0, lookYaw: Math.sin(t * 0.9), lookPitch: Math.sin(t * 0.63) * 0.4 }) };
  for (const [name, run] of Object.entries(runs)) {
    const w = walkerOf(kind, 1), creep = soles({ kind, walker: w }); let steps = 0, up = false;
    for (let i = 0; i < 16 * long * 60; i++) {
      w.step(1 / 60, run(i / 60)); const air = w.feet.filter((f) => f.swing).length; if (air && !up) steps++; up = air > 0;
      expect(air, name).toBeLessThan(2); expect(w.wp.flat().concat(w.wq.flat()).every(Number.isFinite)).toBe(true); expect(creep(), `${name} at ${i / 60} s`).toBeLessThan(0.01);
      for (const n of landing(kind).flat()) expect(w.wp[w.names[n]][1], `${name} ${n}`).toBeGreaterThan(js[w.names[n]].pos[1] - (kind === 'velociraptor' ? 0.004 : 0.012));
    }
    expect(steps, name).toBeGreaterThan(5);
  }
}, 60000);

it('Triceratops looks round from the base of the neck and never far enough for the frill to reach the shoulder', () => {
  const w = new Walker4(joints4 as Joint[], 1), yaw = (q: number[]) => 2 * Math.atan2(q[1], q[3]);
  for (let i = 0; i < 300; i++) w.step(1 / 60, { speed: 0, turn: 0, lookYaw: 1.2, idle: 0 });
  const head = yaw(w.wq[w.names.head]), chest = yaw(w.wq[w.names.spine3]);
  expect(head - chest).toBeGreaterThan(0.45);
  expect(head - chest).toBeLessThan(0.62); // frill.py: clear out to 0.6
  expect(yaw(w.q[w.names.head])).toBeLessThan(0.08);
});
