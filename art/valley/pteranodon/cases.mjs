// Movement cases for the bend test, played by shared/dump.mjs.
import { Flyer } from '../../../src/valley/fly.ts';
const V = 7, T = 0.3;
export const CASES = {
  walk: [12, () => ({ speed: V, turn: 0 })], turn: [12, (t) => ({ speed: V, turn: t < 6 ? T : -T })],
  stand: [8, (t) => ({ speed: 0, turn: 0, lookYaw: Math.sin(t) * 0.6, jaw: t % 4 > 3 ? 0.25 : 0 })], fold: [8, (t) => ({ speed: t < 0.1 ? V : 0, turn: 0 })],
};
export const make = (joints) => new Flyer(joints, 1);
export const after = (w) => { if (w.fold < 1) w.wp.forEach((p) => { p[1] += 4 * (1 - w.fold); }); }; // in the air it is clear of the render's floor
