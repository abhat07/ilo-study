// The whole valley as plain numbers: forest, river bend, plain and coast, left to right. No drawing code, so tests can check it.
// The bend in river.ts is approved and frozen. Everything here gives the bend's own numbers where its camera can see, and blends to the new land outside that.
import { clamp, lerp, smooth } from './motion';
import * as bend from './river';
import { layered, noise, random, REACH, WATER, type P, type Place, type Plant } from './river';

const { abs, asin, atan2, cos, exp, floor, hypot, max, min, PI, sin } = Math;

/** 0 where the bend's camera can see (measured from its limits, on a wide screen), 1 on the new land. */
export function leave(x: number, z: number) {
  const back = max(0, -60 - z) * 0.12, left = 150 - 0.55 * z - 45 * exp(-(((z + 150) / 50) ** 2)), right = 134 - 0.55 * z; // nearer on the left where the old river stopped short
  return max(smooth(left, left + 34 + back, -x), smooth(right, right + 34 + back, x), smooth(95, 125, z));
}

// ---- water: chains of circles (x, z, radius) for the river, lagoon and marsh, and one line for the sea's edge
type Chain = [number, number, number][];
const curve = (p: Chain, steps = 14): Chain => { const out: Chain = []; for (let i = 1; i < p.length - 2; i++) for (let k = 0; k < steps; k++) { const t = k / steps, q = [0, 1, 2].map((n) => { const [a, b, c, d] = [p[i - 1][n], p[i][n], p[i + 1][n], p[i + 2][n]]; return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); }); out.push(q as [number, number, number]); } out.push(p[p.length - 2]); return out; };
/** Downstream: from the pool under the waterfall, round the back of the forest, past the bend, across the plain and into the sea. */
export const RIVER = curve([[-404, -140, 5], [-399, -131, 8], [-384, -120, 7], [-358, -124, 7.5], [-330, -144, 8.5], [-290, -164, 9.5], [-215, -150, 9.5], [-135, -108, 9.5], [-80, -66, 9.5], [-38, -39, 9.5], [-4, -33, 9.5], [26, -29, 9.5], [44, -13, 9.5], [48, 10, 9.5], [52, 32, 9.5], [70, 58, 9.5], [110, 84, 9.5], [168, 92, 9.5], [222, 64, 10], [270, 26, 10.5], [330, 8, 11], [395, 10, 11], [455, 22, 12], [512, 20, 14], [560, 4, 19], [612, -22, 26]]);
export const LAGOON = curve([[540, 12, 6], [566, 32, 5], [588, 52, 9], [622, 64, 16], [652, 66, 13], [676, 62, 5], [688, 60, 2]]);
export const MARSH: Chain[] = [curve([[-372, -8, 4], [-352, -14, 7], [-326, -4, 10], [-300, -12, 7], [-280, -2, 4], [-270, 6, 3]]), curve([[-268, -44, 3], [-256, -34, 6], [-240, -26, 8], [-226, -30, 4], [-215, -36, 3]])];
/** The sea lies to the left of this line, walking along it: down past the headland, over the river mouth, then along the beach. */
export const COAST: P[] = [[640, -1500], [610, -700], [585, -420], [606, -300], [570, -215], [592, -150], [578, -92], [556, -56], [548, -20], [566, 16], [596, 28], [650, 30], [710, 22], [770, 30], [850, 66], [980, 150], [1250, 330], [2200, 700]];

const CELL = 24; type Seg = [number, number, number, number, number, number, number]; // ends, two radii, metres downstream
const bins = (chains: Chain[]) => { const near = new Map<number, Seg[]>(), id = (i: number, j: number) => i * 4096 + j; for (const c of chains) { let run = 0; for (let i = 0; i < c.length - 1; i++) { const s: Seg = [c[i][0], c[i][1], c[i + 1][0], c[i + 1][1], c[i][2], c[i + 1][2], run]; run += hypot(s[2] - s[0], s[3] - s[1]); for (let a = floor((min(s[0], s[2]) - 60) / CELL); a <= (max(s[0], s[2]) + 60) / CELL; a++) for (let b = floor((min(s[1], s[3]) - 60) / CELL); b <= (max(s[1], s[3]) + 60) / CELL; b++) { const k = id(a, b); if (!near.has(k)) near.set(k, []); near.get(k)!.push(s); } } }
  /** Metres from the water's edge, up to about 45; the way it flows. */
  return (x: number, z: number) => { let d = 60, flow: P = [1, 0], along = 0; for (const [ax, az, bx, bz, r, q, run] of near.get(id(floor(x / CELL), floor(z / CELL))) ?? []) { const dx = bx - ax, dz = bz - az, n = dx * dx + dz * dz, t = clamp(((x - ax) * dx + (z - az) * dz) / n, 0, 1), e = hypot(x - ax - dx * t, z - az - dz * t) - lerp(r, q, t); if (e < d) { d = e; flow = [dx, dz]; along = run + t * Math.sqrt(n); } } return { d, flow, along }; }; };
const river = bins([RIVER]), still = bins([LAGOON, ...MARSH]);
/** Where plants hold the sand at the back of the beach, 0 to 1. */
export const dune = (x: number, z: number) => (z < 66 ? 0 : smooth(74, 104, z + (noise(x * 0.05, z * 0.05) - 0.5) * 34) * smooth(0.36, 0.52, layered(x * 0.06, z * 0.075) + (noise(x * 0.35, z * 0.35) - 0.5) * 0.12));
/** Metres from the sea's edge: negative at sea. */
export function sea(x: number, z: number) {
  if (x < 380) return 200; let best = Infinity, side = 1;
  for (let i = 0; i < COAST.length - 1; i++) { const [ax, az] = COAST[i], dx = COAST[i + 1][0] - ax, dz = COAST[i + 1][1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1), d = hypot(x - ax - dx * t, z - az - dz * t); if (d < best) { best = d; side = dx * (z - az) - dz * (x - ax); } }
  return (side > 0 ? best : -best) - (noise(x * 0.045, z * 0.045) - 0.5) * 7 - (noise(x * 0.2, z * 0.2) - 0.5) * 1.6;
}

/** Metres of sea this far out: a shallow shelf with sand bars, then a ragged edge from which it falls slowly to about 20 m. */
const shelf = (x: number, z: number, out: number) => { const edge = 84 + 130 * (layered(x * 0.011 + 3, z * 0.011) - 0.45) + 14 * (noise(x * 0.05, z * 0.05) - 0.5); return max(0.03 * out, 0.05 * min(out, 40) + 5.2 * smooth(14, 88, out) - 1.9 * smooth(0.4, 0.8, (noise(x * 0.022 + 8, z * 0.034) * 3 + layered(x * 0.022 + 8, z * 0.034)) / 4) * smooth(20, 48, out) * smooth(edge + 20, edge - 35, out) + 13 * smooth(edge - 30, edge + 120, out)); };
/** The river mouth: the deep channel winds under the cliff and out past the bars, and the brown water goes the same way before the sea takes it. */
const CHANNEL = bins([curve([[430, 16, 8], [458, 22, 8], [492, 14, 7.5], [520, 12, 7.5], [545, 11, 7.5], [566, 1, 7.5], [586, -15, 8], [606, -30, 10], [632, -46, 13], [664, -58, 16], [690, -66, 18]])]);
export const MOUTH_AT: P = [552, 6];
/** Sand bars: x, z, half-length, half-width, turn. */
const BARS = [[508, 27, 19, 5.5, 0.05], [574, 13, 13, 4.5, -0.35], [563, -15, 11, 4.5, 0.75]];
/** How much of the water here is the river's: 1 up to the mouth, thinning out over about 90 m of sea. land.ts tears the edge. */
export function silt(x: number, z: number) { if (x < 500) return 1; const c = CHANNEL(x, z), past = c.along - 98; /* metres beyond the mouth */ return c.d > 59 ? 0 : smooth(96, 4, past) * lerp(1, smooth(32, 0, c.d), smooth(-10, 40, past)); }
/** Metres of water once the mouth is shaped: a pale fan, bars just under the surface, a crescent of sand along its outer edge, and the channel through them all. The first metre from the bank stays as it was, so nothing that stands there moves. */
function mouth(x: number, z: number, d: number, deep: number) {
  if (x < 455 || x > 625 || z < -75 || z > 50 || d > -0.8) return deep; const r = hypot(x - MOUTH_AT[0], z - MOUTH_AT[1]), rough = noise(x * 0.09 + 4, z * 0.09), k = smooth(455, 485, x) * smooth(59, 45, r + (rough - 0.5) * 9 - (x < 552 ? 60 : 0)) * smooth(0.8, 4.5, -d); if (!k) return deep;
  let sand = smooth(5.5, 1, abs(r - 40 + (rough - 0.5) * 6)) * smooth(552, 570, x); for (const [a, b, l, w, t] of BARS) { const u = x - a, v = z - b, e = hypot((u * cos(t) - v * sin(t)) / l, (u * sin(t) + v * cos(t)) / w); sand = max(sand, smooth(1.15, 0.45, e + (rough - 0.5) * 0.5)); }
  const flat = min(deep, 0.5 + 0.45 * noise(x * 0.06, z * 0.06 + 9)), way = CHANNEL(x, z).d; return lerp(deep, max(lerp(flat, 0.16, sand), 1.9 * smooth(6, -8, way)), k); // gentle sides: a steep one shows as a hard line from low down
}
/** What a point is. `d`: metres from the nearest water's edge, negative in it. `soft`: 1 where the bank slopes gently, 0 where it is cut. `deep`: metres of water. The rest are 0 to 1. */
export interface Spot { d: number; soft: number; deep: number; flow: P; sea: number; sand: number; rock: number; leave: number }
export function spot(x: number, z: number, /** without the shaping of the river mouth */ plain = false): Spot {
  const w = leave(x, z), old = w < 1 ? bend.shore(x, z) : undefined;
  if (!w) return { d: old!.d, soft: old!.inner ? 1 : 0, deep: max(0, WATER - bedOf(old!.d, old!.inner)), flow: old!.flow, sea: 0, sand: 0, rock: 0, leave: 0 };
  const wob = (noise(x * 0.11, z * 0.11) - 0.5) * 3 + (noise(x * 0.5, z * 0.5) - 0.5) * 0.7, r = river(x, z), p = still(x, z), s = sea(x, z), dr = r.d - wob, dp = p.d - wob * 1.5, d = min(dr, dp, s);
  const out = max(0, -s), deep = max(min(1.7, max(0, -dr) * 0.16), min(0.7, max(0, -dp) * 0.09), out > 0 ? shelf(x, z, out) : 0), salty = s < 0 ? 1 - silt(x, z) : 0;
  const beach = smooth(545, 575, x + (layered(x * 0.05, z * 0.05) - 0.43) * 90) * smooth(150, 40, s) * smooth(-28, 2, z) * (1 - 0.92 * dune(x, z)), step = behind(x, z), rock = max(cliff(x, z), smooth(-2, 0, step) * smooth(16, 8, step));
  const n: Spot = { d, soft: 1, deep: plain ? deep : mouth(x, z, d, deep), flow: salty ? [lerp(r.flow[0], hypot(...r.flow), salty), lerp(r.flow[1], 0.2 * hypot(...r.flow), salty)] : r.flow, sea: smooth(6, -10, s), sand: clamp(max(beach, smooth(30, -5, s)) * (1 - rock), 0, 1), rock, leave: w };
  if (!old) return n; const soft = lerp(old.inner ? 1 : 0, 1, w);
  return { ...n, d: lerp(old.d, d, w), soft, deep: lerp(max(0, WATER - bedOf(old.d, old.inner)), deep, w), flow: w < 0.5 ? old.flow : n.flow };
}
const bedOf = (d: number, inner: boolean) => (d < 0 ? WATER - min(1.7, -d * (inner ? 0.1 : 0.34)) : WATER);
/** The headland on the north side of the river mouth: how much of a point is in it. */
const cliff = (x: number, z: number) => smooth(395, 505, x + (noise(x * 0.03, z * 0.03) - 0.5) * 34) * smooth(-335, -215, z) * smooth(22, 8, z); // rises slowly from the plain, ends in a face above the river and the sea
/** The foot of the rock step that closes the forest's left end. It turns to face the camera where the water comes over. */
const STEP: P[] = [[-440, 420], [-436, 60], [-432, -60], [-425, -112], [-413, -137], [-399, -142], [-385, -138], [-371, -150], [-362, -185], [-352, -260], [-420, -900]];
/** Metres behind the foot of the step: negative in front of it. */
export const behind = (x: number, z: number) => { if (x > -330) return -60; let best = Infinity, side = 1; for (let i = 0; i < STEP.length - 1; i++) { const [ax, az] = STEP[i], dx = STEP[i + 1][0] - ax, dz = STEP[i + 1][1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1), d = hypot(x - ax - dx * t, z - az - dz * t); if (d < best) { best = d; side = dx * (z - az) - dz * (x - ax); } } const e = side < 0 ? best : -best; return e + (abs(x + 399) < 7 && z < -130 ? 0 : (noise(x * 0.13, z * 0.13) - 0.5) * 7 * smooth(5, 14, abs(x + 399)) + (noise(x * 0.4, z * 0.4) - 0.5) * 1.6); };
export const FALL = { x: -399, z: -142.5, top: 12.6, wide: 5.2 };
const scarp = (x: number, z: number, e = behind(x, z), /** metres over which the lower wall rises */ rise = 1.6) => { if (e < 0) return 0; const lip = 1 - 0.13 * smooth(5, 1.5, abs(x - FALL.x)) * smooth(-160, -150, z); /* worn down where the water comes over */ return (smooth(0, rise, e) * 7.4 + smooth(2.4, 4.4, e) * 5.6 + 1.3 * noise(x * 0.2, z * 0.2) * smooth(3, 7, e)) * lip + smooth(8, 170, e) * 26 * (0.5 + 0.5 * noise(x * 0.012, z * 0.012)); };

/** How much lower the step's foot is drawn than `height` has it. The wall rises within one square of the ground's grid, and its small bays and corners came out as a row of cones. The drawn wall stands back to the innermost of them and rises less suddenly, but never higher, so nothing at its foot is buried. The rock behind the water stays, because the water is laid on it. */
export function setBack(x: number, z: number) { if (x > -330) return 0; const e = behind(x, z), k = smooth(5, 9, abs(x - FALL.x)) * smooth(3, 1.9, e) * smooth(-205, -190, z); /* plants stand from 4 m back, and the camera goes no further north than -180 */ return e > 0 && k ? scarp(x, z) - scarp(x, z, max(0, e - (0.8 + (noise(x * 0.4, z * 0.4) - 0.5) * 1.6) * k), 1.6 + 1.1 * k) : 0; }

/** Level ground, exactly y = 0, where animals walk: [x, z, half-width, half-depth]. */
export const LEVEL: [number, number, number, number][] = [[-306, -72, 62, 42], [-383, -72, 20, 46], [-284, -92, 52, 46], [330, 84, 92, 66], [650, 62, 96, 30]];
const uneven = (x: number, z: number) => { let e = 60; for (const [a, b, w, h] of LEVEL) e = min(e, hypot(max(0, abs(x - a) - w), max(0, abs(z - b) - h))); return smooth(2, 26, e + (noise(x * 0.06, z * 0.06) - 0.5) * 4 * smooth(3, 10, e)); };
/** The mountains as they were when the trees along their foot were placed. Only that placing still uses it, so that no tree moves (`steep` in plants). */
function mound(x: number, z: number) {
  const out = hypot(max(0, -566 - x), max(0, z - 232, -626 - z)); if (!out) return 0;
  const sharp = (k: number, o: number) => 1 - abs(2 * noise(x * k + o, z * k + o) - 1), spur = sharp(0.015, 5), rib = sharp(0.037, 9), top = crest(x, z);
  return smooth(0, 215, out + (76 * spur + 22 * rib - 38) * smooth(0, 60, out)) * top * (0.8 + 0.22 * spur + 0.1 * rib) * smooth(4, 75, sea(x, z));
}
const crest = (x: number, z: number) => (74 + 62 * noise(x * 0.0085 + 2, z * 0.0085)) * lerp(1, 0.55, smooth(880, 1180, x)) * (z < -626 ? 0.72 : 1); // lower where the haze is thick, or they stand out white against the blue
/** Metres along the foot of the mountains, from the south-east round to the north-east, and metres out from it. */
function foot(x: number, z: number): P { const a = max(0, -566 - x), b = max(0, z - 232), c = max(0, -626 - z), out = hypot(a, b + c); return [b ? -566 - 110 * atan2(a, b) + max(0, x + 566) : c ? -1597 - 110 * atan2(c, a) - max(0, x + 566) : -971 + z, out]; }
/** The slope before anything has cut into it: ribs that run down it, two broken cliffs with a bench between, and beds that stand out as ledges. */
function slope(x: number, z: number, u: number, out: number) {
  const bend = u + (layered(x * 0.012 + 30, z * 0.012) - 0.43) * 70 * smooth(10, 80, out) + (noise(x * 0.06, z * 0.06 + 20) - 0.5) * 12 * smooth(5, 30, out);
  const rib = (k: number, o: number, l: number) => 1 - Math.sqrt((2 * noise(bend * k + o, out * l + o) - 1) ** 2 + 0.003), big = rib(0.0135, 5, 0.004), mid = rib(0.036, 9, 0.009), small = rib(0.1, 3, 0.02);
  const wild = (out + (62 * big + 26 * mid + 7 * small - 47) * smooth(4, 60, out)) / 215 + (noise(x * 0.011 + 60, z * 0.011) - 0.5) * 0.14 * smooth(0.1, 0.35, out / 215), t = z > 232 && x > -566 ? lerp(wild, min(wild, 0.255), smooth(0.24, 0.42, noise(x * 0.022, z * 0.03 + 7)) * smooth(104, 78, out)) : wild /* the cliffs stand back where the trees along the foot grow */, cliffs = smooth(0.26, 0.31, t) * smooth(0.46, 0.41, t) + smooth(0.62, 0.67, t) * smooth(0.88, 0.8, t);
  const y = max(0, 0.19 * min(1, max(0, t) / 0.28) + 0.42 * clamp((t - 0.27) / 0.16, 0, 1) + 0.09 * clamp((t - 0.42) / 0.22, 0, 1) + 0.3 * clamp((t - 0.63) / 0.2, 0, 1)) * crest(x, z) * (0.84 + 0.2 * big + 0.1 * mid + 0.04 * small);
  const bed = 12.5, at = (y + x * 0.13 - z * 0.07 + 5 * noise(x * 0.02, z * 0.02 + 5)) / bed, f = at - floor(at); return y + (bed * (smooth(0.2, 0.85, f) - f) * 0.55 - 10 * max(0, rib(0.062, 14, 0.012) - 0.62) / 0.38 + 5 * (rib(0.1, 27, 0.03) - 0.6)) * cliffs; // ledges, clefts and broken corners
}
/** Gullies, 60 to 130 m apart: where each comes out of the rock (metres along and out), and the height and reach of the fan of scree beneath it. In the south they keep to the gaps between the trees, as nothing grows where stones keep falling. */
interface Gully { u: number; out: number; deep: number; high: number; reach: number }
const GULLY = 95, gullies = new Map<number, Gully>();
function gully(i: number): Gully {
  let g = gullies.get(i); if (g) return g; const r = random(9000 + i), out = 62 + 34 * r(), deep = 13 + 9 * r(), look = [0.2, 0.35, 0.5, 0.65, 0.8].map((k) => { const u = (i + k) * GULLY; return { u, trees: u > -540 ? noise(u * 0.022, 265 * 0.03 + 7) : r() }; }), u = look.reduce((a, b) => (b.trees < a.trees ? b : a)).u;
  const [x, z] = u > -566 ? [u, 232 + out] : u > -739 ? [-566 - out * sin((-566 - u) / 110), 232 + out * cos((-566 - u) / 110)] : u > -1597 ? [-566 - out, u + 971] : u > -1770 ? [-566 - out * cos((-1597 - u) / 110), -626 - out * sin((-1597 - u) / 110)] : [-2336 - u, -626 - out];
  const high = clamp(slope(x, z, u, out) - deep * 0.5, 6, 40), reach = min(high / 0.52, out - 3); g = { u, out, deep, high: min(high, reach * 0.66), reach }; gullies.set(i, g); return g;
}
/** Mountains that shut the valley in on the south, west and north, higher than the camera can go, and run down to the shore at both ends. They begin just behind the last plants and stones, whose places were worked out from the ground's height. `scree`: 0 to 1, how much of the ground is fallen stone. */
export function mountain(x: number, z: number): { y: number; scree: number } {
  const [u, out] = foot(x, z); if (!out) return { y: 0, scree: 0 }; let y = slope(x, z, u, out), cut = 0, fan = 0;
  for (let i = floor(u / GULLY) - 1, end = i + 3; i < end; i++) { const g = gully(i), way = g.u + (noise(out * 0.022, i * 7.3) - 0.5) * 46 * smooth(g.out, g.out + 45, out), up = out - g.out, off = abs(u - way);
    if (up > -25) { const v = max(0, 1 - off / (11 + 0.11 * max(0, up))) ** 1.25 * smooth(-22, 12, up) * smooth(150, 100, out); cut = max(cut, v * g.deep); }
    if (up < 14) { const d = hypot(u - g.u, up) / g.reach; if (d < 1) fan = max(fan, g.high * (1 - d) ** 1.12); } }
  const floorY = y - cut, over = fan - floorY; y = over > 4 ? fan : over < -4 ? floorY : floorY + (over + 4) ** 2 / 16; // laid against the rock without a crease
  const end = smooth(4, 75, sea(x, z)); return { y: y * end * smooth(0, 7, out), scree: max(smooth(-1.5, 1.5, over) * smooth(0.3, 2.5, fan), smooth(5, 11, cut) * smooth(125, 95, out) * 0.9) };
}
const range = (x: number, z: number) => mountain(x, z).y;
export function height(x: number, z: number, s = spot(x, z)): number {
  const old = s.leave < 1 ? bend.height(x, z) : 0, wall = range(x, z); if (!s.leave) return old + wall;
  let y: number;
  if (s.deep > 0 && s.d < 0 && !(x < -330 && behind(x, z) > 0)) y = WATER - s.deep;
  else {
    const d = s.d, dry = smooth(5, 16, d), up = WATER * max(0, 1 - d / 5.5) ** 2, ridge = smooth(-215, -470, z) * smooth(20, 130, sea(x, z)) * (8 + 34 * layered(x * 0.009, z * 0.009)); // far hills that close the view
    y = up + dry * (uneven(x, z) * (0.35 + 1.7 * layered(x * 0.03, z * 0.03)) + ridge) + (x < -330 ? scarp(x, z) : 0);
    if (s.rock > 0 && x > 0) y += s.rock * smooth(1.5, 7.5, d + (noise(x * 0.16, z * 0.16) - 0.5) * 3.4) * (15 + 9 * noise(x * 0.025, z * 0.025)) * lerp(1, 0.62, smooth(20, 90, d)); // the face stands back from a strip of shore
  }
  return lerp(old, y, s.leave) + wall;
}

// ---- who walks where. The first five routes are the bend's. Kinds without a model yet are grey stand-ins of about the right length; finished ones have their model's own size.
/** Length in front of and behind the hips, half-width and height (metres), and pace, for every animal beyond the bend's two; `view` is for one with a tall sail over a low head: the length the close camera frames, and the height it looks at. The map leaves room by these numbers. */
export const STANDINS: Record<string, { front: number; back: number; wide: number; tall: number; walk: number; turn: number; gap: number; view?: [number, number] }> = {
  diplodocus: { front: 8.9, back: 15.6, wide: 0.9, tall: 4.4, walk: 1.1, turn: 0.06, gap: 60 }, stegosaurus: { front: 3.3, back: 3.7, wide: 0.9, tall: 2.9, walk: 0.9, turn: 0.15, gap: 14 }, parasaurolophus: { front: 3.8, back: 4.9, wide: 0.8, tall: 3, walk: 1.2, turn: 0.18, gap: 15 },
  spinosaurus: { front: 6.05, back: 6.65, wide: 0.7, tall: 4.25, walk: 0.9, turn: 0.12, gap: 18 },
  carcharodontosaurus: { front: 5.31, back: 6.76, wide: 0.72, tall: 3.95, walk: 1.2, turn: 0.15, gap: 17 },
  yutyrannus: { front: 3.05, back: 4.84, wide: 0.5, tall: 2.61, walk: 1.15, turn: 0.18, gap: 14, view: [9.2, 2.7] },
  psittacosaurus: { front: 0.77, back: 0.97, wide: 0.16, tall: 0.63, walk: 0.8, turn: 0.45, gap: 5, view: [3.4, 0.95] },
  sinosauropteryx: { front: 0.37, back: 0.62, wide: 0.05, tall: 0.31, walk: 0.55, turn: 0.45, gap: 4, view: [2.3, 0.5] },
  iguanodon: { front: 3.97, back: 4.87, wide: 0.64, tall: 2.81, walk: 1, turn: 0.17, gap: 15, view: [10.4, 2.7] },
  polacanthus: { front: 2.45, back: 2.57, wide: 0.64, tall: 1.37, walk: 0.6, turn: 0.25, gap: 10, view: [6.2, 1.3] },
  styracosaurus: { front: 2.94, back: 1.98, wide: 0.6, tall: 2.54, walk: 0.85, turn: 0.16, gap: 12 },
  quetzalcoatlus: { front: 4.52, back: 0.43, wide: 0.62, tall: 4.67, walk: 0.9, turn: 0.14, gap: 14, view: [12.5, 4.1] },
  gallimimus: { front: 2.65, back: 3.48, wide: 0.37, tall: 2.56, walk: 1.25, turn: 0.24, gap: 12, view: [9.5, 2.75] },
  sarcosuchus: { front: 4.64, back: 4.83, wide: 1, tall: 1.16, walk: 0.6, turn: 0.14, gap: 14, view: [11, 1.9] },
  dimetrodon: { front: 1.66, back: 1.31, wide: 0.42, tall: 1.46, walk: 0.42, turn: 0.3, gap: 7, view: [3.9, 0.62] },
  therizinosaurus: { front: 4.13, back: 4.23, wide: 1.1, tall: 4.8, walk: 0.8, turn: 0.15, gap: 16 }, velociraptor: { front: 0.75, back: 1.24, wide: 0.13, tall: 0.66, walk: 1.2, turn: 0.45, gap: 5 }, tanystropheus: { front: 3.32, back: 1.95, wide: 0.55, tall: 0.89, walk: 0, turn: 0, gap: 9 },
  elasmosaurus: { front: 7.5, back: 2.85, wide: 2.05, tall: 0.9, walk: 1.2, turn: 0.12, gap: 20 }, ichthyosaurus: { front: 1.05, back: 1.53, wide: 0.37, tall: 0.8, walk: 1.4, turn: 0.32, gap: 8, view: [3.4, 0.5] }, plesiosaurus: { front: 2.06, back: 1.26, wide: 0.78, tall: 0.72, walk: 1.1, turn: 0.16, gap: 9, view: [3.9, 0.5] }, liopleurodon: { front: 3.47, back: 2.78, wide: 1.55, tall: 1, walk: 1.15, turn: 0.24, gap: 13, view: [9.6, 1.4] }, mosasaurus: { front: 4.8, back: 7.25, wide: 1.5, tall: 1.6, walk: 1.6, turn: 0.14, gap: 22 }, archelon: { front: 2.4, back: 2, wide: 2.3, tall: 0.86, walk: 0.15, turn: 0.05, gap: 9 }, metriorhynchus: { front: 1.25, back: 1.8, wide: 0.45, tall: 0.8, walk: 1.2, turn: 0.34, gap: 9, view: [5.4, 1.1] }, shonisaurus: { front: 5.63, back: 8.36, wide: 1.8, tall: 1.9, walk: 1.5, turn: 0.12, gap: 26, view: [20.5, 4] }, pteranodon: { front: 1.55, back: 1.35, wide: 2.77, tall: 1.5, walk: 7, turn: 0.4, gap: 40 }, rhamphorhynchus: { front: 0.5, back: 0.57, wide: 0.87, tall: 0.4, walk: 5.5, turn: 0.65, gap: 15, view: [3.6, 0.4] },
};
/** The same for any kind; the Triceratops and Baryonyx keep their approved numbers elsewhere. */
export const bodyOf = (kind: string) => STANDINS[kind] ?? { front: 4.8, back: 3.5, wide: 1.1 };
/** Which of those have a real model, and how far each may look round (radians). The rest are still grey stand-ins. */
export const FINISHED: Record<string, { yaw: number; pitch: number; jaw: number }> = { stegosaurus: { yaw: 0.85, pitch: 0.28, jaw: 0.12 }, diplodocus: { yaw: 0.95, pitch: 0.3, jaw: 0.14 }, parasaurolophus: { yaw: 0.75, pitch: 0.2, jaw: 0.12 }, iguanodon: { yaw: 0.72, pitch: 0.2, jaw: 0.12 }, polacanthus: { yaw: 0.6, pitch: 0.2, jaw: 0.13 }, styracosaurus: { yaw: 0.6, pitch: 0.24, jaw: 0.13 }, gallimimus: { yaw: 0.9, pitch: 0.26, jaw: 0.14 }, yutyrannus: { yaw: 0.8, pitch: 0.25, jaw: 0.2 }, psittacosaurus: { yaw: 0.75, pitch: 0.24, jaw: 0.14 }, sinosauropteryx: { yaw: 0.9, pitch: 0.25, jaw: 0.16 }, velociraptor: { yaw: 0.9, pitch: 0.25, jaw: 0.2 }, spinosaurus: { yaw: 0.8, pitch: 0.25, jaw: 0.16 }, carcharodontosaurus: { yaw: 0.8, pitch: 0.25, jaw: 0.2 }, sarcosuchus: { yaw: 0.35, pitch: 0.12, jaw: 0.2 }, dimetrodon: { yaw: 0.55, pitch: 0.16, jaw: 0.2 }, therizinosaurus: { yaw: 0.9, pitch: 0.25, jaw: 0.14 }, archelon: { yaw: 0.55, pitch: 0.2, jaw: 0.25 }, tanystropheus: { yaw: 0.55, pitch: 0.14, jaw: 0.2 }, elasmosaurus: { yaw: 0.35, pitch: 0.12, jaw: 0.2 }, mosasaurus: { yaw: 0.25, pitch: 0.1, jaw: 0.25 }, ichthyosaurus: { yaw: 0.25, pitch: 0.1, jaw: 0.18 }, metriorhynchus: { yaw: 0.3, pitch: 0.1, jaw: 0.2 }, plesiosaurus: { yaw: 0.35, pitch: 0.12, jaw: 0.18 }, liopleurodon: { yaw: 0.3, pitch: 0.1, jaw: 0.25 }, shonisaurus: { yaw: 0.22, pitch: 0.1, jaw: 0.2 }, pteranodon: { yaw: 0.7, pitch: 0.25, jaw: 0.2 }, rhamphorhynchus: { yaw: 0.6, pitch: 0.2, jaw: 0.2 }, quetzalcoatlus: { yaw: 0.8, pitch: 0.24, jaw: 0.16 } };
/** A walking route: a rounded loop, as at the bend, or a trail through the points in `path`, always to the left of what it goes round. A trail's own x, z, l and r come from `trail`. */
export interface Route extends bend.Route { y?: number; /** a swimmer's: metres below `y` that it keeps between breaths */ dive?: number; path?: P[] }
const trails = new WeakMap<Route, P[]>(), STRIDE = 0.1;
/** A trail as points a tenth of a metre apart: from the middle of each side of `path` to the middle of the next, round the corner in as wide an arc as fits. */
function steps(r: Route) {
  let out = trails.get(r); if (out) return out; const p = r.path!, n = p.length, raw: P[] = []; out = [];
  p.forEach(([x, z], i) => { const [a, b] = p[(i + n - 1) % n], [c, d] = p[(i + 1) % n], e = hypot(a - x, b - z), f = hypot(c - x, d - z), [ux, uz, vx, vz] = [(a - x) / e, (b - z) / e, (c - x) / f, (d - z) / f], k = min(e, f) / 2, m = k / (1 + ux * vx + uz * vz), mx = (ux + vx) * m, mz = (uz + vz) * m, [sx, sz, tx, tz] = [ux * k - mx, uz * k - mz, vx * k - mx, vz * k - mz], turn = atan2(sx * tz - sz * tx, sx * tx + sz * tz);
    for (let q = 0; q <= 60; q++) { const g = (turn * q) / 60; raw.push([x + mx + sx * cos(g) - sz * sin(g), z + mz + sx * sin(g) + sz * cos(g)]); } });
  let left = 0; raw.forEach(([a, b], i) => { const [c, d] = raw[(i + 1) % raw.length], l = hypot(c - a, d - b); for (; left < l; left += STRIDE) out!.push([lerp(a, c, left / l), lerp(b, d, left / l)]); left -= l; }); trails.set(r, out); return out;
}
export const lengthOf = (r: Route) => (r.path ? steps(r).length * STRIDE : bend.lengthOf(r));
/** Point on a route, `s` metres round it. */
export function on(r: Route, s: number): P { if (!r.path) return bend.on(r, s); const p = steps(r), n = p.length, u = (((s / STRIDE) % n) + n) % n, i = floor(u) % n, [a, b] = p[i], [c, d] = p[(i + 1) % n]; return [lerp(a, c, u - floor(u)), lerp(b, d, u - floor(u))]; }
/** Metres of straight route ahead, as far as it matters. */
export function straight(r: Route, s: number) {
  if (!r.path) { const half = lengthOf(r) / 2, u = ((s % half) + half) % half; return u < 2 * r.l ? 2 * r.l - u : 0; }
  const way = (u: number) => { const [a, b] = on(r, u - 0.5), [c, d] = on(r, u + 0.5); return atan2(d - b, c - a); }, now = way(s); let far = 0; while (far < 2 * r.l && abs(sin((way(s + far) - now) / 2)) < 0.09) far++; return far;
}
/** The steepest a trail on land may be, up, down or across: metres for each metre. The walks are tested on this much. */
export const STEEP = 0.12;
/** A long trail. `r`: its tightest bend, which decides how slowly it is taken (tests/valleyTrails.test.ts measures it). */
const trail = (kind: string, r: number, path: P[]): Route => { const xs = path.map((p) => p[0]), zs = path.map((p) => p[1]), [a, b, c, d] = [min(...xs), max(...xs), min(...zs), max(...zs)]; return { x: (a + b) / 2, z: (c + d) / 2, l: max(b - a, d - c) / 2 - r, r, a: 0, kind, path }; };
export const ROUTES: Route[] = [...bend.ROUTES,
  { x: 330, z: 88, l: 32, r: 26, a: 0, kind: 'diplodocus' }, { x: 338, z: 88, l: 14, r: 7, a: 0, kind: 'velociraptor' }, { x: 262, z: 118, l: 9, r: 9, a: PI / 2, kind: 'stegosaurus' }, { x: 322, z: 41, l: 22, r: 7, a: 0, kind: 'parasaurolophus' },
  { x: -322, z: -72, l: 12, r: 10, a: 0, kind: 'therizinosaurus' }, { x: -268, z: -76, l: 7, r: 9, a: PI / 2, kind: 'parasaurolophus' },
  { x: 724, z: 62, l: 13, r: 7, a: 0, kind: 'archelon' }, { x: 640, z: -35, l: 26, r: 15, a: 0, kind: 'elasmosaurus', y: -1.07 }, { x: 686, z: -88, l: 34, r: 18, a: 0, kind: 'mosasaurus', y: -1.4 }, { x: 640, z: -30, l: 52, r: 26, a: 0.2, kind: 'pteranodon', y: 15 },
  // the herds' own loops. The land and plants were laid out round the routes above, so those stay, used or not; plants on a herd's way are lifted out at the end
  { x: -13, z: 15.75, l: 13.75, r: 11.25, a: 0, kind: 'triceratops' }, { x: 331, z: 43.5, l: 24, r: 12, a: 0, kind: 'parasaurolophus' },
  { x: 254, z: 78, l: 7, r: 7, a: PI / 2, kind: 'spinosaurus' }, // the near bank where the river comes out on to the plain. Came after the plants were laid out, so they are lifted out of its way too
  { x: 408, z: 64, l: 6, r: 9, a: PI / 2, kind: 'carcharodontosaurus' },
  { x: 628, z: -8.5, l: 18, r: 5, a: 0, kind: 'ichthyosaurus', y: -0.87 }, // between the Elasmosaurus and the beach, in water deep enough for the lower half of the tail
  { x: 306, z: 136, l: 14, r: 11, a: 0, kind: 'styracosaurus' },
  { x: 384, z: 40, l: 6, r: 7, a: PI / 2, kind: 'quetzalcoatlus' }, // open ground by the river, well inland, as its fossils are
  { x: 380, z: 136, l: 14, r: 9, a: 0, kind: 'gallimimus' },
  { x: 710, z: -27, l: 13, r: 8, a: 0, kind: 'plesiosaurus', y: -0.72 }, // along the shore from the Ichthyosaurus, in the first water deep enough that the Elasmosaurus leaves free
  { x: -312, z: -50, l: 5, r: 7, a: 0, kind: 'yutyrannus' }, // before the Therizinosaurus, in the Forest picture all the way round; the strip in front (z -40 to -30) is left free
  { x: 640, z: -35, l: 14, r: 6.5, a: 0, kind: 'liopleurodon', y: -0.88 }, // inside the Elasmosaurus's loop, in the middle of the Coast view
  { x: -312, z: -35, l: 5, r: 3, a: 0, kind: 'psittacosaurus' }, // in front of the Yutyrannus: the only animals small enough for the strip left free there
  { x: -318, z: -101, l: 3, r: 8, a: 0, kind: 'iguanodon' }, // behind the Therizinosaurus, in the Forest picture all the way round
  { x: 676, z: -145, l: 22, r: 16, a: 0, kind: 'shonisaurus', y: -1.7 }, // the deepest water, behind the Mosasaurus, where the Coast view still shows all of it
  { x: -313, z: -72, l: 3, r: 3, a: 0, kind: 'polacanthus' }, // inside the Therizinosaurus's loop, the one open floor in the middle of the Forest picture: it is too low to be seen over ferns any farther back
  { x: 666, z: -12, l: 7, r: 4, a: 0, kind: 'metriorhynchus', y: -0.9 }, // between the Elasmosaurus and the beach, seaward of the Ichthyosaurus
  { x: 628, z: 65, l: 12, r: 10, a: 0, kind: 'rhamphorhynchus', y: 3.1 }, // low over the lagoon, the nearest open air to the Coast view: small as they are, they would be specks over the sea. Clear of the Tanystropheus's neck
  { x: 26, z: 24, l: 6, r: 4.6, a: PI / 2, kind: 'sarcosuchus' }, // the low mud on the inside of the bend, on the right of the River bend view
  { x: -310, z: -47.6, l: 2.5, r: 2.2, a: 0, kind: 'sinosauropteryx' }, // inside the Yutyrannus's loop, on the open floor before the ferns: the nearest free ground of any fixed view, where a metre is about 42 pixels wide; everything nearer belongs to the Psittacosaurus group
  { x: 655, z: 40, l: 4, r: 4, a: 0, kind: 'archelon' }, { x: 727, z: 42, l: 4, r: 4, a: 0, kind: 'archelon' }, // short loops close to the sea: on sand it is very slow
  // the forest's trails, 36 to 42. Each passes through the clearing on its own side and goes off into the trees, so that only some of them are there at a time. None crosses another
  trail('therizinosaurus', 7.4, [[-395, -68], [-366, -68], [-344, -62], [-320, -60], [-313, -77], [-334, -81], [-358, -79], [-378, -91], [-398, -94]]), // to the waterfall
  trail('iguanodon', 6.9, [[-363, -95], [-344, -92], [-326, -93], [-312, -82], [-299, -86], [-303, -107], [-318, -117], [-340, -113], [-363, -109]]), // along the river behind, and to the other side of the pool
  trail('stegosaurus', 8.6, [[-291, -57], [-272, -56], [-256, -56], [-238, -58], [-238, -79], [-256, -82], [-270, -74], [-291, -76]]),
  trail('polacanthus', 8.4, [[-293, -85], [-266, -90], [-248, -93], [-237, -108], [-243, -128], [-264, -132], [-284, -126], [-288, -110]]),
  trail('yutyrannus', 7.2, [[-392, -36], [-362, -34], [-340, -29], [-320, -32], [-305, -34], [-306, -50], [-330, -46], [-352, -49], [-372, -56], [-392, -57]]),
  trail('psittacosaurus', 6, [[-297, -36], [-288, -28], [-275, -32], [-273, -46], [-286, -48], [-296, -47]]), // small enough to be lost among the trees, so they keep to the open front
  trail('sinosauropteryx', 2.9, [[-309, -57], [-303, -53], [-296, -56], [-299, -65], [-299, -76], [-305, -77], [-306, -68]]),
  // and the bend's, 43 to 47: the herd has the middle, and each of the fishers a stretch of river to itself
  trail('triceratops', 9.9, [[-61, 30], [-36, 33], [-9, 31], [-9, 5], [-36, 7], [-62, 6]]),
  trail('baryonyx', 6.4, [[-60, -4], [-36, -4], [-18, -3], [1, -3.5], [0, -17], [-22, -18], [-42, -19], [-61, -18]]), trail('baryonyx', 5.9, [[-2, 52], [14, 52.5], [31, 51.5], [32, 39], [16, 38.5], [-3, 40]]),
  trail('dimetrodon', 4.1, [[-59, 50.5], [-40, 51.5], [-13, 50.5], [-14, 41.5], [-30, 43], [-44, 41.5], [-60, 41]]),
  trail('sarcosuchus', 4.3, [[20, 30], [31, 30], [30.5, 14], [28, 0], [26, -10.5], [15.5, -10.5], [18, 2], [21, 14]]),
  trail('triceratops', 5.8, [[0.5, 30], [13, 30], [12.5, 5.5], [0.5, 5.5]]), // 48: between the herd and the Sarcosuchus; nobody walks it now
  // the sea's, 49 to 55, from the beach out past the drop-off. Small ones keep to the shallows, big ones have the open water, and each has its own depth: only a few are in any one view
  { ...trail('ichthyosaurus', 6.4, [[612, -24.5], [638, -23.5], [664, -24.5], [664, -38.5], [638, -39.5], [613, -38.5]]), y: -0.87, dive: 0.7 }, // west of the sandbank at x 685
  { ...trail('metriorhynchus', 6.1, [[710, -23], [732, -22], [756, -24], [758, -37], [734, -38], [709, -38]]), y: -0.9, dive: 0.5 },
  { ...trail('liopleurodon', 7.3, [[624, -49], [648, -47.5], [676, -49.5], [701, -48], [701, -64], [676, -67], [650, -63], [626, -64]]), y: -0.88, dive: 1.4 }, // near enough to the Ichthyosaurus to hunt them
  { ...trail('elasmosaurus', 13, [[716, -49], [744, -47], [786, -49], [786, -78], [744, -80], [717, -78]]), y: -1.07, dive: 0.9 },
  { ...trail('plesiosaurus', 8, [[624, -77], [642, -77], [643, -98], [642, -122], [625, -124], [624, -100]]), y: -0.72, dive: 0.35 }, // under the headland
  { ...trail('shonisaurus', 13, [[663, -82], [694, -84], [724, -92], [758, -93], [790, -97], [790, -130], [754, -134], [716, -132], [684, -127], [663, -123]]), y: -1.7, dive: 2.2 }, // from the shelf out over the drop-off and back
  { ...trail('mosasaurus', 16, [[690, -150], [722, -148], [756, -150], [790, -150], [790, -186], [756, -188], [722, -186], [690, -186]]), y: -1.4, dive: 3 }, // the farthest out
  // 56: over the bare, rolling ground south of the bend
  trail('triceratops', 9.9, [[-5, 106], [14, 115], [38, 118], [60, 115], [72, 103], [62, 89], [38, 83], [12, 84], [-6, 92]]),
  // 57 to 60: the bare ground along the south, from the front of the forest to the plain. North of z 138, beyond which the ground is drawn too coarsely for feet
  trail('parasaurolophus', 10, [[-321, 136], [-302.2, 115.8], [-290, 117.8], [-280.6, 137.8], [-263.5, 134], [-261.8, 119], [-282, 107.6], [-302.5, 101.5], [-329.4, 116.6], [-351.8, 124.2], [-384.2, 105.4], [-391, 136.2], [-356, 133.8], [-334.2, 134.8]]),
  trail('gallimimus', 9, [[-205, 137.5], [-185.5, 135.5], [-187.5, 102], [-215, 119.5], [-233, 97], [-248, 120.5], [-247.5, 134], [-235, 138], [-221, 121]]),
  trail('diplodocus', 20, [[-59.4, 133.8], [-27.8, 132.4], [-16, 122.2], [-13, 106.2], [-15.5, 88], [-29.2, 77.2], [-46, 78.2], [-62.6, 76.2], [-83.5, 81.5], [-91.6, 100.2], [-78, 125.4], [-69.2, 131.2]]),
  trail('styracosaurus', 8, [[88.6, 138.2], [99.6, 132], [106.5, 133.5], [122, 138.2], [131.5, 129], [121.2, 109.4], [100, 126.2], [94.2, 100], [79.2, 101.6], [78.8, 133]]),
  // 61: from glade to glade among the ferns behind the plain, where only the slender ones get through
  trail('velociraptor', 2.5, [[329, -102], [336.5, -109.5], [359.5, -105], [370, -125.5], [346, -108], [351, -124], [343, -125], [337.5, -138.5], [321.5, -130.5], [341.5, -124], [339.5, -110.5], [324, -131]]),
];
/** Where an animal leaves its loop for the water and comes back: metres round the loop, then points on the way. It stops at the last point of `out`, in or facing the water and side on to the camera. Without `back` it never stops, but swims through and is on the loop again at `to`. */
export interface Visit { route: number; from: number; to: number; out: P[]; back?: P[] }
/** Metres round a route to the place on it nearest this point. */
const nearest = (route: number, x: number, z: number) => { const r = ROUTES[route], L = lengthOf(r); let best = Infinity, at = 0; for (let s = 0; s < L; s += 0.25) { const [a, b] = on(r, s), d = hypot(a - x, b - z); if (d < best) { best = d; at = s; } } return at; };
export const VISITS: Visit[] = [
  // the forest: to the waterfall from both sides of the pool, and to the marsh
  { route: 36, from: nearest(36, -381, -88.5), out: [[-389, -91.5], [-396.5, -98], [-399, -107], [-396, -114.5]], back: [[-390.5, -113], [-389, -107], [-391, -98], [-396.5, -89]], to: nearest(36, -394, -76) },
  { route: 37, from: nearest(37, -350, -111), out: [[-360, -107.5], [-367, -108], [-372.6, -113.5]], back: [[-374.5, -106.5], [-371, -101.5], [-363, -98.5]], to: nearest(37, -351, -93) },
  { route: 38, from: nearest(38, -277, -56.5), out: [[-267, -52], [-260, -46.5], [-255, -40.8]], back: [[-250.5, -43.5], [-247.5, -50]], to: nearest(38, -243, -60.5) },
  { route: 45, from: nearest(45, 25, 50.8), out: [[35, 47], [42, 45.5], [48, 43.5]], back: [[48, 38.5], [42.5, 36.5], [36, 36.5]], to: nearest(45, 23, 37.2) },
  { route: 44, from: nearest(44, -9, -17), out: [[-14, -20.5], [-18, -25], [-23, -28]], back: [[-28.5, -26.5], [-34, -20.5]], to: nearest(44, -43, -18.8) }, { route: 17, from: 15, out: [[258.5, 62], [253, 57.5], [247.5, 55.5]], back: [[242, 57], [240.5, 62], [243, 67.5]], to: 42 },
  { route: 18, from: 6, out: [[415.5, 50], [412, 40], [410.8, 32.5], [414.2, 28.2]], back: [[418.8, 28.4], [421, 33], [418, 40], [413, 46.5]], to: 26 }, { route: 21, from: 12, out: [[390, 27.5], [387, 23], [383, 20]], back: [[378, 21.5], [376, 27]], to: 36 },
  { route: 16, from: 122, out: [[311, 29], [306, 25.5], [306.5, 21.4], [311.5, 20.6]], back: [[317, 22], [319, 26.5], [315.5, 30.4]], to: 131 }, // of a herd only the last one goes, and the others wait for it
  { route: 47, from: nearest(47, 30.4, 18.5), out: [[32.2, 13], [37, 9.6], [42.7, 8.8], [47.2, 11], [49, 15.5], [48.5, 20], [46, 24.5], [41, 26.5], [36, 26], [32.3, 23]], to: nearest(47, 30.4, 20.5) }, // the deep water is past the middle of the river
  // the turtles: over the sand, a long swim off the beach, each in its own water, and back
  { route: 34, from: 14, out: [[663.5, 33], [664, 27], [664, 20], [666, 13], [672, 7], [680, 4], [686, 8], [682, 12], [672, 11], [658, 8], [642, 6], [626, 5], [618, 9], [623, 13], [636, 12], [644, 16], [647, 23], [647, 31]], to: 34 },
  { route: 35, from: 14, out: [[735.5, 35], [736, 28], [736, 20], [738, 12], [744, 5], [742, -3], [734, -7], [722, -6], [708, -4], [699, 0], [700, 7], [710, 9], [717, 14], [719, 22], [719, 32]], to: 34 },
];
/** The same ways as points a quarter of a metre apart. */
export const WAYS = VISITS.map((v) => { const r = ROUTES[v.route], along = (p: P[]) => { const fine = curve(p.map(([x, z]) => [x, z, 0])), out: P[] = []; let left = 0; for (let i = 1; i < fine.length; i++) { const [a, b] = fine[i - 1], [c, d] = fine[i], l = hypot(c - a, d - b); for (; left < l; left += 0.25) out.push([lerp(a, c, left / l), lerp(b, d, left / l)]); left -= l; } return out; }, start = [on(r, v.from - 4), on(r, v.from)], end = [on(r, v.to), on(r, v.to + 4), on(r, v.to + 8)], last = v.out[v.out.length - 1], past = v.out[v.out.length - 2]; return v.back ? { out: along([...start, ...v.out, [2 * last[0] - past[0], 2 * last[1] - past[1]]]), back: along([past, last, ...v.back, ...end]) } : { out: along([...start, ...v.out, ...end]) }; });
/** How far a straight tail swings outside a bend of this radius. */
export const swing = (r: number, back: number) => hypot(r, back) - r;
const LAID = ROUTES.slice(5, 15);
/** Point on a route, `lane` metres to the left of it (inside the loop). */
export function beside(r: Route, s: number, lane = 0): P { const [x, z] = on(r, s); if (!lane) return [x, z]; const [a, b] = on(r, s - 0.05), [c, d] = on(r, s + 0.05), l = hypot(c - a, d - b); return [x + ((d - b) / l) * lane, z - ((c - a) / l) * lane]; }
/** One after another: [metres behind the leader, lane]. Those in the same lane need a body length between them. */
const herd = (kind: string, route: number, at: number, slots: [number, number][]) => slots.map(([back, lane]) => ({ kind, route, at: at - back, lane }));
/** Everyone the valley has room for; the first of each kind come first. `y` lifts or sinks one that doesn't stand on the ground; `afloat`: it begins out on its way to the water, this many metres along. */
/** `was`: the loop, and its lane there, that it had when the plants on herd ground were taken out. It has moved since, but none may come back. */
export const PLACES: (Place & { y?: number; afloat?: number; was?: [number, number] })[] = [
  { kind: 'baryonyx', route: 44, at: 40, lane: 0 }, { kind: 'baryonyx', route: 45, at: 20, lane: 0 },
  ...herd('triceratops', 43, 80, [[0, -2.4], [10, 3], [23, -2.2]]), { kind: 'triceratops', route: 56, at: 4, lane: 0, was: [48, 0] }, ...herd('triceratops', 43, 80, [[37, 3]]), { kind: 'triceratops', route: 56, at: 100, lane: 0, was: [48, 0] }, // the fourth and the sixth keep to themselves
  // the second of each herd on the plain walks the empty ground in the south by itself: few valleys have more than two
  ...herd('parasaurolophus', 16, 60, [[0, 0]]), { kind: 'parasaurolophus', route: 57, at: 0, lane: 0, was: [16, 5.1] }, ...herd('parasaurolophus', 16, 60, [[5, 4.5], [13, 0.1], [26.5, 0.3]]),
  ...herd('diplodocus', 5, 60, [[0, 0]]), { kind: 'diplodocus', route: 59, at: 0, lane: 0, was: [5, 1] }, ...herd('diplodocus', 5, 60, [[10, 7]]), { kind: 'velociraptor', route: 61, at: 20, lane: 0 }, { kind: 'velociraptor', route: 61, at: 0, lane: 0 }, { kind: 'stegosaurus', route: 38, at: 8, lane: 0 },
  { kind: 'therizinosaurus', route: 36, at: 50, lane: 0 }, { kind: 'parasaurolophus', route: 7, at: 10, lane: 0 }, { kind: 'archelon', route: 34, at: 2 }, { kind: 'archelon', route: 35, at: 0, afloat: 70 }, { kind: 'tanystropheus', at: [615, 47, -2.5] },
  { kind: 'elasmosaurus', route: 52, at: 30 }, { kind: 'mosasaurus', route: 55, at: 20 }, { kind: 'pteranodon', route: 14, at: 40, lane: 0 }, ...([[543, -34, -1.1], [538, -29, -0.3], [536.5, -36.5, 0.4]] as [number, number, number][]).map((at) => ({ kind: 'pteranodon', at, y: height(at[0], at[1]) })),
  { kind: 'pteranodon', route: 14, at: 22, lane: 4, y: 17.5 }, { kind: 'spinosaurus', route: 17, at: 20, lane: 0 },
  { kind: 'dimetrodon', route: 46, at: 40, lane: 0 }, { kind: 'dimetrodon', route: 46, at: 76, lane: 0 },
  { kind: 'carcharodontosaurus', route: 18, at: 12, lane: 0 },
  ...herd('ichthyosaurus', 49, 40, [[0, 0], [6, 0.7], [12, -0.3]]),
  ...herd('styracosaurus', 20, 40, [[0, 0]]), { kind: 'styracosaurus', route: 60, at: 0, lane: 0, was: [20, 4.6] }, ...herd('styracosaurus', 20, 40, [[3.6, 4.4], [9.4, 0.2]]),
  { kind: 'quetzalcoatlus', route: 21, at: 6, lane: 0 },
  ...herd('gallimimus', 22, 40, [[0, -0.5]]), { kind: 'gallimimus', route: 58, at: 0, lane: 0, was: [22, -0.5] }, ...herd('gallimimus', 22, 40, [[4.2, 3.7], [10.4, -0.3], [15, 3.6]]),
  { kind: 'plesiosaurus', route: 53, at: 20 },
  { kind: 'yutyrannus', route: 40, at: 20, lane: 0 },
  { kind: 'liopleurodon', route: 51, at: 10 },
  ...herd('psittacosaurus', 41, 20, [[0, 0.8], [2.2, -1.7], [7.4, 0.9], [10, -1.5]]),
  { kind: 'iguanodon', route: 37, at: 104, lane: 0 }, { kind: 'iguanodon', route: 37, at: 54, lane: 0 }, // a pair; far enough apart for one to go to the water and come back behind the other
  { kind: 'shonisaurus', route: 54, at: 30 },
  { kind: 'polacanthus', route: 39, at: 20, lane: 0 },
  { kind: 'metriorhynchus', route: 50, at: 5 }, { kind: 'metriorhynchus', route: 50, at: 59 }, // half a loop apart, so they never meet
  { kind: 'rhamphorhynchus', route: 31, at: 84, lane: 0 }, { kind: 'rhamphorhynchus', route: 31, at: 47, lane: 1, y: 3.7 }, { kind: 'rhamphorhynchus', route: 31, at: 10, lane: 0.4, y: 4.2 }, // spread round the loop, each at its own height: nothing shows they lived in flocks
  { kind: 'sarcosuchus', route: 47, at: 4, lane: 0 },
  { kind: 'sinosauropteryx', route: 42, at: 20, lane: 0 }, { kind: 'sinosauropteryx', route: 42, at: 6, lane: 0 },
];
/** The same homes with everyone somewhere else along their trail, each group together: they have been walking while nobody looked. */
export function strolled<T extends Place & { afloat?: number }>(homes: T[], rnd: () => number): T[] { const moved: Record<number, number> = {}; return homes.map((p) => (p.route === undefined || !ROUTES[p.route].path || typeof p.at !== 'number' ? p : { ...p, at: p.at + (moved[p.route] ??= rnd() * lengthOf(ROUTES[p.route])) })); }
/** Ground kept clear for landmarks: x, z, radius. */
export const LANDMARKS = { waterfall: [-399, -136, 13], 'fern marsh': [-326, -4, 16], 'nesting ground': [420, 90, 14], 'fossil cliff': [548, -58, 16], 'tidal lagoon': [628, 64, 20] } as const;
const ground = LAID.filter((r) => r.y === undefined).map((r) => ({ wide: STANDINS[r.kind].wide + 0.4, back: STANDINS[r.kind].back, r: r.r, path: Array.from({ length: Math.ceil(lengthOf(r) / 1.5) }, (_, i) => on(r, i * 1.5)), box: [r.x, r.z, r.l + r.r + 14] }));
const stood: Place[] = [...PLACES.filter((p) => typeof p.at !== 'number' && p.y === undefined), { kind: 'archelon', at: [668, 38, 1.3] }]; // an Archelon lay there when the plants were laid out: without its place they would all move
/** Metres of free ground between a point and anything that can walk or stand there; 99 when well away. A long straight body cuts inside and swings outside its loop, and that is allowed for. */
export function toAnimals(x: number, z: number) {
  let b = leave(x, z) < 1 ? bend.toAnimals(x, z) : 99;
  for (const g of ground) if (abs(x - g.box[0]) < g.box[2] + 4 && abs(z - g.box[1]) < g.box[2] + 4) { const out = swing(g.r, g.back); for (const [a, c] of g.path) b = min(b, hypot(x - a, z - c) - g.wide - out + 0.8); }
  for (const p of stood) { const [a, c, h] = p.at as [number, number, number], s = STANDINS[p.kind], t = clamp((x - a) * cos(h) - (z - c) * sin(h), -s.back, s.front); b = min(b, hypot(x - a - t * cos(h), z - c + t * sin(h)) - s.wide + 0.8); }
  return b;
}

/** The tightest bend of a trail within a body's length of here. */
const tightest = (r: Route, s: number) => { let t = 40; for (let u = s - 6; u < s + 6; u += 2) { const [a, b] = on(r, u - 1), [c, d] = on(r, u), [e, f] = on(r, u + 1); t = min(t, 1 / max(0.02, abs(asin(clamp((c - a) * (f - d) - (d - b) * (e - c), -1, 1))))); } return max(r.r, t); };
/** A point an animal treads, and the metres it needs to either side there. */
type Trodden = [number, number, number];
/** The Velociraptor slip between the ferns as they stand, so nothing is taken out for them. */
const trodden = PLACES.filter((p) => p.lane !== undefined && p.kind !== 'velociraptor' && p.y === undefined && ROUTES[p.route!].y === undefined).map((p) => { const [at, lane] = p.was ?? [p.route!, p.lane!], r = ROUTES[at], b = bodyOf(p.kind); return { box: [r.x, r.z, r.l + r.r + 14], path: Array.from({ length: Math.ceil(lengthOf(r) / 1.5) }, (_, i): Trodden => [...beside(r, i * 1.5, lane), b.wide + (r.path ? 0.3 + swing(tightest(r, i * 1.5) - lane, b.back) : swing(r.r - lane, b.back))]) }; }).concat(VISITS.map((v, i) => { const b = bodyOf(ROUTES[v.route].kind), [c, d] = v.out[v.out.length - 1], [e, f] = v.out[v.out.length - 2], l = hypot(c - e, d - f), mouth: P[] = v.back ? [1, 2, 3, 4, 5, 6, 7].filter((k) => k < b.front + 1).map((k) => [c + ((c - e) * k) / l, d + ((d - f) * k) / l]) : [], path = [...WAYS[i].out, ...mouth, ...(WAYS[i].back ?? [])].filter((_, k) => k % 4 === 0 || mouth.length), xs = path.map((p) => p[0]), zs = path.map((p) => p[1]), x = (min(...xs) + max(...xs)) / 2, z = (min(...zs) + max(...zs)) / 2; return { box: [x, z, max(max(...xs) - x, max(...zs) - z) + 14], path: path.map((q): Trodden => [...q, b.wide + 1.6]) }; }));
/** Metres of free ground between a point and any herd that may come by; 99 when well away. */
export function toHerds(x: number, z: number) { let b = 99; for (const h of trodden) if (abs(x - h.box[0]) < h.box[2] && abs(z - h.box[1]) < h.box[2]) for (const [a, c, clear] of h.path) b = min(b, hypot(x - a, z - c) - clear); return b; }
const spared = (p: { x: number; z: number }, reach: number) => toHerds(p.x, p.z) > reach + 0.9;

// ---- things that don't grow
/** Nests on the plain: x, z, and how big (1 is 1.9 m from rim to rim). */
export const NESTS: [number, number, number][] = [[416, 92, 1.15], [421.5, 95.5, 0.95], [411, 97.5, 1], [420, 87, 1.05], [426.5, 90.5, 1.1], [413.5, 85.5, 0.9], [424.5, 83.5, 1], [417, 101, 0.95], [429, 97, 0.9]];
export const toNests = (x: number, z: number) => { let d = 99; for (const [a, b, r] of NESTS) d = min(d, hypot(x - a, z - b) - r * 1.3); return d; };
/** How thick the ferns stand on the plain and behind the beach, 0 to 1. The ground under them is darker, so land and plants agree. */
export const drifts = (x: number, z: number) => smooth(0.43, 0.56, layered(x * 0.045 + 3, z * 0.062) + (noise(x * 0.3, z * 0.3) - 0.5) * 0.09);
export interface Stone { x: number; y: number; z: number; size: number; turn: number; look: number }
let rocks: Stone[] | undefined;
export const stones = () => allStones().filter((s) => spared(s, s.size));
function allStones(): Stone[] {
  if (rocks) return rocks; const out: Stone[] = (rocks = []), r = random(401);
  const put = (x: number, z: number, size: number) => { if (leave(x, z) < 0.9 || (x < -330 && behind(x, z) > 1.5) || toAnimals(x, z) < size + 0.6 || toNests(x, z) < size) return; out.push({ x, y: height(x, z) + size * 0.12, z, size, turn: r() * PI * 2, look: r() }); };
  /** One big block with smaller ones fallen round it. */
  const heap = (x: number, z: number, size: number, n: number, wide = 2.6) => { put(x, z, size); for (let i = 0; i < n; i++) { const a = r() * PI * 2, d = size * (0.9 + r() ** 1.5 * wide); put(x + cos(a) * d, z + sin(a) * d, size * (0.12 + 0.42 * r() ** 2)); } };
  for (const [x, z, size, n] of [[236, 76, 1.7, 9], [241, 80, 0.9, 5], [402, 58, 1.5, 9], [396, 62, 0.8, 5], [288, 5, 1.6, 8], [366, -14, 2.2, 10], [310, -22, 1.4, 7], [452, 66, 1.9, 9], [214, 34, 1.5, 7], [436, 112, 1.2, 7], [330, 62, 0.75, 5], [283, 142, 1.3, 8]]) heap(x, z, size, n);
  for (const [x, z, size, n] of [[-411, -133, 2.1, 14], [-388, -132, 1.7, 12], [-392, -136, 1.0, 8], [-406, -128, 0.9, 8], [-372, -114, 1.3, 7], [-394, -113, 1.1, 6], [-419, -108, 1.8, 9], [-364, -132, 1.2, 7], [-345, -48, 1.1, 5], [-283, -50, 1.5, 6], [-350, -22, 0.9, 5], [-262, -20, 1.2, 6], [-300, -108, 1.4, 6]]) heap(x, z, size, n, 2.2);
  // blocks fallen from the cliff, thickest right under it and some out in the water; then a few rocks on the beach and round the lagoon
  for (let i = 0; i < 2600; i++) { const x = lerp(430, 625, r()), z = lerp(-330, 12, r()), s = spot(x, z); if (s.d > 3.4 || s.d < -7 || r() > smooth(3.6, 0.5, abs(s.d - 0.6)) + 0.10 || r() > layered(x * 0.05, z * 0.05) * 1.9 || cliff(x, z - 9) + cliff(x - 9, z) < 0.6 || height(x, z) > 1.4) continue; put(x, z, 0.25 + 1.5 * r() ** 2.6); }
  for (const [x, z, size, n] of [[611, 73, 1.1, 7], [596, 69, 0.7, 6], [566, 66, 1.3, 8], [655, 88, 0.8, 6], [702, 88, 1.1, 6], [742, 40, 1.2, 7], [574, 20, 1.5, 9], [582, 6, 0.9, 6], [640, 100, 0.9, 5], [690, 28, 0.6, 5]]) heap(x, z, size, n);
  return out;
}

// ---- the camera
/** Rocks and reef heads on the sea bed, in uneven clusters with bare sand between: a few big ones, each with smaller ones round it. Kept apart from `stones`, which the plants were laid out round. */
export function reefStones(): Stone[] {
  const out: Stone[] = [], r = random(41), put = (x: number, z: number, size: number) => { const y = height(x, z, spot(x, z, true)); /* chosen by the bed before the river mouth was shaped, so that the rest of the reef stays where it is */ if (sea(x, z) > -13 || y > WATER - 1.6 - size * 0.7 || y < -12) return; out.push({ x, y: y + size * 0.1, z, size, turn: r() * PI * 2, look: r() }); };
  for (let i = 0; i < 2600 && out.length < 760; i++) {
    const x = 565 + r() * 265, z = -245 + r() * 240, thick = layered(x * 0.032 + 20, z * 0.032); if (thick < 0.53 || r() > smooth(0.53, 0.68, thick) + 0.04) continue;
    const size = 0.35 + 1.25 * r() ** 2.4; put(x, z, size); for (let n = floor(2 + 7 * r() * size); n > 0; n--) { const a = r() * PI * 2, d = size * (0.8 + 2.6 * r() ** 1.3); put(x + cos(a) * d * 1.5, z + sin(a) * d, size * (0.15 + 0.5 * r() ** 1.6)); }
  }
  return out.filter((s) => height(s.x, s.z) < s.y - s.size * 0.1 + 0.3); // none on the mouth's sand
}

/** Blocks fallen from the cliffs, in heaps along their feet, clear of paths, nests and the level ground where animals stand. Kept apart from `stones`, which the plants were laid out round. */
export function fallen(): Stone[] {
  const out: Stone[] = [], r = random(907), put = (x: number, z: number, size: number) => { const near = [0, 1, 2, 3, 4].map((k) => height(x + 0.8 * cos(k * 1.26), z + 0.8 * sin(k * 1.26))), y = Math.min(...near); /* on the drawn face, which is coarser than this height, a block would float */ if (Math.max(...near) > 0.7 || y < -2.2 || abs(height(x, z)) < 0.005 || abs(x - FALL.x) < 3.6 || toAnimals(x, z) < size + 0.9 || toNests(x, z) < size + 0.5) return; out.push({ x, y: y + size * 0.1, z, size, turn: r() * PI * 2, look: r() }); };
  for (const [x0, x1, z0, z1, tries] of [[-425, -345, -150, -100, 1500], [430, 625, -330, 25, 5200]]) for (let i = 0; i < tries; i++) {
    const x = lerp(x0, x1, r()), z = lerp(z0, z1, r()), y = height(x, z); if (y > 1.8 || y < -1.2 || layered(x * 0.07 + 3, z * 0.07) < 0.38) continue;
    if (Math.max(height(x, z - 3), height(x - 3, z), height(x + 3, z)) < y + 3.2) continue; // right under a face
    const size = 0.5 + 0.39 * r() ** 0.7; /* under 0.9 keeps the lighter shape */ put(x, z, size); for (let n = floor(3 + 5 * r()); n > 0; n--) { const a = r() * PI * 2, d = size * (0.8 + 2.4 * r()); put(x + cos(a) * d, z + sin(a) * d, size * (0.2 + 0.5 * r() ** 1.5)); }
  }
  return out.filter((s) => spared(s, s.size));
}

/** Where the list takes you, left to right. `roam`: on open land the animals spread out, so the view goes to where most of them are, up to so many metres to either side. */
export const STOPS: { name: string; x: number; z: number; far: number; roam?: number }[] = [{ name: 'Forest', x: -303, z: -54, far: 46 }, { name: 'River bend', x: 12, z: -1, far: 80 }, { name: 'Plain', x: 322, z: 66, far: 96, roam: 110 }, { name: 'Coast', x: 625, z: 26, far: 96, roam: 110 }];
/** What the camera may do at each x: nearest and furthest z it can look at, closest and widest it can be. Between these it changes smoothly, so panning sideways never sticks. */
const LIMITS = [[-388, -96, -30, 20, 62, 14, 21], [-352, -96, -22, 20, 58, 15, 24], [-262, -96, -22, 20, 58, 15, 24], [-190, -4, 28, 24, 74, 15, 25], [-100, 2, 40, 24, 88, 15, 25], [-58, -26, 42, 24, 92, 15, 25], [42, -26, 42, 24, 92, 15, 25], [120, 22, 74, 24, 92, 14, 22], [230, 34, 118, 24, 104, 11, 17], [430, 34, 118, 24, 104, 11, 17], [520, 8, 92, 24, 96, 11, 15], [580, -52, 78, 24, 96, 11, 14.5], [665, -170, 78, 24, 96, 11, 14.5], [742, -170, 78, 24, 96, 11, 14.5]];
/** `low` and `high`: degrees the camera looks down when close and when wide. Flatter where the land is open, so that sky and horizon show; steeper and from higher up the farther out to sea it looks, to see down into the water. */
export function limits(x: number, z = 40) { const a = LIMITS; x = clamp(x, a[0][0], a[a.length - 1][0]); let i = 1; while (x > a[i][0]) i++; const p = a[i - 1], q = a[i], t = smooth(p[0], q[0], x), [z0, z1, near, far, low, high] = [1, 2, 3, 4, 5, 6].map((k) => lerp(p[k], q[k], t)), out = smooth(20, -45, z) * smooth(575, 630, x); return { x, z0, z1, near, far: lerp(far, 130, out), low: lerp(low, 21, out), high: lerp(high, 27, out) }; }
/** 1 in the forest and up to the edge of the approved bend, where trees between the camera and an animal it follows give way. */
export const thinning = (x: number) => smooth(-60, -110, x);

// ---- plants: the bend's own list, unchanged, where its camera can see, then each new place from its own random numbers so that one never moves another
let cache: Plant[] | undefined;
/** The same list, worked out earlier in a worker (layout.ts). */
export const usePlants = (list: Plant[]) => { cache = list; };
export function plants(): Plant[] {
  if (cache) return cache;
  const out = bend.plants().filter((p) => leave(p.x, p.z) < 0.5).map((p) => (leave(p.x, p.z) ? { ...p, y: height(p.x, p.z) } : p)).filter((p) => !leave(p.x, p.z) || spot(p.x, p.z).d > (p.kind === 'horsetail' ? -0.6 : 2)), grid = new Map<number, Plant[]>(), G = 6, key = (i: number, j: number) => i * 65536 + j;
  const add = (p: Plant) => { const k = key(floor(p.x / G), floor(p.z / G)); if (!grid.has(k)) grid.set(k, []); grid.get(k)!.push(p); }; out.forEach(add);
  const room = (x: number, z: number, gap: number) => { const i = floor(x / G), j = floor(z / G); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const p of grid.get(key(i + a, j + b)) ?? []) if (hypot(p.x - x, p.z - z) < gap) return false; return true; };
  const blocks = new Map<number, Stone[]>(); for (const s of allStones()) for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const k = key(floor(s.x / G) + a, floor(s.z / G) + b); if (!blocks.has(k)) blocks.set(k, []); blocks.get(k)!.push(s); }
  const hard = (x: number, z: number, gap: number) => (blocks.get(key(floor(x / G), floor(z / G))) ?? []).some((s) => hypot(s.x - x, s.z - z) < s.size * 0.8 + gap);
  const marks = Object.values(LANDMARKS).filter((_, i) => i !== 1 && i !== 4);
  const place = (seed: number, tries: number, [x0, x1, z0, z1]: number[], f: (x: number, z: number, s: Spot, rnd: () => number, put: (kind: Plant['kind'], size: number, gap: number) => boolean) => void) => {
    const rnd = random(seed);
    for (let i = 0; i < tries; i++) { const x = lerp(x0, x1, rnd()), z = lerp(z0, z1, rnd()); if (leave(x, z) < 0.5) continue; const s = spot(x, z); if (s.d < -1) continue;
      f(x, z, s, rnd, (kind, size, gap) => { if (!room(x, z, gap) || toAnimals(x, z) < 1 + REACH[kind] * size) return false; for (const [a, b, r] of marks) if (hypot(x - a, z - b) < r) return false; if (hard(x, z, kind === 'fern' ? 0.1 : 0.8) || toNests(x, z) < 0.5) return false; const p = { kind, x, y: height(x, z, s), z, size, turn: rnd() * PI * 2, look: rnd() }; out.push(p); add(p); return true; }); }
  };
  const was = (x: number, z: number) => height(x, z) - range(x, z) + mound(x, z), steep = (x: number, z: number) => abs(was(x + 1, z) - was(x - 1, z)) + abs(was(x, z + 1) - was(x, z - 1));
  // forest: tall trees close together round the clearing, a few giants, tree ferns under them, saplings, dead wood, then ferns on the floor
  const glade = (x: number, z: number) => { const w = (noise(x * 0.09, z * 0.09) - 0.5) * 9; return min(1, max(smooth(44, 34, abs(x + 306)) * smooth(26, 17, abs(z + 70)), smooth(52, 38, abs(x + 318)) * smooth(15, 7, abs(z + 6)), smooth(20, 14, abs(x + 314)) * smooth(-62, -56, z) * smooth(8, 2, z), smooth(1.12, 0.92, hypot((x + 388 + w) / 25, (z + 98) / 44)))); };
  place(105, 1500, [-400, -205, -200, 20], (x, z, s, r, put) => { if (s.d < 5 || behind(x, z) > -3 || r() < glade(x, z) * 1.4) return; put('conifer', 1.45 + r() * 0.6, 10); });
  place(101, 11000, [-560, -150, -420, 110], (x, z, s, r, put) => { if (s.d < 4 || abs(behind(x, z) - 2) < 4) return; if (r() < glade(x, z) || (z > 30 && r() < 0.6)) return; put('conifer', 0.7 + r() * 0.62, z < -190 ? 6.5 : 5); });
  place(102, 9000, [-440, -160, -230, 100], (x, z, s, r, put) => { if (s.d < 3 || abs(behind(x, z) - 1) < 3 || (abs(x + 394) < 9 && z < -50 && z > -140) || r() > (0.25 + layered(x * 0.05, z * 0.05)) * (x < -362 ? 1 - 0.85 * glade(x, z) : 1)) return; put('treefern', 0.7 + r() * 0.7, 3.2); });
  place(106, 900, [-405, -200, -170, 15], (x, z, s, r, put) => { if (s.d < 1.5 || behind(x, z) > -4) return; if (r() < 0.28) put('log', 0.7 + r() * 0.75, 3.4); else if (r() < 0.10) put('snag', 0.6 + r() * 0.6, 4); else put('conifer', 0.10 + r() * 0.17, 2.4); });
  place(107, 120, [-355, -210, -36, 14], (x, z, s, r, put) => { if (s.d < 1.6) put(r() < 0.6 ? 'snag' : 'log', 0.55 + r() * 0.5, 5); });
  const floor_ = (x: number, z: number) => 0.18 + 0.82 * smooth(0.34, 0.5, layered(x * 0.09, z * 0.09) + (noise(x * 0.4, z * 0.4) - 0.5) * 0.1);
  place(103, 62000, [-410, -212, -138, 14], (x, z, s, r, put) => { if (s.d < 0.7 || abs(behind(x, z)) < 1.5) return; if (r() < floor_(x, z)) put('fern', 0.6 + r() * 0.95, 0.95) || put('fern', 0.35 + r() * 0.3, 0.6); });
  place(108, 56000, [-460, -95, -200, 100], (x, z, s, r, put) => { if (s.d < 1.2 || abs(behind(x, z) - 2) < 3.5 || (x > -410 && x < -212 && z > -138 && z < 14)) return; if (r() < floor_(x, z)) put('fern', 0.7 + r() * 0.95, 1.25); });
  place(104, 26000, [-385, -205, -60, 25], (x, z, s, r, put) => { if (s.d < -0.8 || s.d > 5) return; if (noise(x * 0.14 + 20, z * 0.14) > 0.36) put('horsetail', 0.7 + r() * 0.7, 0.55); });
  // plain: ferns in wide drifts, cycads here and there, a few far groves. Nothing tall near the long routes
  place(201, 105000, [205, 480, -45, 150], (x, z, s, r, put) => { if (s.d < 2.2 || s.rock > 0.5) return; const thick = drifts(x, z); if (r() < 0.035 + 0.965 * thick) put('fern', 0.5 + r() * 0.6 + thick * 0.4, 0.95) || put('fern', 0.35 + r() * 0.3, 0.6); });
  place(205, 52000, [130, 540, -190, 215], (x, z, s, r, put) => { if (s.d < 2.2 || s.rock > 0.5 || (x > 205 && x < 480 && z > -45 && z < 150)) return; if (r() < 0.03 + 0.97 * drifts(x, z)) put('fern', 0.8 + r() * 0.8, 1.35); });
  place(202, 3400, [130, 540, -190, 180], (x, z, s, r, put) => { if (s.d < 5 || s.rock > 0.6 || noise(x * 0.05 + 3, z * 0.05) < 0.55) return; put('cycad', 0.6 + r() * 0.75, 2.7); });
  place(203, 5200, [150, 620, -620, 20], (x, z, s, r, put) => { if (s.d < 8 || steep(x, z) > 2.2) return; const far = smooth(-150, -330, z), grove = smooth(0.52, 0.66, noise(x * 0.016 + 8, z * 0.016 + 2)), head = s.rock * 0.25, edge = smooth(275, 215, x) * smooth(-25, -70, z) * 0.8; if (r() < max(edge, far * 0.75, grove * smooth(-60, -120, z), head)) put('conifer', 0.55 + r() * 0.6, 6); });
  // small groups by the river and at the edges give the open ground a middle distance
  for (const [k, [cx, cz, wide]] of [[246, -34, 15], [300, -46, 11], [352, -58, 18], [420, -34, 13], [214, 6, 12], [470, 78, 12]].entries()) { place(210 + k, 170, [cx - wide, cx + wide, cz - wide * 0.6, cz + wide * 0.6], (x, z, s, r, put) => { if (s.d > 4) put('conifer', 0.42 + r() * 0.6, 4); }); place(220 + k, 160, [cx - wide * 1.6, cx + wide * 1.6, cz - wide, cz + wide], (x, z, s, r, put) => { if (s.d > 2.5) put('treefern', 0.55 + r() * 0.6, 2.8); }); }
  place(204, 14000, [130, 560, -30, 100], (x, z, s, r, put) => { if (s.d < -0.8 || s.d > 3.2 || s.rock > 0.2) return; if (noise(x * 0.10 + 20, z * 0.10) > 0.52) put('horsetail', 0.7 + r() * 0.75, 0.5); });
  // coast: bare sand with driftwood, ferns and cycads holding the dunes behind it, horsetails at the lagoon's edge, trees on the headland
  place(301, 52000, [505, 900, 66, 215], (x, z, s, r, put) => { if (s.d < 4.5) return; const thick = dune(x, z); if (r() < 0.012 + 0.988 * thick) put('fern', 0.45 + r() * 0.55 + thick * 0.45, 0.95) || put('fern', 0.35 + r() * 0.3, 0.6); });
  place(302, 1500, [515, 880, 82, 200], (x, z, s, r, put) => { if (s.d < 8 || noise(x * 0.06, z * 0.06) < 0.5) return; put('cycad', 0.6 + r() * 0.8, 3); });
  place(303, 5000, [530, 700, 46, 96], (x, z, s, r, put) => { if (s.d < -0.7 || s.d > 1.6 || sea(x, z) < 14) return; if (noise(x * 0.09 + 5, z * 0.09) > 0.60) put('horsetail', 0.6 + r() * 0.6, 0.5); });
  place(304, 90, [575, 800, 24, 100], (x, z, s, r, put) => { if (s.d > 2.5) put('log', 0.35 + r() * 0.65, 14); });
  place(305, 9000, [430, 620, -330, 10], (x, z, s, r, put) => { if (s.rock < 0.5 || steep(x, z) > 1.3 || s.d < 9) return; if (r() < 0.2 + 0.8 * drifts(x, z)) put('fern', 0.6 + r() * 0.8, 1.5); else if (r() < 0.05) put('conifer', 0.45 + r() * 0.5, 5); });
  const all = out.filter((p) => spared(p, REACH[p.kind] * p.size)), rnd = random(501); // last, so that nothing above moves: trees along the foot of the southern mountains
  for (let i = 0; i < 2600; i++) { const x = lerp(-540, 900, rnd()), z = 236 + 75 * rnd() ** 1.5, size = 0.6 + rnd() * 0.75, turn = rnd() * PI * 2, pick = floor(rnd() * 19); if (rnd() > smooth(0.3, 0.6, noise(x * 0.022, z * 0.03 + 7)) || steep(x, z) > 2.8 || !room(x, z, 5.5)) continue; const p: Plant = { kind: 'conifer', x, y: min(height(x, z), height(x, z - size) + 0.3, height(x - size, z) + 0.3, height(x + size, z) + 0.3) - 0.4 /* no root in the air on the downhill side */, z, size, turn, look: (39.5 + pick * 3 + (floor(x / 42) + 42) % 3) / 97 }; /* one shape to a patch, as each shape is drawn separately */ all.push(p); add(p); }
  const tuft = random(502); // and after those, ferns on the shelf halfway up the fall's cliff and on its lip, either side of the water
  for (const [foot, top, gap] of [[6.5, 7.6, 0.36], [12.2, 13.9, 0.8]]) for (const side of [-1, 1]) for (let off = side < 0 ? 3.3 : 5.2; off < 12; off += gap * (0.6 + 0.8 * tuft())) {
    const x = FALL.x + side * off, size = 0.65 + 0.6 * tuft() ** 1.5, turn = tuft() * PI * 2, look = tuft(), back = 0.25 + tuft() * 0.5; let z = -139; while (z > -150 && height(x, z) < foot) z -= 0.1; z -= back;
    const y = min(height(x, z), height(x, z + 0.25), height(x - 0.25, z), height(x + 0.25, z)); if (y < foot - 0.2 || y > top || abs(setBack(x, z)) > 0.05 || !room(x, z, 0.3)) continue; const p: Plant = { kind: 'fern', x, y: y + 0.12 /* the drawn rock is coarser than this height, and stands a little proud of it here */, z, size, turn, look }; all.push(p); add(p); }
  return (cache = all);
}
export { layered, noise, random, REACH, WATER, type P, type Place, type Plant };
