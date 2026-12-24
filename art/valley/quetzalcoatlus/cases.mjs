// Movement cases for the bend test and slide measurements, played by shared/dump.mjs
import { Stalker } from '../../../src/valley/stalk.ts';
import { QUETZALCOATLUS } from '../../../src/valley/gaits.ts';
import { cases } from '../shared/cases4.mjs';
export const CASES = cases(0.9, 0.14);
export const make = (joints) => new Stalker(joints, 1, QUETZALCOATLUS);
export { after } from '../shared/cases4.mjs';
