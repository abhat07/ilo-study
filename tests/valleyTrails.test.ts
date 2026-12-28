import { expect, it } from 'vitest';
import { living, valley } from './helpers/valleyLife';
import { ringAt, SHOALS } from '../src/valley/shoals';
import { beside, bodyOf, height, lengthOf, on, PLACES, ROUTES, silt, spot, STANDINS, STEEP, strolled, VISITS, WATER, WAYS } from '../src/valley/world';

const used = [...new Set(PLACES.map((p) => p.route))].filter((r) => r !== undefined && !(ROUTES[r].y! > 0)) as number[], trails = used.filter((r) => ROUTES[r].path);
const dots = (r: number, gap = 0.5) => Array.from({ length: Math.floor(lengthOf(ROUTES[r]) / gap) }, (_, i) => on(ROUTES[r], i * gap));
const clearing = { x: -304, z: -64 };
it('no two routes in use come near each other: animals only watch those on their own', () => {
  used.forEach((a, i) => { for (const b of used.slice(i + 1)) { const A = dots(a, 1), B = dots(b, 1), gap = Math.min(...A.map(([x, z]) => Math.min(...B.map(([p, q]) => Math.hypot(p - x, q - z))))); if (ROUTES[a].path || ROUTES[b].path) expect(gap, `${ROUTES[a].kind} and ${ROUTES[b].kind}`).toBeGreaterThan(7); } });
}, 120_000);
it('a trail is closed, on ground no steeper than the walks are tested on or in deep enough water, goes round to the left, and bends no tighter than it says', () => {
  expect(trails.length).toBe(25);
  for (const r of trails) {
    const R = ROUTES[r], L = lengthOf(R); let tight = 1e9, round = 0;
    for (let s = 0; s < L; s += 0.5) {
      const way = (u: number) => { const [a, b] = on(R, u - 0.5), [c, d] = on(R, u + 0.5); return Math.atan2(b - d, c - a); }, t = way(s + 1) - way(s), turn = Math.atan2(Math.sin(t), Math.cos(t)); round += turn / 2; tight = Math.min(tight, 1 / Math.abs(turn));
      const [x, z] = on(R, s), [p, q] = on(R, s + 0.5); expect(Math.hypot(p - x, q - z)).toBeLessThan(0.55); const at = `${R.kind} at ${x.toFixed(0)}, ${z.toFixed(0)}`, b = STANDINS[R.kind!];
      if (R.y) for (const w of [-b.wide, 0, b.wide]) expect(R.y - R.dive! - b.tall / 2 - height(...beside(R, s, w)), at).toBeGreaterThan(b.front + b.back < 3 ? 1.5 : 2.05); else for (const w of [-bodyOf(R.kind).wide, 0, bodyOf(R.kind).wide]) { const [i, j] = beside(R, s, w); expect(height(i, j), at).toBeGreaterThan(WATER); expect(Math.hypot(height(i + 0.5, j) - height(i - 0.5, j), height(i, j + 0.5) - height(i, j - 0.5)), at).toBeLessThan(STEEP); }
    }
    expect(tight, R.kind).toBeGreaterThan(R.r * 0.96); expect(round).toBeCloseTo(2 * Math.PI, 0);
  }
}, 120_000);
it('no shoal of fish touches the sea bed or the surface, and no animal swims through one', () => {
  for (const s of SHOALS) for (const r of trails.filter((i) => ROUTES[i].y)) { const R = ROUTES[r], ring = Array.from({ length: 126 }, (_, i) => ringAt(s, i / 20)); expect(Math.min(...dots(r, 0.5).map(([x, z]) => Math.min(...ring.map(([p, q]) => Math.hypot(p - x, q - z))))) - s.body - STANDINS[R.kind!].wide, `${R.kind} and the shoal at ${s.x}, ${s.z}`).toBeGreaterThan(0.5); }
  for (const s of SHOALS) { expect(s.deep - 0.95).toBeGreaterThan(0); for (let a = 0; a < 6.28; a += 0.05) { const [x, z] = ringAt(s, a); for (const [i, j] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) expect(WATER - s.deep - 0.95 - height(x + i * s.body, z + j * s.body), `${x.toFixed(0)}, ${z.toFixed(0)}`).toBeGreaterThan(0.3); } }
});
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

it('the sand at the river mouth leaves every swimmer clear water and every walker the ground it had, and the river\'s water stays near its mouth', () => {
  for (const R of ROUTES) if ((R.y ?? 0) < 0) for (let s = 0; s < lengthOf(R); s += 1) for (const w of [-1, 0, 1]) {
    const [x, z] = beside(R, s, w * bodyOf(R.kind).wide), now = spot(x, z).deep, was = spot(x, z, true).deep;
    if (now < was) expect(now, `${R.kind} at ${x.toFixed(0)}, ${z.toFixed(0)}`).toBeGreaterThan(-R.y! + (bodyOf(R.kind).tall ?? 1) + 0.5);
  }
  VISITS.forEach((v, i) => { for (const [x, z] of [...WAYS[i].out, ...(WAYS[i].back ?? [])]) for (const w of [-1, 0, 1]) { const at = z + w * bodyOf(ROUTES[v.route].kind).wide; expect(spot(x, at).deep).toBeCloseTo(spot(x, at, true).deep, 2); } });
  let shaped = 0;
  for (let x = 460; x < 620; x += 4) for (let z = -70; z < 45; z += 4) {
    const a = spot(x, z), b = spot(x, z, true);
    if (Math.abs(a.deep - b.deep) > 0.3) shaped++;
    if (a.d > -0.8) expect(a.deep).toBe(b.deep); // the banks stay as they were
    expect(a.d).toBe(b.d);
  }
  expect(shaped).toBeGreaterThan(100);
  expect(silt(520, 15)).toBeGreaterThan(0.95);
  for (const [x, z] of [[800, -100], [760, -300], [1200, 0], [600, -300], [700, 10]]) expect(silt(x, z)).toBe(0);
});
