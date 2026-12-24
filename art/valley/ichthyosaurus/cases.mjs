// Movement cases for the bend test, played by shared/dump.mjs.
import { ICHTHYOSAURUS, Swimmer } from '../../../src/valley/swim.ts';
const V = 1.4, T = 0.3;
export const CASES = {
  walk: [12, () => ({ speed: V, turn: 0 })], turn: [20, (t) => ({ speed: V * 0.9, turn: t < 10 ? T : -T })],
  bend: [14, (t) => ({ speed: V, turn: T, lookYaw: 0.4, lookPitch: Math.sin(t) * 0.12, jaw: t % 2 < 1 ? 0.2 : 0 })],
};
export const make = (joints) => new Swimmer(joints, 1, ICHTHYOSAURUS);
export const after = (w) => w.wp.forEach((p) => { p[1] += 4; }); // clear of the render's floor
