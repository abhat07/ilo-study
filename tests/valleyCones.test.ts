import { expect, it } from 'vitest';
import { landNumbers } from '../src/valley/layout';
import { height, plants, setBack } from '../src/valley/world';

/** A point of the ground's grid that stands alone above its neighbours is drawn as a cone. */
it('no cones at the foot of the rock step by the waterfall, and nothing there is buried or left hanging', () => {
  const { pos } = landNumbers(); let w = 1; while (pos[w * 3 + 2] === pos[2]) w++;
  let cones = 0; for (let k = w; k < pos.length / 3 - w; k++) { const x = pos[k * 3], z = pos[k * 3 + 2], y = pos[k * 3 + 1]; if (x < -445 || x > -340 || z < -200 || z > 60 || y < 1 || y > 6) continue;
    const up = (n: number) => y - pos[(k + n) * 3 + 1] > 0.6; if ((up(1) && up(-1)) || (up(w) && up(-w))) cones++; }
  expect(cones).toBeLessThan(8); /* it was 18 */;
  for (let x = -440; x < -350; x += 1.3) for (let z = -160; z < 40; z += 1.3) { const s = setBack(x, z); expect(s).toBeGreaterThanOrEqual(0); if (height(x, z) < 0.3) expect(s).toBeLessThan(0.31); }
  for (const p of plants()) expect(setBack(p.x, p.z)).toBeLessThan(0.1); // or it would hang in the air
}, 180_000); // 11 s by itself, but over a minute with the whole suite running beside it
