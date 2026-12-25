// Movement cases for the bend test and slide measurements, played by shared/dump.mjs
import { Walker } from '../../../src/valley/walk.ts';
import { SINOSAUROPTERYX as G } from '../../../src/valley/gaits.ts';
export const CASES = {
  walk: [9, () => ({ speed: 0.55, turn: 0 })], slow: [12, () => ({ speed: 0.3, turn: 0 })],
  turn: [16, (t) => ({ speed: 0.5, turn: t < 8 ? 0.45 : -0.45 })], spot: [14, () => ({ speed: 0, turn: 0.45 })],
  bend: [8, (t) => ({ speed: 0.65, turn: 0, lookYaw: Math.sin(t * 2.2) * 1.2, lookPitch: Math.sin(t * 1.7) * 0.5, jaw: t % 2 < 1 ? 0.25 : -0.02 })], // past anything the walk does
  blink: [0.4, () => ({ speed: 0, turn: 0 })],
  stop: [18, (t) => ({ speed: t < 6 ? 0.55 : t < 12 ? 0 : 0.55, turn: 0 })], idle: [12, () => ({ speed: 0, turn: 0 })],
};
export const make = (joints) => new Walker(joints, 1, G);
export { after } from '../baryonyx/cases.mjs';
