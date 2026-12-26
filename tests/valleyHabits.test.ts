import { describe, expect, it } from 'vitest';
import { HABITS, MOUTH } from '../src/valley/habits';
import { astray, Herd, homesFor, type Member } from '../src/valley/herd';
import type { V } from '../src/valley/motion';
import { lifeOf } from '../src/valley/life';
import { READY } from '../src/valley/ready';
import { height, plants, VISITS, ROUTES, WATER } from '../src/valley/world';
import { depth, moverOf, rehearse } from './helpers/valleyActs';

const herdOf = (kind: string) => { const homes = homesFor((k) => (k === kind ? 99 : 0)); return new Herd(homes.length, moverOf, homes); };
/** Height of its mouth in the world. */
const mouth = (m: Member) => { const w = m.walker, p = w.reach(MOUTH[m.kind].tip); return m.y + p[1] + w.base + w.air + p[0] * Math.sin(2 * Math.atan2(w.lay[2], w.lay[3])); };

// A new animal fails here until it has something of its own to do: write it in habits.ts, first in its list.
it('every finished animal has at least two acts, the first of them its own and no other\'s, and no two animals the same set', () => {
  for (const { id } of READY) { expect(HABITS[id]?.length ?? 0, `${id} needs acts in src/valley/habits.ts`).toBeGreaterThanOrEqual(2); expect(MOUTH[id], `${id} needs its mouth in MOUTH`).toBeDefined(); }
  const own = Object.values(HABITS).map((h) => h[0].name); expect(new Set(own).size).toBe(own.length);
  for (const [k, hs] of Object.entries(HABITS)) { for (const [o, all] of Object.entries(HABITS)) if (o !== k) expect(all.map((h) => h.name), `${o} also does what ${k} is known for`).not.toContain(hs[0].name); expect(new Set(hs.map((h) => h.name)).size).toBe(hs.length); }
  expect(new Set(Object.values(HABITS).map((h) => h.map((x) => x.name).sort().join())).size).toBe(own.length);
});

it('every act can really happen: one at the water has a way there, and one for two has a second animal', () => {
  for (const [kind, hs] of Object.entries(HABITS)) for (const h of hs) {
    if (h.water) expect(kind === 'tanystropheus' || VISITS.some((v) => ROUTES[v.route].kind === kind), `${kind} "${h.name}" needs a visit in VISITS, world.ts`).toBe(true);
    if (h.pair) expect(homesFor((k) => (k === kind ? 99 : 0)).length, `${kind} "${h.name}" needs two of them`).toBeGreaterThan(1);
  }
});

describe.each(READY.map((r) => r.id))('%s', (kind) => {
  it.each((HABITS[kind] ?? []).map((h) => [h.name, h] as const))('%s: no joint jumps, no planted foot slides, nothing sinks into the ground, and it ends as it began', (_, h) => {
    const swims = depth(kind) !== 0 || h.go !== undefined, wet = h.water || kind === 'tanystropheus';
    for (const side of [1, -1]) {
      const r = rehearse(kind, h, side); expect(r.jolt, r.joint).toBeLessThan(0.2); expect(r.back).toBeLessThan(1e-3); expect(r.slide).toBeLessThan(0.025); if (!swims && !wet) expect(r.low, r.lowest).toBeGreaterThan(-0.06);
      if (!h.act(3, { side, toward: 0, water: -0.28, v: 0, first: true }).mouth || wet) continue; // head to the ground: it gets there, and does not go through
      expect(r.mouth).toBeLessThan(0.75); expect(r.mouth).toBeGreaterThan(-0.15);
    }
  });
});

it('nobody starts anything in the first seconds: with "reduce motion" on, the valley stands still after three', () => {
  for (const { id } of READY) { const h = herdOf(id), homes = homesFor((k) => (k === id ? 99 : 0)); while (h.time < 14) { h.step(1 / 30); for (const [i, m] of h.members.entries()) expect(m.doing.now ?? (homes[i].afloat === undefined ? m.doing.trip : undefined) ?? m.doing.game, id).toBeUndefined(); } }
}, 600_000);

it.each(READY.map((r) => r.id))('%s: the one the camera follows soon does what only its kind does', (kind) => {
  const h = herdOf(kind), own = HABITS[kind][0], m = [...h.members].reverse().find((x) => !own.water || x.route < 0 || VISITS.some((v) => v.route === x.route))!; while (h.time < 20) h.step(1 / 60); h.watch(m); let done = false;
  while (h.time < 400 && !done) { h.step(1 / 60); done = m.doing.now?.habit === own; for (const v of [m.walker.x, m.walker.z, m.walker.air, ...m.walker.q[0]]) if (!Number.isFinite(v)) throw new Error(`${kind} is nowhere at ${h.time}`); }
  expect(done).toBe(true);
}, 600_000);

const drinkers = [...new Set(VISITS.map((v) => ROUTES[v.route].kind))];
it.each(drinkers)('%s goes to the water and comes back to its place, on the ground all the way', (kind) => {
  const h = herdOf(kind), floats = lifeOf(kind).floats; let trips = 0, lowest = 9, off = 0, deep = 0, gone: Member | undefined, sunk = 0;
  while (h.time < 560 && trips < 2) {
    h.step(1 / 60); if (gone && !gone.doing.trip) { trips++; expect(astray(gone)).toBeLessThan(2.5); gone = undefined; } const m = gone ?? h.members.find((x) => x.doing.trip); gone = m; if (!m) continue; const w = m.walker;
    off = Math.max(off, astray(m)); deep = Math.min(deep, w.base); if (m.doing.now) lowest = Math.min(lowest, mouth(m)); const here = height(w.x, w.z); sunk = Math.max(sunk, Math.abs(w.base - Math.max(here, WATER - (floats?.draught ?? 9))));
  }
  expect(trips).toBeGreaterThan(0); expect(off).toBeLessThan(2.6); expect(sunk).toBeLessThan(0.35);
  if (floats) expect(deep).toBeLessThan(WATER - floats.draught + 0.08); // afloat
  else { expect(lowest).toBeLessThan(WATER + 0.03); expect(lowest).toBeGreaterThan(WATER - 0.8); }
}, 600_000);

it.each(['ichthyosaurus', 'metriorhynchus', 'mosasaurus'])('%s comes right out of the water and goes back in', (kind) => {
  const own = HABITS[kind][0], r = rehearse(kind, own), surface = WATER - depth(kind); expect(r.top).toBeGreaterThan(surface + 0.8); expect(r.up).toBeGreaterThan(-depth(kind) + WATER);
});

it.each([['velociraptor'], ['sinosauropteryx']])('two %s play face to face, close but never through each other', (kind) => {
  const h = herdOf(kind), [a, b] = h.members; h.green = plants(); let games = 0, near = 9, on = false;
  while (h.time < 400) { h.step(1 / 30); const now = a.doing.game?.at === 'play'; if (now && !on) { games++; expect(Math.cos(a.walker.h - b.walker.h)).toBeLessThan(-0.85); } on = now; if (now) { const at = (m: Member): V[] => [0, 1, 2, 3].map((i) => m.walker.toWorld(m.walker.wp[i])); for (const p of at(a)) for (const q of at(b)) near = Math.min(near, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])); } }
  expect(games).toBeGreaterThan(1); expect(near).toBeGreaterThan(kind === 'velociraptor' ? 0.4 : 0.2);
}, 600_000);
