// Movement cases for the bend test and slide measurements, played by shared/dump.mjs
import { Walker4 } from '../../../src/valley/walk4.ts';
import { IGUANODON } from '../../../src/valley/gaits.ts';
import { cases } from '../shared/cases4.mjs';
export const CASES = cases(1.0, 0.17);
export const make = (joints) => new Walker4(joints, 1, IGUANODON);
export { after } from '../shared/cases4.mjs';
