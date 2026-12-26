import { expect, it } from 'vitest';
import { OTHERS } from './helpers/valleyRoutes';
import type { Crawler } from '../src/valley/crawl';
import { rot, sub, type Mover, type V } from '../src/valley/motion';
import type { Swimmer } from '../src/valley/swim';
import { PLACES, ROUTES, WATER } from '../src/valley/world';

/** Largest turn of any joint against its parent in one frame, in radians. */
const jolt = (was: number[][], now: number[][]) => Math.max(...now.map((q, i) => 2 * Math.acos(Math.min(1, Math.abs(q[0] * was[i][0] + q[1] * was[i][1] + q[2] * was[i][2] + q[3] * was[i][3])))));

/** Every joint but the eyelids, which really do shut in a quarter of a second. */
const still = (w: Mover) => w.q.filter((_, i) => !w.joints[i].name.startsWith('lid')).map((q) => [...q]);

it('the Archelon crawls, turns, stops and sets off: each flipper grips one spot while it pushes, and no joint jumps', () => {
  const w = OTHERS.archelon.make(3) as Crawler, tip = ['toesL', 'fingersL', 'toesR', 'fingersR'].map((n) => w.names[n]), grip = tip.map(() => undefined as number[] | undefined); let was = still(w), slip = 0, over = 0, most = 0, back = 0;
  for (let i = 0; i < 90 * 60; i++) {
    const t = i / 60, x = w.x, z = w.z; w.step(1 / 60, { speed: t % 30 < 22 ? 0.15 : 0, turn: t > 60 ? 0.05 : t > 30 ? -0.05 : 0, lookYaw: Math.sin(t) * 0.55, lookPitch: Math.cos(t * 0.7) * 0.2, jaw: t % 5 < 1 ? 0.25 : 0 });
    if (i) { most = Math.max(most, jolt(was, still(w))); } was = still(w); over = Math.max(over, w.over); back = Math.min(back, (w.x - x) * Math.cos(w.h) - (w.z - z) * Math.sin(w.h));
    w.feet.forEach((f, k) => { if (f.swing) { grip[k] = undefined; return; } const p = w.toWorld(w.wp[tip[k]]); grip[k] ??= p; slip = Math.max(slip, Math.hypot(p[0] - grip[k]![0], p[2] - grip[k]![2])); expect(p[1]).toBeLessThan(0.1); });
    if (w.phase === 0.5) for (const f of w.feet) expect(f.swing).toBe(false); // it rests only with all four down
  }
  expect(slip).toBeLessThan(0.01); expect(over).toBeLessThan(0.01); expect(most).toBeLessThan(0.06); expect(back).toBeGreaterThan(-1e-6); expect(Math.hypot(w.x, w.z)).toBeGreaterThan(3);
});

/** Joints and tips of a swimmer in its own frame, with the herd's depth added: heights in the world. */
const parts = (k: string, w: Mover, y: number) => [...w.wp.map((p, i) => ({ n: w.joints[i].name, p: [p[0], p[1] + y, p[2]] as V })), ...OTHERS[k].tips.map(([n, t]) => { const i = w.names[n], d = rot(w.wq[i], sub(t, w.joints[i].pos)); return { n: `${n} tip`, p: [w.wp[i][0] + d[0], w.wp[i][1] + d[1] + y, w.wp[i][2] + d[2]] as V }; })];
/** Pace, turn, how near the straight line from nose to tail a flipper may come, and the nostril. The Ichthyosaurus curves its hips across that line in a turn (0.076 at the least); its flippers stay 0.14 clear of the skin. */
it.each([['elasmosaurus', 1.2, 0.12, 0.62, [7.35, 2.06, 0.05]], ['mosasaurus', 1.6, 0.14, 0.7, [4.33, 2.26, 0.12]], ['ichthyosaurus', 1.4, 0.3, 0.07, [0.76, 0.662, 0.04]], ['plesiosaurus', 1.1, 0.16, 0.45, [1.84, 0.69, 0.03]], ['liopleurodon', 1.15, 0.24, 0.8, [2.816, 2.056, 0.15]], ['shonisaurus', 1.5, 0.12, 0.6, [3.49, 3.3, 0.18]], ['metriorhynchus', 1.2, 0.34, 0.1, [1.2, 0.722, 0.01]]] as const)('the %s swims smoothly, stays under between breaths, brings its head out to breathe, and keeps its flippers clear of its body', (kind, pace, turn, side, nose) => {
  const w = OTHERS[kind].make(5) as Swimmer, { y = 0, dive = 0 } = ROUTES[PLACES.find((p) => p.kind === kind)!.route!]; w.dive = dive; let deepest = 0, was = still(w), most = 0, breaths = 0, out = false;
  for (let i = 0; i < 180 * 60; i++) {
    const t = i / 60; w.step(1 / 60, { speed: pace, turn: t > 60 ? turn : t > 30 ? -turn : 0, lookYaw: Math.sin(t) * 0.35, lookPitch: Math.cos(t * 0.7) * 0.12, jaw: t % 5 < 1 ? 0.2 : 0 }); if (i) most = Math.max(most, jolt(was, still(w))); was = still(w);
    const all = parts(kind, w, y + w.air), n = w.names.head, nostril = w.wp[n][1] + rot(w.wq[n], sub(nose as unknown as V, w.joints[n].pos))[1] + y + w.air; deepest = Math.max(deepest, w.deep); if (w.up === 0) for (const q of all) expect(q.p[1], `${q.n} at ${t}`).toBeLessThan(WATER - 0.1);
    if (w.up > 0.95) { if (!out) breaths++; out = true; expect(nostril).toBeGreaterThan(WATER + 0.03); } else if (w.up < 0.1) out = false;
    for (const q of all) if (/^(fingers|toes)/.test(q.n)) { expect(Math.abs(q.p[2]), q.n).toBeGreaterThan(side); expect(q.p[1], `${q.n} at ${t}`).toBeLessThan(WATER - 0.1); }
  }
  expect(most).toBeLessThan(0.03); expect(breaths).toBeGreaterThanOrEqual(3); expect(dive).toBeGreaterThan(0); expect(deepest).toBeGreaterThan(dive * 0.9); expect(deepest).toBeLessThan(dive * 1.12); // it goes all the way down between breaths
});
