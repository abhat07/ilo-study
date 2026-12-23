import { expect, it } from 'vitest';
import { PLACES } from '../src/valley/world';
import { standabout } from './helpers/valleyRoutes';

it('the new animals and the stand-ins for the rest fit the map for ten minutes, the 25 m Diplodocus included, and no foot slides', () => {
  const w = standabout(PLACES.slice(10), 600); console.info(JSON.stringify(w));
  expect(w.water).toBeGreaterThan(1); expect(w.uneven).toBeLessThan(0.01); expect(w.plant).toBeGreaterThan(0.2); expect(w.animal).toBeGreaterThan(1); expect(w.stray).toBeLessThan(1.5); expect(w.bed).toBeGreaterThan(2); expect(w.air).toBeGreaterThan(8); expect(w.walked).toBeGreaterThan(60); expect(w.slide).toBeLessThan(0.01);
}, 300000); // about 50 s on an M4; the deploy machine is slower
