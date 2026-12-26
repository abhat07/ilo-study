import { expect, it } from 'vitest';
import { living, valley } from './helpers/valleyLife';
import { height, lengthOf, on, PLACES, ROUTES, strolled } from '../src/valley/world';

const used = [...new Set(PLACES.map((p) => p.route))].filter((r) => r !== undefined && !ROUTES[r].y) as number[], trails = used.filter((r) => ROUTES[r].path);
const dots = (r: number, gap = 0.5) => Array.from({ length: Math.floor(lengthOf(ROUTES[r]) / gap) }, (_, i) => on(ROUTES[r], i * gap));
const clearing = { x: -304, z: -64 };
it('no two routes in use come near each other: animals only watch those on their own', () => {
  used.forEach((a, i) => { for (const b of used.slice(i + 1)) { const A = dots(a, 1), B = dots(b, 1), gap = Math.min(...A.map(([x, z]) => Math.min(...B.map(([p, q]) => Math.hypot(p - x, q - z))))); if (ROUTES[a].path || ROUTES[b].path) expect(gap, `${ROUTES[a].kind} and ${ROUTES[b].kind}`).toBeGreaterThan(7); } });
}, 120_000);
it('a trail is closed, level, goes round to the left, and bends no tighter than it says', () => {
  expect(trails.length).toBe(13);
  for (const r of trails) {
    const R = ROUTES[r], L = lengthOf(R); let tight = 1e9, round = 0;
    for (let s = 0; s < L; s += 0.5) {
      const way = (u: number) => { const [a, b] = on(R, u - 0.5), [c, d] = on(R, u + 0.5); return Math.atan2(b - d, c - a); }, t = way(s + 1) - way(s), turn = Math.atan2(Math.sin(t), Math.cos(t)); round += turn / 2; tight = Math.min(tight, 1 / Math.abs(turn));
      const [x, z] = on(R, s), [p, q] = on(R, s + 0.5); expect(Math.hypot(p - x, q - z)).toBeLessThan(0.55); expect(Math.abs(height(x, z)), `${R.kind} at ${x.toFixed(0)}, ${z.toFixed(0)}`).toBeLessThan(0.005);
    }
    expect(tight, R.kind).toBeGreaterThan(R.r * 0.96); expect(round).toBeCloseTo(2 * Math.PI, 0);
  }
}, 120_000);
it('each time the valley opens everyone is somewhere else on their trail, and groups stay together', () => {
  let n = 0; const rnd = () => (n = (n + 0.37) % 1), was = PLACES.filter((p) => p.route !== undefined && ROUTES[p.route].path), now = strolled(was, rnd), by = now.map((p, i) => (p.at as number) - (was[i].at as number));
  expect(Math.min(...by)).toBeGreaterThan(0); now.forEach((p, i) => { const first = now.findIndex((o) => o.route === p.route); expect(by[i]).toBeCloseTo(by[first], 6); }); expect(strolled([PLACES[8]], rnd)).toEqual([PLACES[8]]); // off the trails nobody moves
}, 120_000);
it('in the forest everyone passes the clearing and goes off again, and they are never all there at once', () => {
  const h = valley(living('forest')), n = h.members.length, near = h.members.map(() => 1e9), far = h.members.map(() => 0), there: number[] = []; expect(n).toBe(12);
  while (h.time < 1500) { for (let i = 0; i < 40; i++) h.step(1 / 20); let c = 0; h.members.forEach((m, i) => { const d = Math.hypot(m.walker.x - clearing.x, m.walker.z - clearing.z); near[i] = Math.min(near[i], d); far[i] = Math.max(far[i], d); if (d < 32) c++; }); there.push(c); }
  const mean = there.reduce((a, b) => a + b) / there.length; console.info(`in the clearing: ${Math.min(...there)} to ${Math.max(...there)} of ${n}, ${mean.toFixed(1)} on average`, h.members.map((m, i) => `${m.kind} ${near[i].toFixed(0)}-${far[i].toFixed(0)}`).join(', '));
  expect(Math.max(...near)).toBeLessThan(32); expect(Math.max(...there)).toBeLessThan(n); expect(Math.min(...there)).toBeGreaterThan(0);
  for (const [i, m] of h.members.entries()) if (!['psittacosaurus', 'sinosauropteryx'].includes(m.kind)) expect(far[i], m.kind).toBeGreaterThan(50);
}, 600_000);
