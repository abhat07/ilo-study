// Movement cases for the bend test and slide measurements, played by shared/dump.mjs
import { Walker4 } from '../../../src/valley/walk4.ts';
import { DIPLODOCUS } from '../../../src/valley/gaits.ts';
import { cases } from '../shared/cases4.mjs';
export const CASES = cases(1.1, 0.06, 1.5);
export const make = (joints) => new Walker4(joints, 1, DIPLODOCUS);
export { after } from '../shared/cases4.mjs';
