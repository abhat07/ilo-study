import { expect, it } from 'vitest';
import { landNumbers } from '../src/valley/layout';

it('damp and mossy patches at River bend have no straight, square sides', () => {
  const { pos, cover } = landNumbers(); let w = 1; while (pos[w * 3 + 2] === pos[2]) w++;
  for (const c of [2, 3]) { // of the places where a patch ends, how many of the edges run straight along the map: a fifth would, by chance
    let all = 0, square = 0; for (let k = w; k < pos.length / 3 - w; k++) { const x = pos[k * 3], z = pos[k * 3 + 2]; if (x < -75 || x > 65 || z < -70 || z > 50) continue; const gx = (cover[(k + 1) * 4 + c] - cover[(k - 1) * 4 + c]) / (pos[k * 3 + 3] - pos[k * 3 - 3]), gz = (cover[(k + w) * 4 + c] - cover[(k - w) * 4 + c]) / (pos[(k + w) * 3 + 2] - pos[(k - w) * 3 + 2]); if (Math.hypot(gx, gz) < 0.08) continue; all++; if (Math.abs(Math.sin(2 * Math.atan2(gz, gx))) < Math.sin(0.314)) square++; }
    expect(all).toBeGreaterThan(500); expect(square / all).toBeLessThan(0.275);
  }
}, 600_000);

it('every square of ground is drawn once, and never by a shader that leaves out something it shows', () => {
  const { pos, edge, kind, ground } = landNumbers(); let w = 1; while (pos[w * 3 + 2] === pos[2]) w++; let corners = 0, rock = 0, water = 0, plain = 0;
  for (const { index, sort } of ground) { corners += index.length; if (!sort) plain += index.length; for (const k of index) { if (!(sort & 1) && (kind[k * 4] > 0.01 || kind[k * 4 + 1] > 0.01 || pos[k * 3] < -566 || pos[k * 3 + 2] > 232 || pos[k * 3 + 2] < -626)) rock++; if (!(sort & 2) && (edge[k * 4] < 0 || kind[k * 4 + 2] !== 0)) water++; } }
  expect([rock, water]).toEqual([0, 0]); expect(corners).toBe((w - 1) * (pos.length / 3 / w - 1) * 6); expect(plain).toBeGreaterThan(0);
}, 600_000);
