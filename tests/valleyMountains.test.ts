import { expect, it } from 'vitest';
import { height, sea } from '../src/valley/world';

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
