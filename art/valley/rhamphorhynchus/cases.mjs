// Movement cases for the bend test, played by shared/dump.mjs.
import { Flyer, RHAMPHORHYNCHUS } from '../../../src/valley/fly.ts';
const V = 5.5, T = 0.55;
export const CASES = {
  walk: [12, () => ({ speed: V, turn: 0 })], turn: [12, (t) => ({ speed: V, turn: t < 6 ? T : -T })],
  look: [8, (t) => ({ speed: V, turn: 0, lookYaw: Math.sin(t) * 0.6, lookPitch: Math.cos(t) * 0.25, jaw: t % 4 > 2 ? 0.3 : 0 })], blink: [8, () => ({ speed: V, turn: 0 })],
};
export const make = (joints) => new Flyer(joints, 1, undefined, RHAMPHORHYNCHUS);
export const after = (w) => { w.wp.forEach((p) => { p[1] += 4; }); }; // in the air: clear of the render's floor
