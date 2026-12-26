import { expect, it } from 'vitest';
import * as bend from '../src/valley/river';
import { height, leave, limits, plants, REACH, spot, STOPS, toHerds } from '../src/valley/world';

/** Rounded to a micron: the browser and Node differ in the last digits of sine. */
const print = async (p: bend.Plant[]) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(p.map((q) => [q.kind, ...[q.x, q.y, q.z, q.size, q.turn, q.look].map((v) => v.toFixed(6))])))))].map((b) => b.toString(16).padStart(2, '0')).join('');
it('the approved bend is untouched: same 16,366 plants, and the valley uses its own land and plants wherever its camera can see, less the few on the herd\'s way', async () => {
  expect(bend.plants().length).toBe(16366); expect(await print(bend.plants())).toBe('4d8e2c3e825e910cf3d9e70f70463c52bc4313a62726aee56ebe4c11cc657cdb');
  const seen = (p: bend.Plant) => leave(p.x, p.z) === 0; const whole = bend.plants().filter(seen), kept = whole.filter((p) => toHerds(p.x, p.z) > REACH[p.kind] * p.size + 0.9);
  expect(await print(plants().filter(seen))).toBe(await print(kept)); expect(whole.length - kept.length).toBeLessThan(1700); expect(whole.filter((p) => !kept.includes(p)).every((p) => ['fern', 'cycad', 'horsetail'].includes(p.kind))).toBe(true);
  for (let x = -100; x <= 90; x += 7) for (let z = -150; z <= 75; z += 7) { expect(leave(x, z)).toBe(0); expect(height(x, z)).toBe(bend.height(x, z)); expect(spot(x, z).d).toBe(bend.shore(x, z).d); }
}, 600_000);
it('panning sideways never sticks or jumps, and every place on the list is inside the limits', () => {
  for (let x = -352; x < 742; x++) { const a = limits(x), b = limits(x + 1); expect(a.x).toBe(x); expect(a.z0).toBeLessThan(a.z1); expect(Math.abs(a.z0 - b.z0)).toBeLessThan(2.5); expect(Math.abs(a.z1 - b.z1)).toBeLessThan(2.5); }
  for (const s of STOPS) { const l = limits(s.x); expect(s.z).toBeGreaterThanOrEqual(l.z0); expect(s.z).toBeLessThanOrEqual(l.z1); expect(s.far).toBeLessThanOrEqual(l.far); }
});
