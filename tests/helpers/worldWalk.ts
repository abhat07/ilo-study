import { expect } from 'vitest';
import { homesFor } from '../../src/valley/herd';
import type { Place } from '../../src/valley/river';
import { ROUTES } from '../../src/valley/world';
import { standabout } from './valleyRoutes';

/** Ten minutes with everyone who lives between `from` and `to` metres along the valley, walking herds left out. The areas are too far apart for their animals to meet, so each has its own file and they run side by side: all in one took over 300 s on a slow deploy machine. */
export function worldWalk(from: number, to: number) {
  const at = (p: Place) => (typeof p.at === 'number' ? ROUTES[p.route!].x : p.at[0]);
  const all = homesFor((k) => (['baryonyx', 'triceratops', 'parasaurolophus', 'diplodocus', 'styracosaurus', 'gallimimus'].includes(k) ? 0 : 99)), homes = all.filter((p) => at(p) >= from && at(p) < to);
  expect(all.every((p) => Number.isFinite(at(p)))).toBe(true); expect(homes.length).toBeGreaterThan(0); // no one falls between the areas
  const w = standabout(homes, 600); console.info(`${homes.length} of ${all.length}`, JSON.stringify(w));
  expect(w.water).toBeGreaterThan(1); expect(w.uneven).toBeLessThan(0.01); expect(w.plant).toBeGreaterThan(0.2); expect(w.animal).toBeGreaterThan(0.9); /* the closest are the Psittacosaurus, 1.7 m long */ expect(w.stray).toBeLessThan(1.5); expect(w.bed).toBeGreaterThan(2); expect(w.shoal).toBeGreaterThan(0.8); expect(w.air).toBeGreaterThan(8); expect(w.low).toBeGreaterThan(2.2); expect(w.walked).toBeGreaterThan(60); expect(w.slide).toBeLessThan(0.01);
}
