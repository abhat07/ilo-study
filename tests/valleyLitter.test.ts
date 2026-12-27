import { expect, it } from 'vitest';
import { LIES, Strewn } from '../src/valley/litter';
import { plants, spot, toAnimals, toHerds, toNests } from '../src/valley/world';

it('what lies on the forest floor keeps off animal paths, nests and water, and is the same every time', () => {
  const a = new Strewn(plants()), b = new Strewn(plants()); let n = 0, stalks = 0;
  for (let i = -24; i < -14; i++) for (let j = -12; j < 3; j++) { const bits = a.cell(i, j); expect(b.cell(i, j)).toEqual(bits); for (const p of bits) { n++; const reach = LIES[p.kind].wide * p.size; expect(Math.min(toAnimals(p.x, p.z), toHerds(p.x, p.z), toNests(p.x, p.z))).toBeGreaterThan(reach); expect(spot(p.x, p.z).d).toBeGreaterThan(p.z > -62 && ['stalks', 'branch', 'fronds'].includes(p.kind) ? 0.14 : reach); /* those three also lie at the marsh's edge, their middle on land */ if (p.kind === 'stalks') stalks++; } }
  expect(stalks).toBeGreaterThan(50);
  expect(n).toBeGreaterThan(1000);
}, 600_000);
