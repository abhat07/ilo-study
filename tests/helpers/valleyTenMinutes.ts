import { expect, it } from 'vitest';
import { walkabout } from './valleyRoutes';

export const tenMinutes = (count: number) => it(`${count} animals for ten minutes: nothing walks through water, plants, slopes or another animal`, () => {
  const w = walkabout(count, 600); console.info(count, JSON.stringify(w));
  expect(w.water).toBeGreaterThan(3); expect(w.uneven).toBeLessThan(0.01); expect(w.plant).toBeGreaterThan(0.3); expect(w.animal).toBeGreaterThan(1.8); // half a body width each
  expect(w.reach).toBeLessThan(0.002); expect(w.slide).toBeLessThan(0.01); expect(w.stray).toBeLessThan(1); expect(w.walked).toBeGreaterThan(60);
}, 600_000); // about 90 s when the Mac is idle; a slow GitHub machine takes far longer
