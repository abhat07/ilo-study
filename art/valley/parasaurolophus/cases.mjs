// Movement cases for the bend test and slide measurements, played by shared/dump.mjs
import { Walker4 } from '../../../src/valley/walk4.ts';
import { PARASAUROLOPHUS } from '../../../src/valley/gaits.ts';
import { cases } from '../shared/cases4.mjs';
/** gap: every corner of how far it may look, held three seconds each, for crest.py */
const CORNERS = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]];
export const CASES = { ...cases(1.2, 0.18), gap: [24, (t) => { const [y, p] = CORNERS[Math.min(7, Math.floor(t / 3))]; return { speed: t < 12 ? 0 : 1.1, turn: t < 12 ? 0 : 0.18 * y, lookYaw: 2 * y, lookPitch: 0.6 * p }; }] };
export const make = (joints) => new Walker4(joints, 1, PARASAUROLOPHUS);
export { after } from '../shared/cases4.mjs';
