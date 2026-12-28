import { expect } from 'vitest';
import { Herd, homesFor, numbered, type Member } from '../../src/valley/herd';
import { LIFE } from '../../src/valley/life';
import { plants, ROUTES } from '../../src/valley/world';
import { moverOf } from './valleyActs';
import { Meter } from './valleyBusy';

export type Homes = ReturnType<typeof homesFor>;
const east = (p: Homes[number]) => (LIFE[p.kind].home[0] === 'plain' ? 300 : typeof p.at === 'number' ? ROUTES[p.route ?? 0].x : p.at[0]);
/** Everyone whose home lies between these two, from west to east: the forest, the bend, the plain (with those from there who walk the open south) and the coast. */
export const AREAS: Record<string, readonly number[]> = { forest: [-9999, -100], bend: [-100, 100], plain: [100, 500], coast: [500, 9999] };
export const living = (area: string, homes: Homes = homesFor(() => 99)) => homes.filter((p) => east(p) >= AREAS[area][0] && east(p) < AREAS[area][1]);
export const first = (n: number) => numbered().slice(0, n);
export function valley(homes: Homes, night = 0) { const h = new Herd(homes.length, (kind, seed) => moverOf(kind, seed), homes); h.green = plants(); h.night = night; return h; }
/** Lives eight minutes, after the first half minute, and says what could be seen of it. `each` is called twice a second. */
export function lively(h: Herd, minutes = 8, each?: () => void) {
  while (h.time < 30) h.step(1 / 60); const meter = new Meter(h); let asleep = 0, n = 0, alike = 0, groups = 0; const all = new Map<string, Member[]>(); for (const m of h.members) if (m.route >= 0) all.set(`${m.kind} ${m.route}`, [...(all.get(`${m.kind} ${m.route}`) ?? []), m]); let nobody = '', stuck = 0; const at = h.members.map((m) => [m.walker.x, m.walker.z, h.time]);
  for (let i = 0; i < minutes * 3600; i++) {
    h.step(1 / 60); if (i % 30) continue; meter.sample(0.5); each?.(); n++; h.members.forEach((m, k) => { if (m.route < 0) return; const a = at[k]; if (Math.hypot(m.walker.x - a[0], m.walker.z - a[1]) > 4) { a[0] = m.walker.x; a[1] = m.walker.z; a[2] = h.time; } else stuck = Math.max(stuck, h.time - a[2]); }); asleep += h.members.filter((m) => m.doing.rest).length / h.members.length;
    for (const [name, g] of all) if (g.length > 2) { groups++; if (new Set(g.map((m) => Meter.what(m) ?? m.mood)).size < 2) alike++; if (g.every((m) => m.doing.rest)) nobody = `${name} at ${h.time | 0} s`; }
  }
  const out = [...meter.kinds()].map(([kind, o]) => ({ kind, ...o })); console.info(JSON.stringify(out.map((o) => [o.kind, +(100 * o.busy).toFixed(0), +o.dull.toFixed(0), o.things, +(100 * o.most).toFixed(0)])));
  return { out, asleep: asleep / n, alike: groups ? alike / groups : 0, nobody, /** longest anyone with a loop stayed in one place */ stuck, meter };
}
/** What "lively" means, for every kind. */
export function hold(r: ReturnType<typeof lively>) {
  expect(r.stuck).toBeLessThan(150);
  expect(r.out.filter((o) => o.busy < 0.8).map((o) => `${o.kind} is visibly busy only ${(100 * o.busy).toFixed(0)}% of the time`)).toEqual([]);
  expect(r.out.filter((o) => o.dull > 10).map((o) => `${o.kind} stands idle for ${o.dull.toFixed(0)} s at ${o.dullAt | 0} s`)).toEqual([]);
  expect(r.out.filter((o) => o.things < 4 || o.most > 0.6).map((o) => `${o.kind} does ${o.things} things, ${(100 * o.most).toFixed(0)}% of the time ${o.top}`)).toEqual([]);
}
