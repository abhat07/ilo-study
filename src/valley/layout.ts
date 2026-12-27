// Where everything in the valley lies, as plain numbers: the ground's and water's grids and the plants. It takes seconds to work out, so layout.worker.ts does it
// off the page and remembers the answer. No drawing code here: importing three.js would put it in the workers too.
import { clamp, lerp, smooth } from './motion';
import { outside } from './river';
import { drifts, height, layered, noise, plants, range, sea, silt, spot, toAnimals, toNests, WATER, type Plant } from './world';

/** Lines of the ground's grid in one direction: the approved bend's own (300 of them, close in the middle), split where they are too far apart for the new places, then carried on ever more widely. */
function lines(middle: number, from: number, to: number, gap: number, ends: [number, number]) {
  const out: number[] = [], near = 105, far = 420; for (let i = 0; i < 300; i++) { const u = (i / 299) * 2 - 1; out.push(middle + near * u + (far - near) * u ** 5); }
  for (let x = out[0], w = 4; x > ends[0]; w *= x > from ? 1 : 1.13) out.unshift((x -= x > from ? gap : w)); for (let x = out[out.length - 1], w = 4; x < ends[1]; w *= x < to ? 1 : 1.13) out.push((x += x < to ? gap : w));
  return out.flatMap((x, i) => { const g = (out[i + 1] ?? x) - x, n = x > from && x < to ? Math.ceil(g / gap - 0.01) : 1; return Array.from({ length: Math.max(1, n) }, (_, k) => x + (g * k) / Math.max(1, n)); });
}
const XS = lines(-5, -470, 830, 1.7, [-1250, 1900]), ZS = lines(-10, -190, 140, 1.7, [-1400, 520]) /* nothing shows beyond the southern mountains */, BLOCK = 56;
/** The grid cut into blocks, so that only what the camera sees is drawn. `f` gets the first and last column and row of each. */
const blocks = <T>(f: (i0: number, i1: number, j0: number, j1: number) => T | undefined) => { const r: T[] = []; for (let j = 0; j < ZS.length - 1; j += BLOCK) for (let i = 0; i < XS.length - 1; i += BLOCK) { const t = f(i, Math.min(i + BLOCK, XS.length - 1), j, Math.min(j + BLOCK, ZS.length - 1)); if (t) r.push(t); } return r; };
/** A place turned and bent out of true. `layered` lies on a square grid, and where a patch is cut out of it at one height the patch shows the grid's straight sides. */
export const bent = (x: number, z: number, by = 24) => [x * 0.8 + z * 0.6 + (layered(x * 0.061 + 70, z * 0.061) - 0.5) * by + (noise(x * 0.27, z * 0.27 + 40) - 0.5) * by * 0.16, z * 0.8 - x * 0.6 + (layered(x * 0.061, z * 0.061 + 70) - 0.5) * by + (noise(x * 0.27 + 40, z * 0.27) - 0.5) * by * 0.16] as const;
interface Block { index: Uint32Array; box: number[] }
interface Pool { pos: Float32Array; edge: Float32Array; flow: Float32Array; salt: Float32Array; nor: Float32Array; index: Uint16Array; box: number[] }
export interface Land { pos: Float32Array; nor: Float32Array; edge: Float32Array; kind: Float32Array; cover: Float32Array; ground: Block[]; water: Pool[] }
/** Each point carries `shore`: metres from the water's edge (negative in it) and how gently the bank slopes; `cover`; and `kind`: sand, rock, metres of sea over it, share of river water. The water's `salt`: how far out at sea, share of river water, metres deep. The blocks share their points, so there are no seams. */
export function landNumbers(): Land {
  const w = XS.length, n = w * ZS.length, pos = new Float32Array(n * 3), edge = new Float32Array(n * 2), kind = new Float32Array(n * 4), cover = new Float32Array(n * 4); // litter, trodden by animals, damp hollows, low moss
  const wet = new Float64Array(n), soft = new Float64Array(n), salt = new Float64Array(n * 3), flow = new Float64Array(n * 2); // the same points again for the water
  for (let k = 0; k < n; k++) {
    const x = XS[k % w], z = ZS[Math.floor(k / w)], s = spot(x, z), v = s.leave, wall = range(x, z), up = smooth(0, 12, wall); wet[k] = s.d; soft[k] = s.soft; const river = s.sea ? silt(x, z) : 1, ground = height(x, z, s) + (1 - v) * (1 - s.soft) * 0.75 * smooth(-5.5, -9.5, s.d); /* the bend's bed is 0.75 m deeper on one side of its middle line than on the other: drawn as one slope, now that it can be seen */ salt.set([s.sea, river, Math.max(0, WATER - ground)], k * 3); flow.set(s.flow, k * 2); pos.set([x, ground, z], k * 3); edge.set([s.d, s.soft], k * 2); kind.set([s.sand, Math.max(s.rock, up), s.d < 0 ? s.sea * s.deep : x > 500 && s.d < 9 && s.rock < 0.05 ? -clamp(1 - sea(x, z) / 8, 0, 1) : 0, river], k * 4); /* the third: metres of sea over it, or below zero on the beach: -1 at the sea's edge, 0 8 m up. The last: how much of the water is the river's */ if (s.sea === 1 || z < -480 || z > 260) { cover.set([1 - 0.6 * up, 0, 0, up], k * 4); continue; }
    const wood = smooth(-150, -225, x), out = lerp(s.soft > 0.5 ? outside(x, z) : 1, wood, v), open = v * smooth(150, 200, x), way = s.soft > 0.5 ? toAnimals(x, z) : 99, [bx, bz] = bent(x, z), drift = lerp(layered(x * 0.13, z * 0.13) + (noise(x * 0.45 + 9, z * 0.45) - 0.5) * 0.22 + (layered(bx * 0.09, bz * 0.09) - 0.5) * 0.35 /* the ferns' own patches, with ragged edges */, 0.2 + 0.45 * drifts(x, z), open), clear = Math.min(way + open * (0.5 + (layered(x * 0.09 + 60, z * 0.09) - 0.42) * 11), toNests(x, z) < 6 ? Math.max(0, toNests(x, z)) : 99), /* growth creeps over the tracks here and there, or each would be a neat bare ring */ damp = smooth(0.5, 0.68, layered(bx * 0.06 + 40, bz * 0.085)), free = clear + (1 - v) * (layered(bx * 0.12 + 20, bz * 0.12) - 0.45) * 9; /* at the bend too */
    cover.set([clamp(Math.max((0.42 + 0.58 * smooth(0.28, 0.6, drift)) * smooth(0.6, 5.5, free), smooth(0.2, 0.8, out)) * smooth(s.soft > 0.5 ? 3 : 0.8, s.soft > 0.5 ? 8 : 3, s.d), 0, 1), smooth(2.6, 0.5, clear + (noise(x * 0.6, z * 0.6) - 0.5) * 1.4), damp * (1 - 0.8 * out) * (1 - s.sand), (0.35 + 0.65 * smooth(0.3, 0.62, layered(bx * 0.1 + 9, bz * 0.1))) * smooth(0.4, 4.5, free) * (1 - 0.55 * wood * v) * (1 - up) + up], k * 4);
  }
  const nor = new Float32Array(n * 3), y = (i: number, j: number) => pos[(j * w + i) * 3 + 1]; for (let j = 0; j < ZS.length; j++) for (let i = 0; i < w; i++) { const a = Math.max(0, i - 1), b = Math.min(w - 1, i + 1), c = Math.max(0, j - 1), d = Math.min(ZS.length - 1, j + 1), gx = (y(b, j) - y(a, j)) / (XS[b] - XS[a]), gz = (y(i, d) - y(i, c)) / (ZS[d] - ZS[c]), l = Math.hypot(gx, 1, gz); nor.set([-gx / l, 1 / l, -gz / l], (j * w + i) * 3); }
  const ground = blocks((i0, i1, j0, j1): Block => {
    const index: number[] = []; let lo = Infinity, hi = -Infinity; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const h = y(i, j); lo = Math.min(lo, h); hi = Math.max(hi, h); if (i < i1 && j < j1) { const a = j * w + i; index.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); } }
    return { index: Uint32Array.from(index), box: [XS[i0], lo, ZS[j0], XS[i1], hi, ZS[j1]] };
  });
  const water = blocks((i0, i1, j0, j1): Pool | undefined => {
    const row = i1 - i0 + 1, h = j1 - j0 + 1, at: number[] = [], shore: number[] = [], run: number[] = [], brine: number[] = [], index: number[] = [];
    for (let j = 0; j < h; j++) for (let i = 0; i < row; i++) { const k = (j0 + j) * w + i0 + i; at.push(XS[i0 + i], WATER, ZS[j0 + j]); shore.push(wet[k], soft[k]); run.push(flow[k * 2], flow[k * 2 + 1]); brine.push(salt[k * 3], salt[k * 3 + 1], salt[k * 3 + 2]); if (i && j) { const a = (j - 1) * row + i - 1, t = [a, a + row, a + 1, a + 1, a + row, a + row + 1]; if (t.some((v) => shore[v * 2] < 4)) index.push(...t); } }
    return index.length ? { pos: Float32Array.from(at), edge: Float32Array.from(shore), flow: Float32Array.from(run), salt: Float32Array.from(brine), nor: Float32Array.from(at, (_, k) => (k % 3 === 1 ? 1 : 0)), index: Uint16Array.from(index), box: [XS[i0], WATER, ZS[j0], XS[i1], WATER, ZS[j1]] } : undefined;
  });
  return { pos, nor, edge, kind, cover, ground, water };
}

// ---- plants, packed for the trip between worker and page. Full precision: rounding would change which shape a plant gets
const KINDS: Plant['kind'][] = ['conifer', 'treefern', 'cycad', 'fern', 'horsetail', 'snag', 'log'];
export const packPlants = (list: Plant[] = plants()) => Float64Array.from(list.flatMap((p) => [KINDS.indexOf(p.kind), p.x, p.y, p.z, p.size, p.turn, p.look]));
export const unpackPlants = (a: Float64Array): Plant[] => Array.from({ length: a.length / 7 }, (_, i) => { const k = i * 7; return { kind: KINDS[a[k]], x: a[k + 1], y: a[k + 2], z: a[k + 3], size: a[k + 4], turn: a[k + 5], look: a[k + 6] }; });
