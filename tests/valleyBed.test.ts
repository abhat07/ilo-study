import { expect, it } from 'vitest';
import { BED, bedNumbers, dip, PARTS, within } from '../src/valley/bed';
import { DOWN, RISEN, sprigs, trodden } from '../src/valley/low';
import { height, spot, toAnimals, toHerds, WATER } from '../src/valley/world';

const bed = bedNumbers(), at = (x: number, z: number) => bed.subarray(((z - BED.z) * BED.w + x - BED.x) * PARTS);
it('low plants cover most of the bend, grow where animals tread, and never in the river', () => {
  let ground = 0, grown = 0, trail = 0, onTrail = 0;
  for (let z = -40; z <= 60; z += 2) for (let x = -70; x <= 60; x += 2) { const s = spot(x, z), cover = at(x, z)[0]; if (s.d < 0) { expect(cover).toBe(0); continue; } if (s.d < 6) continue; ground++; grown += +(cover > 0.35); if (Math.min(toAnimals(x, z), toHerds(x, z)) < 0) { trail++; onTrail += +(cover > 0.35); } }
  expect(grown / ground).toBeGreaterThan(0.6); expect(grown / ground).toBeLessThan(0.95); // a river bank, not a lawn
  expect(onTrail / trail).toBeGreaterThan(0.5); // no bare ring round the animals
});
it('the ground is only drawn lower where nothing treads, and stays above the river', () => {
  for (let z = -40; z <= 60; z += 1.5) for (let x = -70; x <= 60; x += 1.5) { const s = spot(x, z), low = dip(x, z, s); if (low < 0.01) continue; expect(Math.min(toAnimals(x, z), toHerds(x, z))).toBeGreaterThan(0.6); expect(height(x, z, s) - low).toBeGreaterThan(WATER + 0.05); }
});
it('a square grows the same plants every time, and nothing outside River bend', () => {
  expect(sprigs(bed, -2, 1)).toEqual(sprigs(bed, -2, 1)); expect(sprigs(bed, -2, 1).length).toBeGreaterThan(40);
  for (const s of sprigs(bed, 15, 1)) expect(within(s.x, s.z)).toBeGreaterThan(0);
});
it('trodden plants stay down, then rise again', () => { expect(trodden(0)).toBe(1); expect(trodden(DOWN)).toBe(1); expect(trodden((DOWN + RISEN) / 2)).toBeCloseTo(0.5); expect(trodden(RISEN)).toBe(0); });
