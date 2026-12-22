// Movement cases for the bend test and slide measurements, played by shared/dump.mjs
import { Walker4 } from '../../../src/valley/walk4.ts';
export const CASES = {
  walk: [12, () => ({ speed: 1, turn: 0 })], slow: [12, () => ({ speed: 0.5, turn: 0 })],
  turn: [16, (t) => ({ speed: 0.9, turn: t < 8 ? 0.18 : -0.18 })], spot: [12, (t) => ({ speed: 0, turn: t < 9 ? 0.2 : 0 })],
  stop: [16, (t) => ({ speed: t < 5 ? 1 : t < 10.5 ? 0 : 1, turn: 0 })], idle: [12, () => ({ speed: 0, turn: 0 })],
  look: [16, (t) => ({ speed: t < 8 ? 1 : 0.9, turn: t < 8 ? 0 : 0.18, lookYaw: Math.sin(t * 0.9) * 0.55, lookPitch: Math.sin(t * 0.63) * 0.28, jaw: t % 4 > 3 ? 0.2 : 0 })], // the frill's hardest test
  blink: [0.4, () => ({ speed: 0, turn: 0 })],
};
export const make = (joints) => new Walker4(joints, 1);
/** Extra pose changes after each step. */
export function after(w, name, t, i) { if (name === 'blink') { w.blink = 0.3 * (1 - (i % 13) / 24); w.pose({ speed: 0, turn: 0 }); } }
