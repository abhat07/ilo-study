// The river bend as plain numbers: ground height, water, walking routes, standing spots and plant positions. No drawing code, so tests can check it.
// Metres, y up. The place was laid out to be seen from +z towards -z, though the view can be turned. The animals' terrace is exactly y = 0, because they can only walk on flat ground.
import { clamp, lerp, smooth } from './motion';

export type P = [number, number]; // x, z
const { abs, cos, floor, hypot, max, min, PI, sin } = Math;
export const random = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hash = (x: number, z: number) => { const s = sin(x * 127.1 + z * 311.7) * 43758.5453; return s - floor(s); };
/** Smooth noise, 0 to 1. */
export function noise(x: number, z: number) { const i = floor(x), j = floor(z), f = x - i, g = z - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v); }
export const layered = (x: number, z: number) => (noise(x, z) * 4 + noise(x * 2.1 + 7, z * 2.1) * 2 + noise(x * 4.3, z * 4.3 + 3)) / 7;

export const WATER = -0.28;
/** Middle of the river: from far left, behind the terrace, round its right-hand side and out towards the camera. */
const COURSE: P[] = [[-330, -215], [-215, -150], [-135, -108], [-80, -66], [-38, -39], [-4, -33], [26, -29], [44, -13], [48, 10], [52, 32], [70, 58], [110, 84], [180, 116], [300, 170]];
const LINE: P[] = [];
for (let i = 1; i < COURSE.length - 2; i++) for (let k = 0; k < 24; k++) {
  const t = k / 24, [a, b, c, d] = [COURSE[i - 1], COURSE[i], COURSE[i + 1], COURSE[i + 2]], f = (n: 0 | 1) => 0.5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t);
  LINE.push([f(0), f(1)]);
}
/** How far from the water's edge: negative in the river. `inner` is the terrace side. `along` is metres downstream. */
export function shore(x: number, z: number) {
  let best = Infinity, side = 1, at = 0, flow: P = [1, 0];
  for (let i = 0; i < LINE.length - 1; i++) {
    const [ax, az] = LINE[i], dx = LINE[i + 1][0] - ax, dz = LINE[i + 1][1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1), d = hypot(x - ax - dx * t, z - az - dz * t);
    if (d < best) { best = d; side = dx * (z - az) - dz * (x - ax); at = i + t; flow = [dx, dz]; }
  }
  const inner = side > 0, wobble = (noise(x * 0.11, z * 0.11) - 0.5) * 3 + (noise(x * 0.5, z * 0.5) - 0.5) * 0.7;
  return { d: best - 9.5 - wobble, inner, along: at, flow };
}

/** A walking route: a rounded loop, half-length `l`, corner radius `r`, turned by `a`. */
export interface Route { x: number; z: number; l: number; r: number; a: number; kind: string }
export const ROUTES: Route[] = [
  { x: -16, z: 14.5, l: 10, r: 9, a: 0, kind: 'triceratops' }, { x: -10, z: -8, l: 17, r: 8, a: 0, kind: 'baryonyx' }, { x: 22, z: 25, l: 8, r: 9, a: PI / 2, kind: 'triceratops' },
  { x: -16, z: 39.5, l: 13, r: 8, a: 0, kind: 'baryonyx' }, { x: -52, z: 15, l: 14, r: 8, a: PI / 2, kind: 'triceratops' },
];
export const lengthOf = (r: Route) => 4 * r.l + 2 * PI * r.r;
/** Point on a route, `s` metres round it (to the left, seen from above with x forward). */
export function on(r: Route, s: number): P {
  const L = lengthOf(r); let t = ((s % L) + L) % L, x: number, z: number;
  if (t < 2 * r.l) { x = -r.l + t; z = r.r; } else if ((t -= 2 * r.l) < PI * r.r) { x = r.l + r.r * sin(t / r.r); z = r.r * cos(t / r.r); } else if ((t -= PI * r.r) < 2 * r.l) { x = r.l - t; z = -r.r; } else { t -= 2 * r.l; x = -r.l - r.r * sin(t / r.r); z = -r.r * cos(t / r.r); }
  return [r.x + x * cos(r.a) + z * sin(r.a), r.z - x * sin(r.a) + z * cos(r.a)];
}
export const PATHS: P[][] = ROUTES.map((r) => { const n = Math.ceil(lengthOf(r)); return Array.from({ length: n }, (_, i) => on(r, (i / n) * lengthOf(r))); });

/** Who is here, in order: the first 10 are the usual herd, all 25 the speed test. `at` is metres round a route, or a standing spot [x, z, heading]. */
export interface Place { kind: string; route?: number; at: number | [number, number, number]; /** in a herd: metres to the left of the route. The first of a herd leads */ lane?: number }
export const PLACES: Place[] = [
  { kind: 'triceratops', route: 0, at: 6 }, { kind: 'baryonyx', route: 1, at: 22 }, { kind: 'triceratops', route: 0, at: 50 }, { kind: 'baryonyx', route: 1, at: 84 }, { kind: 'triceratops', at: [-13, 14.5, 0.25] },
  { kind: 'triceratops', route: 2, at: 34 }, { kind: 'baryonyx', at: [-21, -8, 0.15] }, { kind: 'baryonyx', route: 3, at: 60 }, { kind: 'triceratops', at: [-52, 9, 1.4] }, { kind: 'baryonyx', at: [6, 28, 2.2] },
  { kind: 'triceratops', route: 4, at: 10 }, { kind: 'triceratops', route: 4, at: 62 }, { kind: 'baryonyx', route: 1, at: 53 }, { kind: 'triceratops', route: 0, at: 74 }, { kind: 'triceratops', route: 2, at: 78 },
  { kind: 'baryonyx', route: 3, at: 10 }, { kind: 'baryonyx', route: 1, at: 112 }, { kind: 'triceratops', at: [22, 20, -1.3] }, { kind: 'baryonyx', at: [3, -8, 3.0] }, { kind: 'baryonyx', at: [-22, 39.5, 0.1] },
  { kind: 'triceratops', at: [-51, 22, -1.6] }, { kind: 'baryonyx', at: [-8, 39.5, 3.1] }, { kind: 'triceratops', route: 4, at: 90 }, { kind: 'triceratops', at: [12, 6, 0.9] }, { kind: 'baryonyx', at: [-40, -21, 0.35] },
];
const SPOTS = [...PATHS.flat(), ...PLACES.flatMap((p) => (typeof p.at === 'number' ? [] : [[p.at[0], p.at[1]] as P]))], BOX = [min(...SPOTS.map((p) => p[0])) - 16, max(...SPOTS.map((p) => p[0])) + 16, min(...SPOTS.map((p) => p[1])) - 16, max(...SPOTS.map((p) => p[1])) + 16];
/** Metres to the nearest place an animal's hips can be; 99 when more than 10 or so. Standing animals count as 3.5 m closer: their length reaches out from the spot. */
export function toAnimals(x: number, z: number) {
  if (x < BOX[0] || x > BOX[1] || z < BOX[2] || z > BOX[3]) return 99; // well away from all of them
  let b = Infinity; for (const p of PATHS) for (const [a, c] of p) b = min(b, hypot(x - a, z - c));
  for (const p of PLACES) if (typeof p.at !== 'number') b = min(b, hypot(x - p.at[0] - cos(p.at[2]) * 1.2, z - p.at[1] + sin(p.at[2]) * 1.2) - 3.5);
  return b;
}
/** 0 on the level terrace, rising to 1 outside it: only there may the ground go up or down. */
export const outside = (x: number, z: number) => { const e = hypot(max(0, abs(x + 14) - 38) / 1, max(0, abs(z - 15) - 26) / 1); return smooth(12, 34, e + (noise(x * 0.06, z * 0.06) - 0.5) * 6); };
export function height(x: number, z: number, s = shore(x, z)) {
  const { d, inner } = s;
  if (d < 0) return WATER - min(1.7, -d * (inner ? 0.1 : 0.34)); // shelving inside the bend, deep under the cut bank
  const far = hypot(x, z), hills = smooth(110, 290, far) * (10 + 26 * layered(x * 0.011, z * 0.011)); // ridges that close the view
  if (inner) { const up = WATER * max(0, 1 - d / 5.5) ** 2, o = outside(x, z); return up + smooth(5, 14, d) * o * (0.9 * layered(x * 0.07, z * 0.07) + 1.8 * smooth(0.3, 1, o)) + hills * smooth(8, 60, d); }
  const top = 1.5 + 1.1 * noise(x * 0.05, z * 0.05), cut = 1.6 + 2.2 * noise(x * 0.17 + 9, z * 0.17); // worn into bays and noses
  return WATER + (top - WATER) * (1 - max(0, 1 - d / cut) ** 2) + smooth(2, 45, d) * 2.4 * layered(x * 0.035, z * 0.035) + (noise(x * 0.6, z * 0.6) - 0.5) * 0.3 * smooth(0.4, 3, d) + hills * smooth(4, 60, d);
}

/** Plants. `size` multiplies the model; `tall` ones are kept off the camera's side of the terrace. */
export interface Plant { kind: 'conifer' | 'treefern' | 'cycad' | 'fern' | 'horsetail' | 'snag' | 'log'; x: number; y: number; z: number; size: number; turn: number; look: number }
export const REACH: Record<Plant['kind'], number> = { conifer: 0.9, treefern: 1.7, cycad: 1.6, fern: 0.95, horsetail: 0.4, snag: 1.5, log: 3.2 }; // metres from the stem that an animal must not enter, at size 1
let cache: Plant[] | undefined;
export function plants(): Plant[] {
  if (cache) return cache;
  const out: Plant[] = [], rnd = random(7), grid = new Map<string, Plant[]>(), key = (x: number, z: number) => `${floor(x / 6)},${floor(z / 6)}`;
  const room = (x: number, z: number, gap: number) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const p of grid.get(key(x + i * 6, z + j * 6)) ?? []) if (hypot(p.x - x, p.z - z) < gap) return false; return true; };
  const put = (kind: Plant['kind'], x: number, z: number, size: number, gap: number, lift = 0) => {
    if (!room(x, z, gap) || toAnimals(x, z) < 2.9 + REACH[kind] * size) return false; // the quick question first
    const p = { kind, x, y: height(x, z) + lift, z, size, turn: rnd() * PI * 2, look: rnd() }; out.push(p); const k = key(x, z); grid.set(k, [...(grid.get(k) ?? []), p]); return true;
  };
  const scatter = (tries: number, x0: number, x1: number, z0: number, z1: number, f: (x: number, z: number, s: ReturnType<typeof shore>) => void) => { for (let i = 0; i < tries; i++) { const x = lerp(x0, x1, rnd()), z = lerp(z0, z1, rnd()); f(x, z, shore(x, z)); } };
  // dead wood first: a few big, chosen pieces that lead the eye
  put('snag', 38, -46, 1.15, 3); put('snag', 43.5, -42.5, 0.8, 2); put('snag', -70, -33, 1, 3); put('log', 36, 2, 1, 3, 0.05); put('log', -44, -33, 0.9, 3, 0.05); put('log', 9, -51, 1, 3);
  scatter(9000, -230, 230, -240, -20, (x, z, s) => { // forest across the river, thick at the back, open where the bank is seen
    if (s.inner || s.d < 4) return; const wood = layered(x * 0.03 + 5, z * 0.03);
    if (s.d > 7 && rnd() < (wood - 0.28) * 2.2) put('conifer', x, z, 0.6 + rnd() * 0.6, 4.6);
    else if (s.d < 70 && rnd() < 0.5) put('treefern', x, z, 0.7 + rnd() * 0.6, 2.8);
  });
  scatter(8000, -260, -62, -190, 70, (x, z, s) => { if (!s.inner || s.d < 9 || outside(x, z) < 0.5) return; if (rnd() < 0.55) { if (z < 34) put('conifer', x, z, 0.55 + rnd() * 0.55, 5); } else put('treefern', x, z, 0.7 + rnd() * 0.5, 3); });
  scatter(700, 62, 190, -30, 60, (x, z, s) => { if (s.inner || s.d < 6) return; if (rnd() < 0.5 && z < 25) put('conifer', x, z, 0.6 + rnd() * 0.5, 6); else put('treefern', x, z, 0.7 + rnd() * 0.5, 3.4); });
  scatter(2600, -80, 50, -40, 66, (x, z, s) => { if (!s.inner || s.d < 6) return; const patch = noise(x * 0.09 + 3, z * 0.09); if (patch > 0.42) put('cycad', x, z, 0.65 + rnd() * 0.5, 2.6); });
  scatter(46000, -95, 95, -75, 70, (x, z, s) => { // low ferns in drifts, never even
    if (s.d < (s.inner ? 4.5 : 1.6)) return; const drift = layered(x * 0.13, z * 0.13); if (rnd() < 0.16 + 0.84 * smooth(0.30, 0.54, drift)) put('fern', x, z, 0.6 + rnd() * 0.75, 0.8) || put('fern', x, z, 0.3 + rnd() * 0.3, 0.5);
  });
  scatter(16000, -90, 80, -72, 66, (x, z, s) => { if (s.d < -0.6 || s.d > (s.inner ? 4 : 1.2)) return; if (noise(x * 0.16 + 20, z * 0.16) > 0.55) put('horsetail', x, z, 0.7 + rnd() * 0.6, 0.5); });
  return (cache = out);
}
