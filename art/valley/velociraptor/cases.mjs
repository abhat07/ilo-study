// Movement cases for the bend test and slide measurements, played by shared/dump.mjs
import { Walker } from '../../../src/valley/walk.ts';
import { VELOCIRAPTOR as G } from '../../../src/valley/gaits.ts';
export const CASES = {
  walk: [9, () => ({ speed: 1.2, turn: 0 })], slow: [9, () => ({ speed: 0.5, turn: 0 })],
  turn: [12, (t) => ({ speed: 1.0, turn: t < 6 ? 0.45 : -0.45 })], spot: [9, () => ({ speed: 0, turn: 0.45 })],
  bend: [6.5, (t) => ({ speed: 1.4, turn: 0, lookYaw: Math.sin(t * 2.6) * 1.25, lookPitch: Math.sin(t * 1.9) * 0.5, jaw: t % 2 < 1 ? 0.3 : -0.03 })], // past anything the walk does
  blink: [0.4, () => ({ speed: 0, turn: 0 })],
  stop: [14, (t) => ({ speed: t < 5 ? 1.2 : t < 9.5 ? 0 : 1.2, turn: 0 })], idle: [12, () => ({ speed: 0, turn: 0 })],
};
export const make = (joints) => new Walker(joints, 1, G);
export { after } from '../baryonyx/cases.mjs';
