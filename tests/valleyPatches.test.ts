import { expect, it } from 'vitest';
import { landNumbers } from '../src/valley/layout';

it('damp and mossy patches at River bend have no straight, square sides', () => {
  const { pos, cover } = landNumbers(); let w = 1; while (pos[w * 3 + 2] === pos[2]) w++;
  for (const c of [2, 3]) { // of the places where a patch ends, how many of the edges run straight along the map: a fifth would, by chance
    let all = 0, square = 0; for (let k = w; k < pos.length / 3 - w; k++) { const x = pos[k * 3], z = pos[k * 3 + 2]; if (x < -75 || x > 65 || z < -70 || z > 50) continue; const gx = (cover[(k + 1) * 4 + c] - cover[(k - 1) * 4 + c]) / (pos[k * 3 + 3] - pos[k * 3 - 3]), gz = (cover[(k + w) * 4 + c] - cover[(k - w) * 4 + c]) / (pos[(k + w) * 3 + 2] - pos[(k - w) * 3 + 2]); if (Math.hypot(gx, gz) < 0.08) continue; all++; if (Math.abs(Math.sin(2 * Math.atan2(gz, gx))) < Math.sin(0.314)) square++; }
    expect(all).toBeGreaterThan(500); expect(square / all).toBeLessThan(0.275);
  }
}, 600_000);
