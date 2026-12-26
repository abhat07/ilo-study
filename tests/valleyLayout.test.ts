import { expect, it } from 'vitest';
import { packPlants, unpackPlants } from '../src/valley/layout';
import { plants } from '../src/valley/world';

it('plants come back from the worker exactly as they were worked out', () => {
  const all = plants();
  expect(all.length).toBe(91619);
  expect(JSON.stringify(unpackPlants(packPlants(all)))).toBe(JSON.stringify(all));
}, 600_000);
