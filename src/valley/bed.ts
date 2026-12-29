// How thickly low plants cover the ground, as plain numbers. One answer for everything that shows it: the plants themselves (low.ts), the ground under and beyond them (land.ts) and the green light on the animals' legs (animals.ts).
// To cover more of the valley, widen BED and `within`; the ground there also needs the BANKS shader (`sortOf` in layout.ts).
import { clamp, lerp, smooth } from './motion';
import { outside } from './river';
import { height, layered, noise, spot, toAnimals, toHerds, WATER, type Spot } from './world';

const { abs, floor, max, min } = Math;
/** The square of ground it is worked out for: its corner, metres between points, and points across and down. */
export const BED = { x: -166, z: -118, step: 1, w: 296, h: 216 };
/** Low plants at each point, 0 to 1; how bronze; damp margin, where horsetails and pebbles gather; height of the ground; room for tall ferns; and metres into a pool (`ponds`). */
export const PARTS = 6;
/** What the leaf sheet's green is multiplied by: deep olive where the bed is fresh, bronze-yellow where it has turned. The plants, the ground and the tall ferns share the two. */
export const FRESH = [1.12, 0.88, 0.7], TURNED = [1.68, 0.98, 0.62];
export const bronze = (x: number, z: number) => smooth(0.33, 0.66, layered(x * 0.032 + 20, z * 0.036 + 7) + (noise(x * 0.5 + 3, z * 0.5) - 0.5) * 0.14);
/** 1 at River bend, fading out at its edges as `here` does in land.ts. */
export const within = (x: number, z: number) => smooth(-158, -130, x) * smooth(122, 100, x) * smooth(-110, -95, z) * smooth(91, 75, z);
/** A place turned and bent out of true. `layered` lies on a square grid, and where a patch is cut out of it at one height the patch shows the grid's straight sides. */
export const bent = (x: number, z: number, by = 24) => [x * 0.8 + z * 0.6 + (layered(x * 0.061 + 70, z * 0.061) - 0.5) * by + (noise(x * 0.27, z * 0.27 + 40) - 0.5) * by * 0.16, z * 0.8 - x * 0.6 + (layered(x * 0.061, z * 0.061 + 70) - 0.5) * by + (noise(x * 0.27 + 40, z * 0.27) - 0.5) * by * 0.16] as const;
/** How deep in a hollow a place lies, before it is made into wet and dry. At the bend its outline is wobbled first: where the bending folds, a hollow had a long straight side. */
const level = (x: number, z: number) => { const k = 3.4 * within(x, z), [a, b] = k ? bent(x + (noise(x * 0.33 + 11, z * 0.33) - 0.5) * k, z + (noise(x * 0.33, z * 0.33 + 23) - 0.5) * k) : bent(x, z); return layered(a * 0.06 + 40, b * 0.085); };
/** Hollows that hold water after rain, 0 to 1. */
export const damp = (x: number, z: number) => smooth(0.5, 0.68, level(x, z));
/** Metres to the edge of the nearest pool at the bend, at each point of the grid: above zero in the water, at most 3 either way. Worked out as a distance, so that a rim is as wide on a steep side as on a flat one. */
function ponds() {
  const { w, h, step } = BED, at = new Float32Array(w * h), out = new Float32Array(w * h).fill(-3); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = BED.x + i * step, z = BED.z + j * step; at[j * w + i] = within(x, z) ? level(x, z) : 0; }
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const k = j * w + i, x = BED.x + i * step, z = BED.z + j * step; if (!at[k] || !at[k - 1] || !at[k + 1] || !at[k - w] || !at[k + w]) continue; const steep = Math.hypot(at[k + 1] - at[k - 1], at[k + w] - at[k - w]) / (2 * step); out[k] = clamp((at[k] - 0.605) / max(steep, 0.012), -3, 3) - 6 * smooth(0.15, 0.6, outside(x, z)); }
  return out;
}
const way = (x: number, z: number) => min(toAnimals(x, z), toHerds(x, z));
/** Metres the ground is drawn lower in a hollow. Never where animals tread: they stand on `height`, which doesn't know of it. */
export function dip(x: number, z: number, s: Spot, /** metres into a pool */ pond: number) { const here = within(x, z); if (!here) return 0; const k = here * smooth(-0.9, 0.35, pond) * smooth(6, 9, s.d); return k ? min(max(0, height(x, z, s) - WATER - 0.08) /* never below the river's surface, which reaches a little way under the bank */, 0.22 * k * smooth(0.6, 3, way(x, z))) : 0; }
/** The parts at one place. */
function lying(x: number, z: number, pond: number): number[] {
  const here = within(x, z); if (!here) return [0, 0.5, 0, 0, 0, pond]; const s = spot(x, z), y = height(x, z, s) - dip(x, z, s, pond); if (s.d < 0.2) return [0, 0.5, 0, y, 0, pond];
  const [bx, bz] = bent(x, z), rough = noise(x * 0.5 + 3, z * 0.5) - 0.5, inner = s.soft > 0.5, free = way(x, z), shore = inner ? smooth(1.2, 6.5, s.d + rough * 3 + (noise(x * 0.12, z * 0.12) - 0.5) * 5) : smooth(2.6, 4.6, s.d + rough * 1.5);
  const drift = lerp(0.2 /* a few in the open mud too */, 1, max(smooth(0.23, 0.53, layered(bx * 0.075 + 15, bz * 0.075) + rough * 0.2 + (noise(x * 0.21, z * 0.21 + 30) - 0.5) * 0.14), smooth(0.36, 0.56, layered(x * 0.13, z * 0.13) /* where the tall ferns stand: the same drifts as in river.ts */ + rough * 0.1))), dry = smooth(0.3, -0.25, pond + rough * 0.7), tongue = lerp(0.16, 1, max(smooth(0.35, 0.45, layered(bx * 0.045 + 80, bz * 0.1 + 30) + rough * 0.12), smooth(5, 2, free + rough * 4) * 0.85)) /* old floods left mud in long streaks, but not where the animals go: they stand in plants */;
  const margin = max(smooth(-1.4, -0.5, pond) * smooth(0.45, 0.05, pond), inner ? smooth(0.6, 1.6, s.d) * smooth(6, 3, s.d) * smooth(0.42, 0.6, noise(x * 0.14 + 20, z * 0.14)) : 0);
  return [here * clamp(shore * drift * dry * tongue + 0.6 * margin * dry * (inner ? 1 : shore), 0, 1), bronze(x, z), here * margin, y, here * smooth(0.5, 0.62, layered(bx * 0.11 + 70, bz * 0.11 + 8)) * lerp(0.25, 1, smooth(-0.5, 1.5, free)), pond];
}
export function bedNumbers(): Float32Array { const { w, h, step } = BED, out = new Float32Array(w * h * PARTS), pools = ponds(); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) out.set(lying(BED.x + i * step, BED.z + j * step, pools[j * w + i]), (j * w + i) * PARTS); return out; }
/** The parts between points, straight from the numbers: `lying` itself is too slow to ask for every plant. */
export function read(bed: Float32Array, x: number, z: number, out: number[] = []) {
  const { w, h, step } = BED, u = clamp((x - BED.x) / step, 0, w - 1.001), v = clamp((z - BED.z) / step, 0, h - 1.001), i = floor(u), j = floor(v), f = abs(u - i), g = abs(v - j), a = (j * w + i) * PARTS, b = a + w * PARTS;
  for (let k = 0; k < PARTS; k++) out[k] = lerp(lerp(bed[a + k], bed[a + PARTS + k], f), lerp(bed[b + k], bed[b + PARTS + k], f), g); return out;
}

/** Metres across that the picture of where animals press on the plants covers (`Press` in low.ts). */
export const WIDE = 80;
/** For a plant's shader, once `transformed` is worked out: it gives way to that picture. Wants `press`, `pressAt` and `vShade`. */
export const YIELD = `{ float stiff = step(.87, uv.x) * step(uv.y, .21); /* a horsetail */ vec3 root = instanceMatrix[3].xyz; mat3 stands = mat3(instanceMatrix); vec3 at = stands * transformed; /* horsetails tip over whole; ferns give way leaf by leaf */ vec2 where = (root.xz + at.xz * (1. - stiff) - pressAt) / ${WIDE.toFixed(1)} + .5; vec4 weight = textureLod(press, where, 0.) * step(max(abs(where.x - .5), abs(where.y - .5)), .495); /* rg: which way the fronds are pushed, b: one over the height left free, a: shade */
    float up = max(at.y, 0.), high = mix(up, .8, stiff), left = up / sqrt(1. + high * high * weight.b * weight.b), lean = length(weight.rg); vec2 to = weight.rg / max(1., lean); vec3 now = vec3(at.xz + to * ((up - left) * .8 + min(up, .5) * .45), at.y - up + left).xzy;
    transformed += (now - at) * stands / dot(stands[0], stands[0]); vShade = min(1., weight.a + min(.5, weight.b * .03)); }`;
