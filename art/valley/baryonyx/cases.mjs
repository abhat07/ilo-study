// Movement cases for the bend test and slide measurements, played by shared/dump.mjs
import { Walker, GAIT } from '../../../src/valley/walk.ts';
export const CASES = {
  walk: [9, () => ({ speed: 1.3, turn: 0 })], slow: [9, () => ({ speed: 0.6, turn: 0 })],
  turn: [12, (t) => ({ speed: 1.1, turn: t < 6 ? 0.35 : -0.35 })], spot: [9, () => ({ speed: 0, turn: 0.4 })],
  bend: [6.5, (t) => ({ speed: 1.5, turn: 0, lookYaw: Math.sin(t * 2.6) * 1.25, lookPitch: Math.sin(t * 1.9) * 0.5, jaw: t % 2 < 1 ? 0.3 : -0.03 })], // past anything the walk does
  blink: [0.4, () => ({ speed: 0, turn: 0 })],
  stop: [14, (t) => ({ speed: t < 5 ? 1.3 : t < 9.5 ? 0 : 1.3, turn: 0 })], idle: [12, () => ({ speed: 0, turn: 0 })],
};
const HARD = { ...GAIT, speed: 1.5, stride: 2.36, crouch: 0.06, track: 0.1, yaw: GAIT.yaw * 1.3, roll: GAIT.roll * 1.5 };
export const make = (joints, name) => new Walker(joints, 1, name === 'bend' ? HARD : GAIT);
/** Extra pose changes after each step. */
export function after(w, name, t, i) {
  if (name === 'blink') { w.blink = 0.26 * (1 - (i % 13) / 24); w.pose({ speed: 0, turn: 0 }); }
  if (name === 'bend') { const a = Math.sin(t * 2.1) * 0.075; for (let k = 1; k < 11; k++) { const n = w.names['tail' + k], q = w.q[n], c = Math.cos(a), s = Math.sin(a); w.q[n] = [q[0] * c + q[2] * s, q[1] * c + q[3] * s, q[2] * c - q[0] * s, q[3] * c - q[1] * s]; } w.fk(); }
}
