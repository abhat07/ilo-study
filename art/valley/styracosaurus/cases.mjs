// Movement cases for the bend test and slide measurements, played by shared/dump.mjs
import { Walker4 } from '../../../src/valley/walk4.ts';
import { STYRACOSAURUS } from '../../../src/valley/gaits.ts';
import { cases } from '../shared/cases4.mjs';
export const CASES = cases(0.85, 0.16);
export const make = (joints) => new Walker4(joints, 1, STYRACOSAURUS);
export { after } from '../shared/cases4.mjs';
