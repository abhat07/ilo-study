import { expect, it } from 'vitest';
import { homesFor } from '../src/valley/herd';
import { standabout } from './helpers/valleyRoutes';

it.each(['parasaurolophus', 'diplodocus', 'styracosaurus', 'gallimimus', 'psittacosaurus'])('the %s herd walks for ten minutes without touching water, plants, slopes or each other, and no foot slides', (kind) => {
  const w = standabout(homesFor((k) => (k === kind ? 99 : 0)), 600); console.info(kind, JSON.stringify(w));
  expect(w.water).toBeGreaterThan(1); expect(w.uneven).toBeLessThan(0.01); expect(w.plant).toBeGreaterThan(0.2); expect(w.animal).toBeGreaterThan(kind === 'psittacosaurus' ? 0.9 : 1); /* it is only 1.7 m long */ expect(w.stray).toBeLessThan(1.5); expect(w.walked).toBeGreaterThan(60); expect(w.slide).toBeLessThan(0.01);
}, 600_000);
