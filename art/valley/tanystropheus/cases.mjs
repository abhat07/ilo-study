// Movement cases for the bend test and foot measurements, played by shared/dump.mjs. It only stands: `slope` puts it on a bank like the lagoon's.
import { Stander } from '../../../src/valley/stand.ts';
let bank = false;
const slope = () => ({ speed: 0, turn: 0 });
export const CASES = {
  idle: [12, () => ({ speed: 0, turn: 0 })], blink: [0.4, () => ({ speed: 0, turn: 0 })],
  bend: [8, (t) => ({ speed: 0, turn: 0, lookYaw: Math.sin(t * 1.6) * 1.5, lookPitch: Math.sin(t * 1.1) * 0.5, jaw: t % 2 < 1 ? 0.25 : -0.03 })], // past anything it does in the world
  slope: [12, (t) => ({ ...slope(), lookYaw: Math.sin(t) * 0.5 })],
};
if (process.argv.includes('slope')) bank = true;
export const make = (joints) => new Stander(joints, 1, bank ? (x, z) => -0.075 * x - 0.02 * z : undefined);
export { after } from '../baryonyx/cases.mjs';
