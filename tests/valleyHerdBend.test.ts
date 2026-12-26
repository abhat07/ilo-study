import { expect, it } from 'vitest';
import { homesFor } from '../src/valley/herd';
import { walkabout } from './helpers/valleyRoutes';

it('the Triceratops herd, both Baryonyx and both Dimetrodon share the bend for ten minutes: nothing walks through water, plants, slopes or another animal', () => {
  const homes = homesFor((k) => (['triceratops', 'baryonyx', 'dimetrodon'].includes(k) ? 99 : 0)), w = walkabout(homes.length, 600, homes); console.info(JSON.stringify(w));
  expect(w.water).toBeGreaterThan(3); expect(w.uneven).toBeLessThan(0.01); expect(w.plant).toBeGreaterThan(0.3); expect(w.animal).toBeGreaterThan(1.8);
  expect(w.reach).toBeLessThan(0.002); expect(w.slide).toBeLessThan(0.01); expect(w.stray).toBeLessThan(1); expect(w.walked).toBeGreaterThan(60);
}, 600_000);
