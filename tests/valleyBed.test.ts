import { Vector3 } from 'three';
import { expect, it } from 'vitest';
import { BED, bedNumbers, dip, PARTS, read, within } from '../src/valley/bed';
import { DOWN, Press, RISEN, sprigs, trodden, type Beast } from '../src/valley/low';
import { height, spot, toAnimals, toHerds, WATER } from '../src/valley/world';

const bed = bedNumbers(), at = (x: number, z: number) => bed.subarray(((z - BED.z) * BED.w + x - BED.x) * PARTS);
it('low plants cover most of the bend, grow where animals tread, and never in the river', () => {
  let ground = 0, grown = 0, trail = 0, onTrail = 0;
  for (let z = -40; z <= 60; z += 2) for (let x = -70; x <= 60; x += 2) { const s = spot(x, z), cover = at(x, z)[0]; if (s.d < 0) { expect(cover).toBe(0); continue; } if (s.d < 6) continue; ground++; grown += +(cover > 0.35); if (Math.min(toAnimals(x, z), toHerds(x, z)) < 0) { trail++; onTrail += +(cover > 0.35); } }
  expect(grown / ground).toBeGreaterThan(0.6); expect(grown / ground).toBeLessThan(0.95); // a river bank, not a lawn
  expect(onTrail / trail).toBeGreaterThan(0.5); // no bare ring round the animals
});
it('the ground is only drawn lower where nothing treads, and stays above the river', () => {
  for (let z = -40; z <= 60; z += 1.5) for (let x = -70; x <= 60; x += 1.5) { const s = spot(x, z), low = dip(x, z, s, read(bed, x, z)[5]); if (low < 0.01) continue; expect(Math.min(toAnimals(x, z), toHerds(x, z))).toBeGreaterThan(0.6); expect(height(x, z, s) - low).toBeGreaterThan(WATER + 0.05); }
});
it('a square grows the same plants every time, and nothing outside River bend', () => {
  expect(sprigs(bed, -2, 1)).toEqual(sprigs(bed, -2, 1)); expect(sprigs(bed, -2, 1).length).toBeGreaterThan(40);
  for (const s of sprigs(bed, 15, 1)) expect(within(s.x, s.z)).toBeGreaterThan(0);
});
it('a foot leaves its mark where it comes down, once, and the mark goes when the plants are up again', () => {
  const foot = { ball: [-20, 0, 10], yaw: 0, swing: true, age: 0, u: 0.5 }, beast = { kind: 'triceratops', y: 0, shade: [1.15, 5.6, 2.9, 1.05, 0.85], walker: { x: -20, z: 10, h: 0, air: 0, feet: [foot] } } as Beast, press = new Press(), eye = new Vector3(-20, 3, 20), way = new Vector3(0, 0, -1), step = (dt: number) => press.step(dt, [beast], eye, way);
  step(0.1); expect(press.marks.length).toBe(0); foot.swing = false; step(0.1); step(0.1); expect(press.marks.map((m) => [m.x, m.z])).toEqual([[-20, 10]]); for (let t = 0; t < RISEN + 1; t++) step(1); expect(press.marks.length).toBe(0);
  expect(press.share(-20, 10)).toBeGreaterThan(0.9); expect(press.share(100, 10)).toBe(0); press.dispose();
});
it('trodden plants stay down, then rise again', () => { expect(trodden(0)).toBe(1); expect(trodden(DOWN)).toBe(1); expect(trodden((DOWN + RISEN) / 2)).toBeCloseTo(0.5); expect(trodden(RISEN)).toBe(0); });
