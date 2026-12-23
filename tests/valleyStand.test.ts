import { expect, it } from 'vitest';
import { FINISHED, height, PLACES, spot, WATER } from '../src/valley/world';
import { stander } from './helpers/valleyRoutes';

it('the Tanystropheus never moves its feet, stands on the bank at the lagoon, and keeps its head up over the water', () => {
  const [x, z, h] = PLACES.find((p) => p.kind === 'tanystropheus')!.at as [number, number, number], w = stander(1, height), look = FINISHED.tanystropheus; w.place(x, z, h);
  const feet = ['toesL', 'fingersL', 'toesR', 'fingersR'].map((n) => w.names[n]), first = feet.map(() => [0, 0, 0]);
  for (let i = 0; i < 60 * 60; i++) {
    const t = i / 60; w.step(1 / 60, { speed: 1, turn: 0.3, lookYaw: Math.sin(t * 0.7) * look.yaw, lookPitch: Math.sin(t * 0.43) * look.pitch, jaw: look.jaw }); // told to walk, it stays
    expect(w.over).toBeLessThan(0.002); expect(w.wp.flat().concat(w.wq.flat()).every(Number.isFinite)).toBe(true);
    feet.forEach((k, n) => {
      const p = w.toWorld(w.wp[k]); if (!i) { first[n] = p; expect(spot(p[0], p[2]).d).toBeGreaterThan(0.2); expect(p[1] - height(p[0], p[2])).toBeCloseTo(w.joints[k].pos[1], 2); } // dry, and the sole on the sand
      expect(Math.hypot(p[0] - first[n][0], p[1] - first[n][1], p[2] - first[n][2])).toBeLessThan(0.001);
    });
    const head = w.toWorld(w.wp[w.names.head]); expect(spot(head[0], head[2]).d).toBeLessThan(-0.8); expect(head[1] - WATER).toBeGreaterThan(0.35);
  }
});
