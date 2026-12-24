// Movement cases for the bend test and slide measurements, played by shared/dump.mjs
import { Walker } from '../../../src/valley/walk.ts';
import { CARCHARODONTOSAURUS as G } from '../../../src/valley/gaits.ts';
export const CASES = {
  walk: [12, () => ({ speed: 1.2, turn: 0 })], slow: [12, () => ({ speed: 0.6, turn: 0 })],
  turn: [18, (t) => ({ speed: 1.15, turn: t < 9 ? 0.11 : -0.11 })], spot: [14, () => ({ speed: 0, turn: 0.14 })],
  bend: [8, (t) => ({ speed: 1.35, turn: 0, lookYaw: Math.sin(t * 2.2) * 1.2, lookPitch: Math.sin(t * 1.7) * 0.5, jaw: t % 2 < 1 ? 0.3 : -0.03 })], // past anything the walk does
  blink: [0.4, () => ({ speed: 0, turn: 0 })],
  stop: [18, (t) => ({ speed: t < 6 ? 1.2 : t < 12 ? 0 : 1.2, turn: 0 })], idle: [12, () => ({ speed: 0, turn: 0 })],
};
export const make = (joints) => new Walker(joints, 1, G);
export { after } from '../baryonyx/cases.mjs';
