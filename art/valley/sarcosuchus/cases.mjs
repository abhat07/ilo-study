// Movement cases for the bend test and slide measurements, played by shared/dump.mjs
import { Walker4 } from '../../../src/valley/walk4.ts';
import { SARCOSUCHUS } from '../../../src/valley/gaits.ts';
import { cases } from '../shared/cases4.mjs';
export const CASES = { ...cases(SARCOSUCHUS.speed, 0.14, 1.5), bend: [8, (t) => ({ speed: 0, turn: 0, lookYaw: Math.sin(t * 1.6) * 1.5, lookPitch: Math.sin(t * 1.1) * 0.5, jaw: t % 2 < 1 ? 0.25 : -0.03 })] };
export const make = (joints) => new Walker4(joints, 1, SARCOSUCHUS);
export { after } from '../shared/cases4.mjs';
