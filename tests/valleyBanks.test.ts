import { expect, it } from 'vitest';
import { bank, BANKS } from '../src/valley/banks';
import { height } from '../src/valley/world';

it('low cloud stays in front of the rock, which would cut a hard edge across it, and below the peaks', () => {
  for (const b of BANKS) for (const p of bank(b)) { expect(p.y).toBeGreaterThan(height(p.x, p.z) + 2); expect(p.y).toBeLessThan(95); }
});
