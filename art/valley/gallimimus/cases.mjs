// Movement cases for the bend test and slide measurements, played by shared/dump.mjs
import { Walker } from '../../../src/valley/walk.ts';
import { GALLIMIMUS as G } from '../../../src/valley/gaits.ts';
export const CASES = {
  walk: [11, () => ({ speed: 1.25, turn: 0 })], slow: [12, () => ({ speed: 0.6, turn: 0 })],
  turn: [15, (t) => ({ speed: 1.1, turn: t < 7.5 ? 0.24 : -0.24 })], spot: [12, () => ({ speed: 0, turn: 0.26 })],
  bend: [8, (t) => ({ speed: 1.45, turn: 0, lookYaw: Math.sin(t * 2.2) * 1.2, lookPitch: Math.sin(t * 1.7) * 0.5, jaw: t % 2 < 1 ? 0.2 : -0.02 })], // past anything the walk does
  blink: [0.4, () => ({ speed: 0, turn: 0 })],
  stop: [15, (t) => ({ speed: t < 5 ? 1.25 : t < 10 ? 0 : 1.25, turn: 0 })], idle: [12, () => ({ speed: 0, turn: 0 })],
};
export const make = (joints) => new Walker(joints, 1, G);
export { after } from '../baryonyx/cases.mjs';
