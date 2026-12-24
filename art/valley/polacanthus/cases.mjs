// Movement cases for the bend test and slide measurements, played by shared/dump.mjs
import { Walker4 } from '../../../src/valley/walk4.ts';
import { POLACANTHUS } from '../../../src/valley/gaits.ts';
import { cases } from '../shared/cases4.mjs';
export const CASES = cases(0.6, 0.25);
export const make = (joints) => new Walker4(joints, 1, POLACANTHUS);
export { after } from '../shared/cases4.mjs';
