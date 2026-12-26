import { describe, expect, it } from 'vitest';
import { Herd, homesFor } from '../src/valley/herd';
import type { Joint } from '../src/valley/motion';
import { Walker4 } from '../src/valley/walk4';
import { ROUTES } from '../src/valley/world';
import joints4 from '../art/valley/triceratops/triceratops-walk-joints.json';
import { walkerOf } from './helpers/valleyRoutes';

const sizes: [string, number][] = [['triceratops', 2], ['triceratops', 3], ['triceratops', 6], ['parasaurolophus', 2], ['parasaurolophus', 5], ['diplodocus', 2], ['diplodocus', 3], ['styracosaurus', 2], ['styracosaurus', 4], ['gallimimus', 2], ['gallimimus', 5], ['psittacosaurus', 2], ['psittacosaurus', 3], ['psittacosaurus', 4]]; // the user has part of a herd for weeks
describe.each(sizes)('a herd of %s, %i strong', (kind, count) => {
  const small = kind === 'psittacosaurus'; // 1.7 m long: a narrower group on a tighter loop, in keeping with its size
  it('stays together, side by side and not in single file, stops and starts at different moments, and never gets stuck', () => {
    const herd = new Herd(99, (k, seed) => (k === 'triceratops' ? new Walker4(joints4 as Joint[], seed) : walkerOf(k as 'diplodocus', seed)), homesFor((k) => (k === kind ? count : 0))), all = herd.members.filter((m) => m.route === herd.members[0].route); herd.drama.off = true; // ordinary walking: a contest between two holds the herd for over a minute of these five
    expect(herd.members).toHaveLength(count); expect(count - all.length, 'graze by themselves').toBe(kind === 'triceratops' && count === 6 ? 2 : 0);
    let apart = 0, mixed = 0, idle = 0, longest = 0; const far = all.map(() => 0);
    for (let i = 0; i < 300 * 60; i++) {
      const was = all.map((m) => [m.walker.x, m.walker.z]); herd.step(1 / 60); all.forEach((m, k) => { far[k] += Math.hypot(m.walker.x - was[k][0], m.walker.z - was[k][1]); });
      for (const m of all) apart = Math.max(apart, all[0].s - m.back - m.s);
      const still = all.filter((m) => m.walker.speed < 0.05).length; if (still && still < all.length) mixed++; idle = still === all.length && !all.some((m) => m.doing.now || m.doing.rest) ? idle + 1 : 0; // a herd may stay a minute in one place as long as somebody is doing something there
      longest = Math.max(longest, idle);
    }
    expect(Math.max(...all.map((m) => m.lane!)) - Math.min(...all.map((m) => m.lane!))).toBeGreaterThan(small ? 2 : 4);
    expect(apart).toBeLessThan(18); expect(mixed / 60).toBeGreaterThan(8); expect(longest / 60).toBeLessThan(45); expect(Math.min(...far)).toBeGreaterThan(60);
    for (const m of all) expect(ROUTES[m.route].r - m.lane!, 'turns no tighter than it can').toBeGreaterThan(small ? 2 : 5);
  }, 600_000);
});
