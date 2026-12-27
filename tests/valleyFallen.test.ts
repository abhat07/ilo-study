import { expect, test } from 'vitest';
import { fallen, height, NESTS, ROUTES, beside, stones } from '../src/valley/world';

test('blocks fallen from the cliffs keep off paths, nests and the ground where animals stand, and none hangs on a face', () => {
  const all = fallen(); expect(all.length).toBeGreaterThan(120); expect(all.length).toBeLessThan(1200);
  const path = ROUTES.flatMap((R) => Array.from({ length: 400 }, (_, i) => beside(R, i, 0)));
  for (const s of all) {
    expect(s.size).toBeLessThan(0.9); expect(Math.abs(height(s.x, s.z))).toBeGreaterThan(0.004); expect(s.y - s.size * 0.1).toBeLessThan(0.71);
    for (const [x, z, r] of NESTS) expect(Math.hypot(s.x - x, s.z - z)).toBeGreaterThan(Math.min(r, s.size));
    for (const [x, z] of path) if (Math.hypot(s.x - x, s.z - z) < s.size + 0.5) throw new Error(`on a path at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`);
  }
  expect(fallen()).toEqual(all); expect(stones().some((s) => all.some((b) => b.x === s.x && b.z === s.z))).toBe(false);
});
