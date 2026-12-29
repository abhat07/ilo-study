// Where everything in the valley lies, as plain numbers: the ground's and water's grids and the plants. It takes seconds to work out, so layout.worker.ts does it
// off the page and remembers the answer. No drawing code here: importing three.js would put it in the workers too.
import { clamp, lerp, smooth } from './motion';
import { outside, random } from './river';
import { bedNumbers, bent, damp as hollow, dip } from './bed';
export { bent };
import { drifts, height, layered, noise, mountain, plants, sea, setBack, silt, spot, toAnimals, toNests, WATER, type Plant } from './world';

/** Lines of the ground's grid in one direction: the approved bend's own (300 of them, close in the middle), split where they are too far apart for the new places, then carried on ever more widely. */
function lines(middle: number, from: number, to: number, gap: number, ends: [number, number]) {
  const out: number[] = [], near = 105, far = 420; for (let i = 0; i < 300; i++) { const u = (i / 299) * 2 - 1; out.push(middle + near * u + (far - near) * u ** 5); }
  for (let x = out[0], w = 4; x > ends[0]; w *= x > from ? 1 : 1.13) out.unshift((x -= x > from ? gap : w)); for (let x = out[out.length - 1], w = 4; x < ends[1]; w *= x < to ? 1 : 1.13) out.push((x += x < to ? gap : w));
  return out.flatMap((x, i) => { const g = (out[i + 1] ?? x) - x, n = x > from && x < to ? Math.ceil(g / gap - 0.01) : 1; return Array.from({ length: Math.max(1, n) }, (_, k) => x + (g * k) / Math.max(1, n)); });
}
/** More lines between those from `from` to `to`, `gap` apart, for the mountains: the nearer the camera can come, the closer. The old lines stay where they were, and so does the ground they draw. */
const fill = (a: number[], from: number, to: number, gap: number) => a.flatMap((x, i) => { const g = (a[i + 1] ?? x) - x, n = x >= from && x + g <= to ? Math.max(1, Math.ceil(g / gap)) : 1; return Array.from({ length: n }, (_, k) => x + (g * k) / n); });
const XS = fill(lines(-5, -470, 830, 1.7, [-1250, 1900]), -800, -540, 6), ZS = fill(fill(lines(-10, -190, 140, 1.7, [-1400, 520]) /* nothing shows beyond the southern mountains */, 222, 400, 3.2), -860, -617, 9), BLOCK = 56;
/** The grid cut into blocks, so that only what the camera sees is drawn. `f` gets the first and last column and row of each. */
const blocks = <T>(f: (i0: number, i1: number, j0: number, j1: number) => T | undefined) => { const r: T[] = []; for (let j = 0; j < ZS.length - 1; j += BLOCK) for (let i = 0; i < XS.length - 1; i += BLOCK) { const t = f(i, Math.min(i + BLOCK, XS.length - 1), j, Math.min(j + BLOCK, ZS.length - 1)); if (t) r.push(t); } return r; };
/** Trees for the mountains' forest, thick enough to hide the ground, standing on the ground as it is drawn. They start behind the ones in `plants`. */
function woods(pos: Float32Array, cover: Float32Array) {
  const r = random(7001), out: number[] = [], w = XS.length, cell = (a: number[], v: number) => { let lo = 0, hi = a.length - 2; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (a[m] <= v) lo = m; else hi = m - 1; } return lo; };
  const area = (x0: number, x1: number, z0: number, z1: number, gap: number) => { for (let z = z0; z < z1; z += gap) for (let x = x0; x < x1; x += gap) {
    const px = x + r() * gap, pz = z + r() * gap, size = 0.55 + 0.6 * r(), shade = r(), odds = r(), i = cell(XS, px), j = cell(ZS, pz), f = (px - XS[i]) / (XS[i + 1] - XS[i]), g = (pz - ZS[j]) / (ZS[j + 1] - ZS[j]), k = j * w + i, at = (a: Float32Array, n: number, o: number) => { const [p, q, s, t] = [a[k * n + o], a[(k + 1) * n + o], a[(k + w) * n + o], a[(k + w + 1) * n + o]]; return f + g < 1 ? p + (q - p) * f + (s - p) * g : t + (s - t) * (1 - f) + (q - t) * (1 - g); };
    if (at(cover, 4, 2) < 0.25 + 0.5 * odds) continue; out.push(px, at(pos, 3, 1) - 0.5, pz, size * lerp(0.6, 1, at(cover, 4, 2)), shade); } };
  area(-566, 1000, 262, 420, 5); area(-780, -566, -626, 420, 6); area(-780, 640, -830, -626, 7.5); return Float32Array.from(out);
}
/** `sort` says what its squares can show, for `groundMaterial`: 1 for rock, sand or mountains, 2 for water or beach, 4 for River bend's banks and mud, or their sum. */
interface Block { index: Uint32Array; box: number[]; sort: number }
interface Pool { pos: Float32Array; edge: Float32Array; flow: Float32Array; salt: Float32Array; nor: Float32Array; index: Uint16Array; box: number[] }
export interface Land { /** The mountains' own trees, five numbers each: x, y, z, size, shade */ woods: Float32Array; pos: Float32Array; nor: Float32Array; edge: Float32Array; kind: Float32Array; cover: Float32Array; ground: Block[]; water: Pool[]; /** how low plants lie at River bend (bed.ts) */ bed: Float32Array }
/** Each point carries `shore`: metres from the water's edge (negative in it) and how gently the bank slopes; `cover`; and `kind`: sand, rock, metres of sea over it, share of river water. The water's `salt`: how far out at sea, share of river water, metres deep. The blocks share their points, so there are no seams. */
export function landNumbers(): Land {
  const w = XS.length, n = w * ZS.length, pos = new Float32Array(n * 3), edge = new Float32Array(n * 2), kind = new Float32Array(n * 4), cover = new Float32Array(n * 4); // litter, trodden by animals, damp hollows, low moss
  const wet = new Float64Array(n), soft = new Float64Array(n), salt = new Float64Array(n * 3), flow = new Float64Array(n * 2); /* the same points again for the water */ const loose = new Float32Array(n); // scree
  for (let k = 0; k < n; k++) {
    const x = XS[k % w], z = ZS[Math.floor(k / w)], s = spot(x, z), v = s.leave, { y: wall, scree } = mountain(x, z), up = smooth(0, 12, wall); loose[k] = up * scree; wet[k] = s.d; soft[k] = s.soft; const river = s.sea ? silt(x, z) : 1, ground = height(x, z, s) + (1 - v) * (1 - s.soft) * 0.75 * smooth(-5.5, -9.5, s.d) - setBack(x, z) - (s.d > 0 ? dip(x, z, s) : 0); /* the bend's bed is 0.75 m deeper on one side of its middle line than on the other: drawn as one slope, now that it can be seen */ salt.set([s.sea, river, Math.max(0, WATER - ground)], k * 3); flow.set(s.flow, k * 2); pos.set([x, ground, z], k * 3); edge.set([s.d, s.soft], k * 2); kind.set([s.sand, Math.max(s.rock, up), s.d < 0 ? s.sea * s.deep : x > 500 && s.d < 9 && s.rock < 0.05 ? -clamp(1 - sea(x, z) / 8, 0, 1) : 0, river], k * 4); /* the third: metres of sea over it, or below zero on the beach: -1 at the sea's edge, 0 8 m up. The last: how much of the water is the river's */ if (s.sea === 1 || z < -480 || z > 260) { cover.set([1 - 0.6 * up, 0, 0, up], k * 4); continue; }
    if (x > 380 && s.rock > 0.03) kind[k * 4 + 1] = Math.max(s.rock, smooth(0.04, 0.3, s.rock + (layered(x * 0.12, z * 0.12) - 0.43) * 0.3)); /* where the sea cliff runs down to the plain, broken rock shows through further than the cliff's own shape goes */ const wood = smooth(-150, -225, x), out = lerp(s.soft > 0.5 ? outside(x, z) : 1, wood, v), open = v * smooth(150, 200, x), way = s.soft > 0.5 ? toAnimals(x, z) : 99, [bx, bz] = bent(x, z), drift = lerp(layered(x * 0.13, z * 0.13) + (noise(x * 0.45 + 9, z * 0.45) - 0.5) * 0.22 + (layered(bx * 0.09, bz * 0.09) - 0.5) * 0.35 /* the ferns' own patches, with ragged edges */, 0.2 + 0.45 * drifts(x, z), open), clear = Math.min(way + open * (0.5 + (layered(x * 0.09 + 60, z * 0.09) - 0.42) * 11), toNests(x, z) < 6 ? Math.max(0, toNests(x, z)) : 99), /* growth creeps over the tracks here and there, or each would be a neat bare ring */ damp = hollow(x, z), free = clear + (1 - v) * (layered(bx * 0.12 + 20, bz * 0.12) - 0.45) * 9; /* at the bend too */
    cover.set([clamp(Math.max((0.42 + 0.58 * smooth(0.28, 0.6, drift)) * smooth(0.6, 5.5, free), smooth(0.2, 0.8, out)) * smooth(s.soft > 0.5 ? 3 : 0.8, s.soft > 0.5 ? 8 : 3, s.d), 0, 1), smooth(2.6, 0.5, clear + (noise(x * 0.6, z * 0.6) - 0.5) * 1.4), damp * (1 - 0.8 * out) * (1 - s.sand) * smooth(0.12, 0.03, s.rock) /* no puddles on the cliff */, (0.35 + 0.65 * smooth(0.3, 0.62, layered(bx * 0.1 + 9, bz * 0.1))) * smooth(0.4, 4.5, free) * (1 - 0.55 * wood * v) * (1 - up) + up], k * 4);
  }
  const nor = new Float32Array(n * 3), y = (i: number, j: number) => pos[(j * w + i) * 3 + 1]; for (let j = 0; j < ZS.length; j++) for (let i = 0; i < w; i++) { const x = XS[i], z = ZS[j], a = Math.max(0, i - 1), b = Math.min(w - 1, i + 1), c = Math.max(0, j - 1), d = Math.min(ZS.length - 1, j + 1); let gx = (y(b, j) - y(a, j)) / (XS[b] - XS[a]), gz = (y(i, d) - y(i, c)) / (ZS[d] - ZS[c]);
    if (kind[(j * w + i) * 4 + 1] > 0.3 && x > -566 && z < 232 && z > -626) { /* at a cliff the steepest of the six triangles round the point counts, or mud climbs the first metres of the wall in points */
      let most = [gx, gz]; const h = y(i, j), e = XS[b] - x, l = x - XS[a], s = ZS[d] - z, t = z - ZS[c]; for (const [p, q] of [[(y(b, j) - h) / e, (y(i, d) - h) / s], [(h - y(a, j)) / l, (y(a, d) - y(a, j)) / s], [(y(i, d) - y(a, d)) / l, (y(i, d) - h) / s], [(y(b, c) - y(i, c)) / e, (h - y(i, c)) / t], [(y(b, j) - h) / e, (y(b, j) - y(b, c)) / t], [(h - y(a, j)) / l, (h - y(i, c)) / t]]) if (Math.hypot(p, q) > Math.hypot(...most)) most = [p, q]; const m = Math.hypot(gx, gz), k = Math.hypot(...most) / m; [gx, gz] = m > 0.2 ? [gx * k, gz * k] /* its steepness, but facing the way the whole place does */ : most; }
    const l = Math.hypot(gx, 1, gz); nor.set([-gx / l, 1 / l, -gz / l], (j * w + i) * 3); }
  const by = (a: number[], i: number, d: number) => { let k = i; while (k > 0 && k < a.length - 1 && Math.abs(a[k] - a[i]) < Math.abs(d)) k += Math.sign(d); return k; };
  for (let j = 0; j < ZS.length; j++) for (let i = 0; i < w; i++) { // forest where the slope holds soil and no stones fall, thinning towards the tops; hollows are darker
    const k = j * w + i, x = XS[i], z = ZS[j]; if (x > -566 && z < 232 && z > -626) continue; const up = kind[k * 4 + 1], scree = loose[k]; if (!up || (x > 380 && sea(x, z) < 0)) continue; const h = pos[k * 3 + 1], hollow = (y(by(XS, i, 9), j) + y(by(XS, i, -9), j) + y(i, by(ZS, j, 9)) + y(i, by(ZS, j, -9))) / 4 - h;
    /* here `cover` holds litter, scree, forest, and how open the place is */ cover[k * 4 + 1] = scree; cover[k * 4 + 2] = up * smooth(0.60, 0.76, nor[k * 3 + 1] + clamp(hollow, -3, 3) * 0.03 + (layered(x * 0.05, z * 0.05) - 0.43) * 0.3) * (1 - smooth(0.1, 0.5, scree)) * smooth(112, 70, h + (layered(x * 0.03, z * 0.03 + 9) - 0.43) * 70); cover[k * 4 + 3] = lerp(1, clamp(0.62 - hollow * 0.11, 0, 1), up);
  }
  /** Whether the squares round a point can show rock, or water; a little early, as pictures are worked out just past a square's edges too. The mountains' edge is ragged by up to 5 m. */
  const sortOf = (k: number, x: number, z: number) => +(kind[k * 4] + kind[k * 4 + 1] > 0.005 || Math.max(-566 - x, z - 232, -626 - z) > -6) + 2 * +(edge[k * 2] < 1 || kind[k * 4 + 2] !== 0) + 4 * +(x > -160 && x < 124 && z > -112 && z < 93);
  const ground = blocks((i0, i1, j0, j1): Block[] => {
    const index: number[][] = Array.from({ length: 8 }, () => []); let lo = Infinity, hi = -Infinity; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const h = y(i, j); lo = Math.min(lo, h); hi = Math.max(hi, h); if (i < i1 && j < j1) { const a = j * w + i; index[sortOf(a, XS[i], ZS[j]) | sortOf(a + 1, XS[i + 1], ZS[j]) | sortOf(a + w, XS[i], ZS[j + 1]) | sortOf(a + w + 1, XS[i + 1], ZS[j + 1])].push(a, a + w, a + 1, a + 1, a + w, a + w + 1); } }
    return index.flatMap((n, sort) => (n.length ? [{ index: Uint32Array.from(n), box: [XS[i0], lo, ZS[j0], XS[i1], hi, ZS[j1]], sort }] : []));
  }).flat();
  const water = blocks((i0, i1, j0, j1): Pool | undefined => {
    const row = i1 - i0 + 1, h = j1 - j0 + 1, at: number[] = [], shore: number[] = [], run: number[] = [], brine: number[] = [], index: number[] = [];
    for (let j = 0; j < h; j++) for (let i = 0; i < row; i++) { const k = (j0 + j) * w + i0 + i; at.push(XS[i0 + i], WATER, ZS[j0 + j]); shore.push(wet[k], soft[k]); run.push(flow[k * 2], flow[k * 2 + 1]); brine.push(salt[k * 3], salt[k * 3 + 1], salt[k * 3 + 2]); if (i && j) { const a = (j - 1) * row + i - 1, t = [a, a + row, a + 1, a + 1, a + row, a + row + 1]; if (t.some((v) => shore[v * 2] < 4)) index.push(...t); } }
    return index.length ? { pos: Float32Array.from(at), edge: Float32Array.from(shore), flow: Float32Array.from(run), salt: Float32Array.from(brine), nor: Float32Array.from(at, (_, k) => (k % 3 === 1 ? 1 : 0)), index: Uint16Array.from(index), box: [XS[i0], WATER, ZS[j0], XS[i1], WATER, ZS[j1]] } : undefined;
  });
  return { pos, nor, edge, kind, cover, ground, water, bed: bedNumbers(), woods: woods(pos, cover) };
}

// ---- plants, packed for the trip between worker and page. Full precision: rounding would change which shape a plant gets
const KINDS: Plant['kind'][] = ['conifer', 'treefern', 'cycad', 'fern', 'horsetail', 'snag', 'log'];
export const packPlants = (list: Plant[] = plants()) => Float64Array.from(list.flatMap((p) => [KINDS.indexOf(p.kind), p.x, p.y, p.z, p.size, p.turn, p.look]));
export const unpackPlants = (a: Float64Array): Plant[] => Array.from({ length: a.length / 7 }, (_, i) => { const k = i * 7; return { kind: KINDS[a[k]], x: a[k + 1], y: a[k + 2], z: a[k + 3], size: a[k + 4], turn: a[k + 5], look: a[k + 6] }; });
