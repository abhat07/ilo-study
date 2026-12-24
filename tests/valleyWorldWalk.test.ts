import { expect, it } from 'vitest';
import { homesFor } from '../src/valley/herd';
import { standabout } from './helpers/valleyRoutes';

it('everyone beyond the bend who is not in a walking herd fits the map for ten minutes, and no foot slides', () => {
  const w = standabout(homesFor((k) => (['baryonyx', 'triceratops', 'parasaurolophus', 'diplodocus', 'styracosaurus', 'gallimimus'].includes(k) ? 0 : 99)), 600); console.info(JSON.stringify(w));
  expect(w.water).toBeGreaterThan(1); expect(w.uneven).toBeLessThan(0.01); expect(w.plant).toBeGreaterThan(0.2); expect(w.animal).toBeGreaterThan(1); expect(w.stray).toBeLessThan(1.5); expect(w.bed).toBeGreaterThan(2); expect(w.shoal).toBeGreaterThan(0.8); expect(w.air).toBeGreaterThan(8); expect(w.walked).toBeGreaterThan(60); expect(w.slide).toBeLessThan(0.01);
}, 300000); // about 50 s on an M4; the deploy machine is slower
