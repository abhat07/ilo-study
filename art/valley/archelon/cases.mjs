// Movement cases for the bend test and flipper measurements, played by shared/dump.mjs.
import { Crawler } from '../../../src/valley/crawl.ts';
const V = 0.15;
export const CASES = {
  walk: [15, () => ({ speed: V, turn: 0 })], slow: [15, () => ({ speed: V / 2, turn: 0 })], turn: [18, (t) => ({ speed: V * 0.9, turn: t < 9 ? 0.05 : -0.05 })], stop: [18, (t) => ({ speed: t < 5 ? V : t < 11 ? 0 : V, turn: 0 })], idle: [12, () => ({ speed: 0, turn: 0 })],
  bend: [9, (t) => ({ speed: V * 1.3, turn: 0.05, lookYaw: Math.sin(t * 1.6) * 0.8, lookPitch: Math.sin(t * 1.1) * 0.4, jaw: t % 2 < 1 ? 0.3 : 0 })],
};
export const make = (joints) => new Crawler(joints, 1);
export const after = () => {};
