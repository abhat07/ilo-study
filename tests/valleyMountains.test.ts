import { expect, it } from 'vitest';
import { landNumbers } from '../src/valley/layout';
import { height, mountain, sea } from '../src/valley/world';

/** Every 11.25 degrees from a coarse grid of the places the camera may be: the way out must meet ground above eye level, or open sea, before it is 170 m behind the foot of the mountains, where their crest is.
 * After 560 m the haze has closed the view, as it does along the valley's length, so nothing farther counts. */
it('mountains or open sea close the view whichever way the camera turns', () => {
  const open: string[] = [];
  for (let x = -400; x <= 760; x += 58) for (let z = -180; z <= 225; z += 45) {
    const eye = sea(x, z) < 0 ? 60 : 45; if (height(x, z) > eye) continue;
    for (let k = 0; k < 32; k++) {
      const a = (k * Math.PI) / 16, dx = Math.cos(a), dz = Math.sin(a); let shut = false, past = 0;
      for (let r = 8; r < 560 && past < 170 && !shut; r += 8) { const px = x + dx * r, pz = z + dz * r; past = Math.max(-566 - px, pz - 232, -626 - pz); shut = sea(px, pz) < -150 || height(px, pz) > eye; }
      if (!shut && past >= 170) open.push(`${x},${z} towards ${k * 11.25}`);
    }
  }
  expect(open).toEqual([]);
}, 60_000);

/** Trees on the mountains stand on the ground as it is drawn, behind the foot, and none on scree or a bare face. */
it('the mountains add nothing inside the valley, and their forest stands on them', () => {
  for (let x = -560; x <= 900; x += 20) for (let z = -620; z <= 230; z += 17) expect(mountain(x, z).y).toBe(0);
  const { woods, pos } = landNumbers(); expect(woods.length / 5).toBeGreaterThan(4000);
  let w = 1; while (pos[w * 3 + 2] === pos[2]) w++; const xs = Array.from({ length: w }, (_, i) => pos[i * 3]), zs = Array.from({ length: pos.length / 3 / w }, (_, j) => pos[j * w * 3 + 2]);
  for (let i = 0; i < woods.length; i += 5) {
    const [x, y, z] = woods.subarray(i, i + 3); if (!(x < -566 || z > 232 || z < -626) || sea(x, z) < 0) throw new Error(`outside the mountains at ${x}, ${z}`);
    const a = xs.filter((v) => v <= x).length - 1, b = zs.filter((v) => v <= z).length - 1, square = [0, 1, w, w + 1].map((n) => pos[(b * w + a + n) * 3 + 1]); // the drawn ground around it, with the trunk half a metre in
    if (y + 0.5 > Math.max(...square) + 0.01 || y + 0.5 < Math.min(...square) - 0.01) throw new Error(`off the ground at ${x}, ${z}: ${y} in ${square}`);
  }
}, 60_000);
