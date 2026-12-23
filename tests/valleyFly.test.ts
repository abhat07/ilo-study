import { expect, it } from 'vitest';
import { OTHERS } from './helpers/valleyRoutes';
import type { Flyer } from '../src/valley/fly';
import { rot, sub, type V } from '../src/valley/motion';
import { astray, Herd } from '../src/valley/herd';
import { height, PLACES, WATER } from '../src/valley/world';

const jolt = (was: number[][], now: number[][]) => Math.max(...now.map((q, i) => 2 * Math.acos(Math.min(1, Math.abs(q[0] * was[i][0] + q[1] * was[i][1] + q[2] * was[i][2] + q[3] * was[i][3])))));
const still = (w: Flyer) => w.q.filter((_, i) => !w.joints[i].name.startsWith('lid')).map((q) => [...q]);
/** Joints and tips, in the animal's own frame. */
const parts = (w: Flyer) => [...w.wp.map((p, i) => ({ n: w.joints[i].name, p })), ...OTHERS.pteranodon.tips.map(([n, t]) => { const i = w.names[n], d = rot(w.wq[i], sub(t, w.joints[i].pos)); return { n, p: [w.wp[i][0] + d[0], w.wp[i][1] + d[1], w.wp[i][2] + d[2]] as V }; })];
const WING = /^(fore|hand|wing|claws)/;

it('the Pteranodon flies smoothly, flaps and glides, and its wings stay on their own side of its body', () => {
  const w = OTHERS.pteranodon.make(3) as Flyer; w.place(0, 0, 0); let was = still(w), most = 0, low = 9, high = -9;
  for (let i = 0; i < 90 * 60; i++) {
    const t = i / 60; w.step(1 / 60, { speed: 7, turn: t > 60 ? 0.4 : t > 30 ? -0.4 : 0, lookYaw: Math.sin(t) * 0.35, lookPitch: Math.cos(t * 0.7) * 0.12, jaw: t % 5 < 1 ? 0.2 : 0 }); if (i > 1) most = Math.max(most, jolt(was, still(w))); was = still(w);
    // sideways from the body in its own frame, so a banked turn doesn't count as crossing
    const q = w.wq[w.names.pelvis], back: [number, number, number, number] = [-q[0], -q[1], -q[2], q[3]], o = w.wp[w.names.pelvis];
    for (const { n, p } of parts(w)) if (WING.test(n)) { const side = rot(back, sub(p, o))[2] * (n.endsWith('R') ? 1 : -1); expect(side, `${n} at ${t}`).toBeGreaterThan(0.2); }
    if (t < 30) { const tip = parts(w).filter((x) => x.n === 'wing4L').at(-1)!.p[1]; low = Math.min(low, tip); high = Math.max(high, tip); }
  }
  expect(most).toBeLessThan(0.07); expect(high - low).toBeGreaterThan(1);
});

it('all three of the colony stand on the cliff top on both hands and both feet, with nothing in the ground and its folded wings clear of its body', () => {
  for (const at of PLACES.filter((p) => p.kind === 'pteranodon' && typeof p.at !== 'number')) {
  const w = OTHERS.pteranodon.make(3) as Flyer; w.place(...(at.at as [number, number, number])); let was = still(w), most = 0;
  for (let i = 0; i < 40 * 60; i++) {
    const t = i / 60; w.step(1 / 60, { speed: 0, turn: 0, lookYaw: Math.sin(t) * 0.7, lookPitch: Math.cos(t * 0.7) * 0.25, jaw: t % 5 < 1 ? 0.2 : 0 }); if (i > 1) most = Math.max(most, jolt(was, still(w))); was = still(w); if (i % 20) continue;
    for (const { n, p } of parts(w)) { const q = w.toWorld(p), up = q[1] + at.y! - height(q[0], q[2]); expect(up, `${n} at ${t}`).toBeGreaterThan(0); if (n === 'wing1L' || n === 'wing1R') expect(up).toBeLessThan(0.06); if (/^wing/.test(n)) expect(p[2] * (n.endsWith('R') ? 1 : -1), n).toBeGreaterThan(0.17); }
    expect(w.feet).toHaveLength(4);
  }
  expect(most).toBeLessThan(0.05);
  }
});

it('the two in the air keep to their loops over the sea for ten minutes, clear of the cliff and of each other', () => {
  const h = new Herd(2, (k, seed) => OTHERS[k].make(seed), PLACES.filter((p) => p.kind === 'pteranodon' && p.route !== undefined)), [a, b] = h.members; let off = 0, air = 99, near = 99;
  for (let i = 0; i < 600 * 60; i++) { h.step(1 / 60); if (i % 20) continue; near = Math.min(near, Math.hypot(a.walker.x - b.walker.x, a.walker.z - b.walker.z)); for (const m of h.members) { off = Math.max(off, astray(m)); for (const { p } of parts(m.walker as Flyer)) { const q = m.walker.toWorld(p); air = Math.min(air, m.y + q[1] - Math.max(WATER, height(q[0], q[2]))); } } }
  expect(near).toBeGreaterThan(6.5); expect(off).toBeLessThan(3.5); expect(air).toBeGreaterThan(8);
}, 60000); // over the usual 5 s when every test runs at once
