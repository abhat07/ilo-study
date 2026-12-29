// The plants: shapes built here from one sheet of leaf pictures (art/valley/scene/leaves.py), drawn many at a time, with lighter shapes further away.
import * as THREE from 'three';
import { lerp, smooth } from './motion';
import { layered, leave, plants, random, spot, toAnimals, toHerds, type Plant } from './world';
import { dull, once } from './thrift';
import { bronze, FRESH as OLIVE, TURNED, within, YIELD } from './bed';

const V3 = THREE.Vector3, { cos, sin, PI, max, min } = Math, WHITE = new THREE.Color(1, 1, 1), MOSS = new THREE.Color(0.55, 0.95, 0.3);
/** Where each picture sits on the sheet: left, bottom, width, height. Its stalk is on the left. Same numbers as leaves.py. */
const SHEET = { fern: [0, 0.755, 1, 0.24], treefern: [0, 0.4775, 1, 0.265], cycad: [0, 0.2555, 1, 0.214], monkey: [0, 0.005, 0.46, 0.24], spray: [0.5, 0.005, 0.385, 0.24], tail1: [0.88, 0.103, 0.11, 0.044], tail2: [0.88, 0.1575, 0.114, 0.0425], tail3: [0.88, 0.048, 0.114, 0.045], /* only the outer part of a frond, for small ferns: fewer, coarser leaflets, which still show when the plant is a few dozen pixels wide */ fernlet: [0.44, 0.797, 0.55, 0.156], bladelet: [0.6, 0.268, 0.39, 0.19], plumelet: [0.55, 0.49, 0.45, 0.24] } as const;
type Pic = keyof typeof SHEET;
/** Collects triangles. Colour carries soft shading; bend is how far the wind moves a point. */
export class Shape {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; col: number[] = []; bend: number[] = []; idx: number[] = [];
  point(p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, c: THREE.Color, b: number) { this.pos.push(p.x, p.y, p.z); this.nor.push(n.x, n.y, n.z); this.uv.push(u, v); this.col.push(c.r, c.g, c.b); this.bend.push(b); return this.pos.length / 3 - 1; }
  /** A leaf picture on a bent strip. `rise` is its angle at the stalk, `drop` how far it has curved down by the tip (radians), `fold` lifts its sides into a V, `roll` tips it over. */
  frond(pic: Pic, at: THREE.Vector3, yaw: number, rise: number, drop: number, long: number, o: { wide?: number; segs?: number; fold?: number; roll?: number; tint?: THREE.Color; shade?: [number, number]; soft?: number; heart?: THREE.Vector3; sag?: number } = {}) {
    const [u0, v0, uw, vh] = SHEET[pic], segs = o.segs ?? 5, half = ((o.wide ?? 1) * long * vh) / uw / 2, side = new V3(sin(yaw), 0, cos(yaw)), p = at.clone(), across = (o.fold ?? 0) !== 0 ? 3 : 2, [s0, s1] = o.shade ?? [0.5, 1], tint = o.tint ?? new THREE.Color(1, 1, 1), trim = (t: number) => pic === 'fernlet' ? lerp(0.96, 0.12, t) : pic === 'plumelet' ? lerp(1, 0.36, t * t) : pic === 'bladelet' ? lerp(1, 0.8, t) : pic !== 'fern' ? 1 : t === 0 && segs > 3 ? 0.5 : min(1, 1.1 - 0.48 * t - 0.5 * t * t) /* the strip follows the frond's outline: clear picture costs as much to draw as leaf */; let row: number[] = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, a = rise - drop * t ** (o.sag ?? 1.25), d = new V3(cos(a) * cos(yaw), sin(a), -cos(a) * sin(yaw)); if (i) p.addScaledVector(d, long / segs);
      const up = new V3().crossVectors(side, d).normalize(), s = side.clone().applyAxisAngle(d, o.roll ?? 0), n = up.applyAxisAngle(d, o.roll ?? 0), c = tint.clone().multiplyScalar(lerp(s0, s1, min(1, t * 1.6))), now: number[] = [];
      for (let k = 0; k < across; k++) {
        const w = ((k / (across - 1)) * 2 - 1) * trim(t), q = p.clone().addScaledVector(s, w * half).addScaledVector(n, Math.abs(w) * half * (o.fold ?? 0)), nn = n.clone().addScaledVector(s, -w * (o.fold ?? 0) * 0.8); if (nn.y < 0) nn.negate();
        if (o.heart) nn.lerp(q.clone().sub(o.heart).normalize(), o.soft ?? 0.5); now.push(this.point(q, nn.normalize(), u0 + t * uw, v0 + ((1 - w) / 2) * vh, c, (o.heart ? 0.2 : 0) + t * t * long));
      }
      if (i) for (let k = 0; k < across - 1; k++) this.idx.push(row[k], row[k + 1], now[k], row[k + 1], now[k + 1], now[k]); row = now;
    }
  }
  /** A round, slightly uneven stem through points with given thickness. Bark repeats every metre. */
  stem(pts: THREE.Vector3[], r: number[], sides: number, o: { rough?: number; tint?: (t: number) => number; flare?: number; seed?: number; cap?: boolean; /** how deeply the foot is fluted, the same for any number of sides */ flute?: number; /** bark repeats up the trunk, each metre */ grain?: number; hue?: THREE.Color; /** metres up to which one side is mossy */ moss?: number; /** how mossy a lying stem is on top */ top?: number } = {}) {
    const rnd = random(o.seed ?? 3), lobes = Array.from({ length: sides }, () => 1 + (rnd() - 0.5) * (o.rough ?? 0.15)); let row: number[] = [], run = 0;
    pts.forEach((p, i) => {
      const d = pts[min(i + 1, pts.length - 1)].clone().sub(pts[max(i - 1, 0)]).normalize(), s = new V3().crossVectors(d, Math.abs(d.y) > 0.9 ? new V3(1, 0, 0) : new V3(0, 1, 0)).normalize(), u = new V3().crossVectors(d, s), now: number[] = []; if (i) run += p.distanceTo(pts[i - 1]); const g = o.tint?.(i / (pts.length - 1)) ?? 1;
      for (let k = 0; k <= sides; k++) { const a = (k / sides) * PI * 2, lobe = 1 + (lobes[k % sides] - 1) * (1 + (o.flare ?? 0) * max(0, 1 - i / 2)) + (o.flute ?? 0) * (sin(a * 5 + (o.seed ?? 0)) + 0.6 * sin(a * 8 + 1)) / (1 + run), green = o.moss ? max(0, cos(a)) * max(0, 1 - run / o.moss) : o.top ? min(1, o.top * smooth(0.1, 0.75, -sin(a) + 0.35 * sin(run * 2.3 + (o.seed ?? 0)) + 0.2 * sin(run * 6.1 + a * 2))) : 0, shade = new THREE.Color(g, g, g).multiply(o.hue ?? WHITE).lerp(MOSS, green * 0.75), n = s.clone().multiplyScalar(cos(a)).addScaledVector(u, sin(a)); now.push(this.point(p.clone().addScaledVector(n, r[i] * lobe), n, (k / sides) * max(1, Math.round(r[0] * 5)), run * (o.grain ?? 0.5), shade, 0)); }
      if (i) for (let k = 0; k < sides; k++) this.idx.push(row[k], row[k + 1], now[k], row[k + 1], now[k + 1], now[k]); row = now;
      if (o.cap && i === pts.length - 1) { const c = this.point(p.clone().addScaledVector(d, r[i] * 0.3), d, 0.5, run * 0.5, new THREE.Color(g, g, g), 0); for (let k = 0; k < sides; k++) this.idx.push(now[k], now[k + 1], c); }
    });
  }
  build() { const g = new THREE.BufferGeometry(), f = (n: string, a: number[], k: number) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); f('position', this.pos, 3); f('normal', this.nor, 3); f('uv', this.uv, 2); f('color', this.col, 3); f('bend', this.bend, 1); g.setIndex(this.idx); return g; }
}
const v = (x: number, y: number, z: number) => new V3(x, y, z), C = (r: number, g: number, b: number) => new THREE.Color(r, g, b);
const DEAD = C(1.9, 0.72, 0.42), OLD = C(1.9, 1.05, 0.6), HUSK = C(1.7, 0.95, 0.75), STRAW = C(1.4, 0.98, 1.05), RUSTY = C(1.38, 0.95, 0.6), FRESH = C(1.3, 1.2, 0.85);
/** How bronze a fern has turned, 0 to 1: whole drifts away from the water, and here and there a single plant. */
const sere = (p: Plant) => { const lone = (p.look * 53) % 1 > 0.92 ? 0.7 : 0, drift = leave(p.x, p.z) < 0.5 ? 0 : smooth(0.46, 0.62, layered(p.x * 0.028 + 20, p.z * 0.036 + 7)) * smooth(5, 22, spot(p.x, p.z).d) * (0.35 + 0.65 * ((p.look * 29) % 1)); return max(lone, drift); };
/** At River bend a plant takes the low bed's colours, so that tall and low ones are of a piece. `leafy`'s own tint is divided out. */
const toned = (p: Plant, much: number, l: number, was: THREE.Color) => { if (!much) return was; const t = min(1, max(0, bronze(p.x, p.z) + ((p.look * 53) % 1 - 0.5) * 0.7)), dead = (p.look * 17) % 1 > 0.94; return was.lerp(dead ? C(2 * l, 0.62 * l, 0.6 * l) : C((l * lerp(OLIVE[0], TURNED[0], t)) / 1.3, (l * lerp(OLIVE[1], TURNED[1], t)) / 1.42, l * lerp(OLIVE[2], TURNED[2], t)), much * (p.kind === 'fern' ? 1 : 0.6)); };
interface Look { leaf: Shape; wood: Shape }
const GOLD = 2.39996;
/** The boughs of a conifer, from one list for both shapes: the light one leaves out every other bough and draws the rest wider and straight, so the outline stays the same. */
function boughs(leaf: Shape, r: () => number, at: (t: number) => THREE.Vector3, far: boolean, o: { n: number; from: number; to: number; reach: number; gaps: number; heart: number; tint?: THREE.Color }) {
  if (o.to > 0.95) for (const yaw of [0.4, 2]) leaf.frond('spray', at(o.to - 0.02), yaw, 1.45, 0, 1.1, { segs: 1, wide: 0.8, tint: o.tint }); // the growing tip
  for (let i = 0; i < o.n; i++) {
    const q = ((i + 0.5) / o.n) ** 0.88, inner = i % 5 === 4 /* short ones hide the trunk */, yaw = i * GOLD + (r() - 0.5) * 0.5, y = lerp(o.from, o.to, q) + (r() - 0.5) * 0.012, tier = 0.86 + 0.2 * sin(q * 41 + yaw), l = (0.72 + o.reach * (1 - q) ** 0.8) * tier * (0.74 + r() * 0.42) * min(1, 0.55 + q * 5) * (inner ? 0.55 : 1), rise = (inner ? -0.45 : lerp(-0.12, 0.95, q ** 2.2)) + (r() - 0.5) * 0.22, drop = lerp(0.6, 0.25, q), roll = (r() - 0.5) * 0.8, gone = r() < o.gaps, light = lerp(0.85, 1.12, q);
    if (gone || (far && i % 2)) continue;
    leaf.frond('spray', at(y), yaw, far ? rise - drop * 0.55 : rise, far ? 0 : drop, l, { segs: far ? 1 : 2, wide: (far ? 2 : 1.35) * (inner ? 1.4 : 1), fold: -0.65, shade: [(far ? 0.55 : 0.22) * light, 1.22 * light], heart: at(y - o.heart), soft: 0.5, roll, tint: o.tint });
  }
}
/** A conifer's trunk through [height, radius] pairs, dark inside the crown, which starts at `crown`. Light shapes keep the foot, the crown's start and the tip. */
function trunk(wood: Shape, at: (t: number) => THREE.Vector3, far: boolean, all: [number, number][], crown: number, o: { flute: number; grain?: number; hue: THREE.Color; moss: number; seed: number }) {
  const rows = far ? all.filter((_, i) => [0, 2, 4, 5, all.length - 1].includes(i)) : all; wood.stem(rows.map(([t]) => at(t)), rows.map(([, r]) => r), far ? 6 : 14, { ...o, rough: 0, tint: (k) => { const t = rows[Math.round(k * (rows.length - 1))][0]; return t <= crown ? 1.05 : 0.6; } });
}
/** Dead broken branches on the bare part of a trunk. `thick` is the trunk's radius there. */
function stubs(wood: Shape, r: () => number, at: (t: number) => THREE.Vector3, from: number, to: number, far: boolean, thick: number) {
  for (let i = 0; i < 12; i++) { if (far && i % 2) { r(); r(); r(); r(); continue; } const a = i * GOLD + r(), l = 0.35 + 1.5 * r() ** 2, b = at(lerp(from, to, (i + r()) / 12)).add(v(cos(a) * thick * 0.7, 0, sin(a) * thick * 0.7)), tip = b.clone().add(v(cos(a) * l, l * (r() - 0.55) * 0.6, sin(a) * l)); wood.stem([b, tip], [0.032, 0.01], far ? 2 : 3, { rough: 0, tint: () => 1.15 }); }
}
/** Exported for the test that keeps `berth` in gaze.ts as wide as the trunks. */
export const shapes: Record<string, (far: boolean, seed: number) => Look> = {
  fern(far, seed) {
    // three ages: full grown, young with tips still curled, and old, sitting on a skirt of its own dead fronds
    const leaf = new Shape(), r = random(seed), age = seed === 18 ? 'young' : seed === 25 ? 'old' : 'grown', n = far ? 6 : age === 'grown' ? 11 : 10, dead = far ? (age === 'old' ? 1 : 0) : { young: 0, grown: 2, old: 4 }[age];
    for (let i = 0; i < n; i++) {
      const q = i / n, brown = i < dead, long = brown ? 0.8 + r() * 0.3 : (age === 'young' ? 0.7 : 0.95) + r() * 0.35 - 0.22 * q; // the newest stand in the middle and are shorter
      leaf.frond('fern', v(0, 0.04, 0), i * GOLD + r() * 0.6, brown ? 0.3 - r() * 0.2 : lerp(age === 'young' ? 0.95 : 0.55, 1.35, q) + (r() - 0.5) * 0.25, brown ? 0.45 + r() * 0.3 : lerp(1.55, 0.95, q) + (r() - 0.5) * 0.4, long, { segs: far ? 2 : 4, fold: far ? 0 : 0.18, wide: (far ? 2.05 : 1.75) * (0.85 + r() * 0.3), tint: brown ? (i % 2 ? DEAD : HUSK) : age === 'young' ? FRESH : age === 'old' && i % 3 === 0 ? RUSTY : undefined, shade: brown ? [0.35, 0.85] : [0.28, 1.08], roll: (r() - 0.5) * 0.45 });
    }
    if (age === 'young' && !far) for (let i = 0; i < 3; i++) leaf.frond('fern', v(cos(i * GOLD) * 0.05, 0.03, sin(i * GOLD) * 0.05), i * GOLD + r(), 1.5, 5.2, 0.42 + r() * 0.22, { segs: 6, wide: 0.42, sag: 2.6, tint: FRESH, shade: [0.5, 1] }); // croziers
    return { leaf, wood: new Shape() };
  },
  treefern(far, seed) {
    const leaf = new Shape(), wood = new Shape(), r = random(seed), tall = 2.5, lean = v((r() - 0.5) * 0.5, 0, (r() - 0.5) * 0.5), pts = [0, 0.3, 0.7, 1].map((t) => v(lean.x * t * t, tall * t - 0.15, lean.z * t * t)), top = pts[3].clone(), n = far ? 11 : 21;
    // a mantle of brown fibre, widest at the foot, set with the stubs of old fronds and closed at the top by a woolly bud
    const own = random(seed + 90), hue = C(1.12, 0.86, 0.64), bud = [0.1, 0.2].map((y) => top.clone().add(v(0, y, 0))); wood.stem(far ? [pts[0], pts[2], pts[3], bud[1]] : [...pts, ...bud], far ? [0.29, 0.2, 0.22, 0.07] : [0.27, 0.19, 0.17, 0.2, 0.17, 0.07], far ? 4 : 11, { rough: 0.3, tint: (t) => 1.05 - 0.3 * t, seed, hue, cap: !far });
    if (!far) for (let i = 0; i < 90; i++) { const t = lerp(0.22, 1, (i + own()) / 90), a = i * GOLD, b = v(lean.x * t * t, tall * t - 0.15, lean.z * t * t), d = v(cos(a), 0, sin(a)), l = 0.04 + own() * 0.07; wood.stem([b.clone().addScaledVector(d, 0.13), b.clone().addScaledVector(d, 0.19 + l * 0.5).add(v(0, l * 1.6, 0))], [0.036, 0.02], 4, { rough: 0, tint: (k) => 0.6 + 0.7 * k, hue }); }
    for (let i = 0; i < n; i++) { const q = i / n; leaf.frond('treefern', top, i * GOLD + r() * 0.3, lerp(0.35, 1.15, q) + (r() - 0.5) * 0.12, lerp(1.0, 1.35, r()), 1.75 + r() * 0.45, { segs: far ? 2 : 6, fold: far ? 0 : 0.12, wide: far ? 1.3 : 1.1, shade: [0.3, 1.05], heart: top.clone().add(v(0, -0.9, 0)), soft: 0.35, roll: (r() - 0.5) * 0.25 }); }
    for (let i = 0; i < (far ? 6 : 9); i++) leaf.frond('treefern', top.clone().add(v(0, -0.08, 0)), i * GOLD + 1 + r(), -0.55 - r() * 0.3, 0.75, 1.15 + r() * 0.5, { segs: far ? 1 : 3, wide: far ? 0.95 : 0.7, tint: DEAD, shade: [0.3, 0.75] });
    return { leaf, wood };
  },
  cycad(far, seed) {
    const leaf = new Shape(), wood = new Shape(), r = random(seed), tall = 0.45 + r() * 0.5, top = v(0, tall, 0), n = far ? 13 : 28;
    wood.stem([v(0, -0.1, 0), v(0, tall * 0.5, 0), top], [0.24, 0.23, 0.17], far ? 6 : 11, { rough: 0.25, tint: () => 0.5, seed, cap: true });
    for (let i = 0; i < n; i++) { const q = i / n, old = i < (far ? 2 : 5); leaf.frond('cycad', top, i * GOLD + r() * 0.3, old ? 0.05 : lerp(0.3, 1.32, q) + (r() - 0.5) * 0.12, old ? 0.9 : 0.55 + r() * 0.45, 1.3 + r() * 0.35, { segs: far ? 2 : 5, fold: far ? 0 : 0.42, wide: far ? 1.25 : 1.1, tint: old ? OLD : undefined, shade: [0.38, 1.05], sag: 1.6 }); }
    return { leaf, wood };
  },
  monkey(far, seed) { // monkey puzzle: bare trunk, then rope-like branches in rings. Seeds 11, 18, 25: a round crown, a flat old umbrella, and one with gaps
    const leaf = new Shape(), wood = new Shape(), r = random(seed), age = ((seed - 11) / 7) % 3, tall = 17, lean = (r() - 0.5) * 1.2, at = (t: number) => v(lean * t * t, tall * t - 0.3, lean * 0.4 * t), bare = [0.34, 0.72, 0.5][age], rows = [11, 7, 9][age], reach = [3.3, 4.6, 3.9][age];
    trunk(wood, at, far, [[0, 0.66], [0.025, 0.47], [0.07, 0.41], [0.2, 0.36], [bare, lerp(0.38, 0.25, bare)], [bare + 0.12, 0.23], [0.9, 0.12], [1, 0.05]], bare, { flute: 0.1, hue: C(0.98, 1.02, 1.04), moss: 4, seed });
    for (let j = 0; j < rows; j++) { const q = j / (rows - 1), y = lerp(bare, 0.985, q ** 0.85), n = 8, long = reach * (age === 1 ? lerp(1, 0.42, q ** 2.2) : lerp(0.8, 1, min(1, q * 4)) * lerp(1, 0.34, max(0, q - 0.25) / 0.75)), heart = at(y - 0.1);
      for (let i = 0; i < n; i++) { const gone = r() < (age === 2 ? 0.3 : q < 0.25 ? 0.25 : 0.06), yaw = ((i + (j % 2) / 2) / n) * PI * 2 + (r() - 0.5) * 0.4, l = long * (0.8 + r() * 0.35), rise = lerp(-0.3, age === 1 ? 0.6 : 0.85, q ** 1.4) + (r() - 0.5) * 0.16, curl = lerp(0.65, 0.1, q); if (gone || (far && (i * 3 + j) % 8 > 4)) continue;
        for (let k = 0; k < 2; k++) leaf.frond('monkey', at(y), yaw + (k ? 0.12 : 0), rise + (far ? curl * 0.5 : 0), far ? 0 : -curl, l, { segs: far ? 1 : 3, wide: far ? 1.6 : 1.15, roll: k ? 1.25 : 0.1, shade: [far ? 0.5 : 0.26, 1.2], heart, soft: 0.55, sag: 1.6 }); } }
    stubs(wood, r, at, 0.16, bare, far, 0.38);
    return { leaf, wood };
  },
  spire(far, seed) { // redwood-like: drooping boughs in loose tiers. Seeds 11, 18, 25: full almost to the ground, a tall bare trunk, and an old one with a dead top
    const leaf = new Shape(), wood = new Shape(), r = random(seed), age = ((seed - 11) / 7) % 3, tall = 20, at = (t: number) => v(sin(t * 3 + seed) * 0.25 * t, tall * t - 0.3, 0), from = [0.11, 0.36, 0.24][age], to = [0.985, 0.985, 0.93][age];
    trunk(wood, at, far, [[0, 0.95], [0.02, 0.68], [0.05, 0.55], [0.13, 0.47], [from, lerp(0.47, 0.3, from)], [from + 0.12, 0.3], [0.7, 0.2], [0.93, 0.07], [1, 0.03]], from, { flute: 0.13, grain: 0.2, hue: [C(1.1, 0.95, 0.84), C(1.24, 0.93, 0.76), C(1.08, 1, 0.94)][age], moss: 5, seed });
    boughs(leaf, r, at, far, { n: [164, 136, 134][age], from, to, reach: [3.5, 3.2, 3.7][age], gaps: [0.04, 0.12, 0.24][age], heart: 0.05 });
    stubs(wood, r, at, 0.13, from + 0.06, far, 0.45); if (age === 2) stubs(wood, r, at, 0.9, 0.98, far, 0.1);
    return { leaf, wood };
  },
  young(far, seed) { // a conifer of any kind in its first years: a bushy cone down to the ground
    const leaf = new Shape(), wood = new Shape(), r = random(seed), at = (t: number) => v(sin(t * 4) * 0.2 * t, 15 * t - 0.3, 0);
    wood.stem([0, 0.3, 1].map(at), [0.36, 0.24, 0.03], far ? 4 : 7, { tint: () => 0.8, seed });
    boughs(leaf, r, at, far, { n: 100, from: 0.05, to: 0.985, reach: 4.6, gaps: 0.05, heart: 0.08, tint: C(1.12, 1.12, 0.9) });
    return { leaf, wood };
  },
  horsetail(far, seed) {
    const leaf = new Shape(), r = random(seed), all = 13;
    for (let i = 0; i < all; i++) { // two in three are bare jointed stems, a few together in one picture; the rest are feathery; and last year's lean brown at the edge of the clump
      const a = i * GOLD + r(), d = ((i + 0.5) / all) ** 0.5 * 0.52, old = i > all - 3, soft = i % 3 === 1, pic = soft ? 'tail1' : i % 2 ? 'tail2' : 'tail3', yaw = r() * PI, l = (soft ? 0.7 : 0.95) + r() * (soft ? 0.45 : 0.6), lean = (r() - 0.35) * 0.3, rise = old ? 0.75 + r() * 0.4 : PI / 2 - 0.05 - r() * 0.12, wide = soft ? 0.55 : 0.68;
      if (!(far && i % 6 === 5)) for (let k = 0; k < (far ? 1 : 2); k++) leaf.frond(pic, v(cos(a) * d, -0.05, sin(a) * d), old ? a * -1 : yaw, rise, lean, l, { segs: far ? 1 : 2, wide: far ? wide * 1.75 : wide, roll: k * PI / 2, shade: [0.4, 1.1], tint: old ? STRAW : undefined, heart: v(0, -0.6, 0), soft: 0.6 });
    }
    return { leaf, wood: new Shape() };
  },
  snag(_far, seed) { // a dead conifer standing on its roots, as in the user's wetland painting
    const wood = new Shape(), r = random(seed), grey = (t: number) => 1.05 + 0.25 * t;
    wood.stem([v(0, 0.75, 0), v(0.05, 1.5, 0.04), v(0.18, 3.6, 0.1), v(0.12, 6, 0.25), v(0.4, 8.2, 0.3), v(0.34, 9, 0.42)], [0.72, 0.5, 0.42, 0.33, 0.22, 0.07], 13, { rough: 0.5, tint: grey, seed, cap: true });
    for (let i = 0; i < 11; i++) { const a = (i / 11) * PI * 2 + r() * 0.4, l = 1.3 + r() * 1.5, w = (r() - 0.5) * 0.9, d = (k: number, y: number, s = 0) => v(cos(a + s) * k, y, sin(a + s) * k); wood.stem([d(0.18, 1.25), d(0.5, 0.75 + r() * 0.2), d(0.85, 0.3 + r() * 0.12, w * 0.15), d(l * 0.75, 0.06, w * 0.4), d(l * 1.15, -0.28, w * 0.7)], [0.3, 0.23, 0.17, 0.11, 0.04], 7, { rough: 0.4, tint: (t) => 1 - 0.35 * t, seed: seed + i }); }
    for (let i = 0; i < 7; i++) { const y = 3 + i * 0.85, a = i * GOLD, l = 0.5 + r() * 1.5, b = v(0.16, y, 0.15); wood.stem([b, b.clone().add(v(cos(a) * l * 0.5, l * 0.16, sin(a) * l * 0.5)), b.clone().add(v(cos(a + 0.2) * l, l * 0.1 + r() * 0.5, sin(a + 0.2) * l))], [0.11, 0.07, 0.02], 5, { tint: grey, seed: seed + 40 + i }); }
    return { leaf: new Shape(), wood };
  },
  rotten(_far, seed) { // a log on the forest floor: red, half sunk, mossy on top, broken off at one end and with its roots at the other
    const wood = new Shape(), r = random(seed), hue = C(1.45, 0.92, 0.66), tint = (t: number) => 0.8 + 0.25 * sin(t * 19 + seed);
    wood.stem([v(-2.9, 0.26, 0.1), v(-2.3, 0.2, 0.06), v(-1.4, 0.15, -0.02), v(-0.4, 0.12, -0.1), v(0.7, 0.1, 0), v(1.7, 0.07, 0.09), v(2.5, 0.05, 0.06), v(2.75, 0.02, 0.04)], [0.36, 0.38, 0.35, 0.34, 0.31, 0.28, 0.24, 0.12], 14, { rough: 0.4, tint, hue, seed, cap: true, top: 1 });
    for (let i = 0; i < 9; i++) { const a = (i / 9) * PI * 2, l = 0.4 + r() * 0.75; wood.stem([v(-2.7, 0.25, 0.1), v(-3, 0.25 + sin(a) * l * 0.5, 0.1 + cos(a) * l * 0.5), v(-3.05 - r() * 0.4, 0.25 + sin(a + 0.2) * l, 0.1 + cos(a + 0.2) * l * 1.1)], [0.2, 0.11, 0.025], 6, { rough: 0.4, tint, hue, seed: seed + i }); }
    for (let i = 0; i < 16; i++) { const x = lerp(-2.2, 3.1, r()), z = (r() < 0.5 ? -1 : 1) * (0.3 + r() * 0.35), a = r() * PI, l = 0.08 + r() * 0.2; wood.stem([v(x, 0.02, z), v(x + cos(a) * l, 0.03, z + sin(a) * l)], [0.05, 0.025], 4, { rough: 0.5, tint: () => 1.15, hue, seed: seed + 20 + i }); } // crumbled pieces beside it
    for (const [x, a, l] of [[-0.6, 0.9, 0.5], [0.9, 2.1, 0.35]]) wood.stem([v(x, 0.25, 0), v(x + l * 0.4, 0.25 + sin(a) * l * 0.6, cos(a) * l * 0.5)], [0.09, 0.04], 5, { tint, hue, seed: seed + 9, cap: true });
    return { leaf: new Shape(), wood };
  },
  log(_far, seed) {
    const wood = new Shape(), r = random(seed), g = () => 0.85; wood.stem([v(-2.9, 0.3, 0.1), v(-2.2, 0.22, 0.05), v(0, 0.16, -0.08), v(1.8, 0.12, 0.08), v(2.9, 0.1, 0.02)], [0.3, 0.34, 0.31, 0.25, 0.16], 11, { rough: 0.35, tint: g, seed, cap: true });
    for (let i = 0; i < 7; i++) { const a = (i / 7) * PI * 2, l = 0.28 + r() * r() * 0.6; wood.stem([v(-2.7, 0.28, 0.1), v(-3, 0.28 + sin(a) * l * 0.5, 0.1 + cos(a) * l * 0.5), v(-3.1 - r() * 0.3, 0.28 + sin(a) * l, 0.1 + cos(a) * l * 1.1)], [0.2, 0.15, 0.07], 6, { rough: 0.4, tint: g, seed: seed + i }); }
    for (const [x, a, l] of [[-0.6, 0.9, 0.5], [0.9, 2.1, 0.35], [1.9, 0.5, 0.7]]) wood.stem([v(x, 0.2, 0), v(x + l * 0.4, 0.2 + sin(a) * l * 0.6, cos(a) * l * 0.5), v(x + l * 0.8, 0.2 + sin(a) * l, cos(a) * l)], [0.11, 0.06, 0.02], 5, { tint: g, seed: seed + 9 });
    return { leaf: new Shape(), wood };
  },
};

const PHYS = THREE.ShaderChunk.lights_physical_pars_fragment, LIT = 'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );';
if (!PHYS.includes(LIT)) throw new Error('three.js changed its lighting code: leaves need a new way to let light through');
/** Light from behind shows through a leaf, in its colour only. It must not reach the shine, which blows up from behind. */
const SHINE = (through: number) => PHYS.replace(LIT, `reflectedLight.directDiffuse += ( irradiance + ${through.toFixed(2)} * saturate( .25 - dot( geometryNormal, directLight.direction ) ) * directLight.color ) * diffuseBRDF * ( 1.0 - F );`);
export const wind = { value: 0 };
/** Shared by everything that grows: light shines through leaves, tips move a little, and leaves keep their fullness when small. */
export function leafy(m: THREE.MeshStandardMaterial, through: number, /** plants that bend away from animals */ gives?: Record<string, THREE.IUniform>) {
  if (gives) m.defines = { ...m.defines, GIVES: '' };
  m.onBeforeCompile = (s) => {
    s.uniforms.wind = wind; Object.assign(s.uniforms, gives);
    s.vertexShader = `attribute float bend; uniform float wind;
      #ifdef GIVES
        uniform sampler2D press; uniform vec2 pressAt; varying float vShade;
      #endif\n${s.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 stand = instanceMatrix[3].xyz; float gust = sin(wind * .55 + stand.x * .07 + stand.z * .05) * .5 + .6;
        transformed.xz += bend * .022 * gust * vec2(sin(wind * 1.7 + stand.x * 1.3 + position.y * 1.1 + position.x), cos(wind * 1.35 + stand.z * 1.7 + position.z)); transformed.y += bend * .012 * gust * sin(wind * 2.1 + position.x * 3. + stand.x);
        #ifdef GIVES
          ${YIELD}
        #endif
      #endif`);
    s.fragmentShader = `#ifdef GIVES\nvarying float vShade;\n#endif\n${s.fragmentShader}`.replace('#include <color_fragment>', '#include <color_fragment>\n#ifdef GIVES\ndiffuseColor.rgb *= 1. - .32 * vShade;\n#endif').replace('#include <lights_physical_pars_fragment>', SHINE(through)).replace('#include <shadowmap_pars_fragment>', once('vViewPosition.z > 26.')).replace('#include <lights_fragment_maps>', dull('true'))
      .replace('#include <alphatest_fragment>', `{ vec2 px = max(abs(dFdx(vMapUv)), abs(dFdy(vMapUv))) * 2048.; diffuseColor.a *= 1. + max(0., log2(max(px.x, px.y))) * .10; diffuseColor.a *= vMapUv.y < .25 ? smoothstep(.7, 3., vViewPosition.z) : 1.; /* conifer boughs thin out right at the lens, or a few needles fill the picture */ }\n#include <alphatest_fragment>`);
  }; return m;
}
/** The camera and the animal it follows, x and z, and how much the forest trees between the two give way. Never in free flight: there a tree ahead would vanish (`give` in gaze.ts). They keep their shadows. */
export const sight = { value: new THREE.Vector4() }, giving = { value: 0 };
/** For a patch while it changes: from no plants to light shapes to detailed ones (`soft.x` from 0 to 1 to 2), or a tall one (`soft.y`) that may give way. Worn only then, because a material that can drop points is dearer to draw. */
export function parting(m: THREE.MeshStandardMaterial, detailed: boolean) {
  const first = m.onBeforeCompile; m.customProgramCacheKey = () => `parting${detailed}${first.toString()}`;
  m.onBeforeCompile = (s, r) => {
    first.call(m, s, r); s.uniforms.sight = sight; s.uniforms.giving = giving;
    s.vertexShader = `attribute vec2 soft; uniform vec4 sight; uniform float giving; varying float vGone, vStage;\n${s.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
      vGone = 0.; vStage = soft.x;
      #ifdef USE_INSTANCING
        vec2 way = sight.xy - sight.zw, from = instanceMatrix[3].xz - sight.zw; float far = max(length(way), .01), k = dot(from, way) / far, off = abs(from.x * way.y - from.y * way.x) / far, wide = 6. + max(0., far + 4. - k) * .32, turn = fract(sin(dot(instanceMatrix[3].xz, vec2(12.99, 78.23))) * 43758.5) * .4;
        vGone = soft.y * smoothstep(turn, turn + .6, giving) * smoothstep(2., 4., k) * smoothstep(far + 8., far + 5., k) * smoothstep(wide + 2., wide, off);
      #endif`).replace('#include <project_vertex>', '#include <project_vertex>\nif (vGone > .996) gl_Position = vec4(2., 2., 2., 1.); /* gone completely: never painted at all */');
    s.fragmentShader = `varying float vGone, vStage;\n${s.fragmentShader}`.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      { float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); if (vGone > .004 && vGone > grain) discard; if (${detailed ? 'grain >= vStage - 1.' : 'vStage > 1. ? grain < vStage - 1. : grain >= vStage'}) discard; }`);
  }; return m;
}
const CELL = 26, /** metres across */ BLOCK = 130, SWITCH: Record<string, number> = { fern: 28, horsetail: 28, treefern: 40, cycad: 38, monkey: 42, spire: 42, young: 42, snag: 999, log: 999, rotten: 999 };
/** Dresses one mesh for a change, or back. Meanwhile it has its own copy of the shape, which adds the patch's `soft`; all the rest of the time patches share one, as three.js goes over every shape in every frame (own ones for all cost about 0.5 ms). */
function dress(o: THREE.InstancedMesh, soft?: THREE.InstancedBufferAttribute) {
  const u = o.userData; if (soft && !u.own) { const g = u.shape as THREE.BufferGeometry, own = (u.own = new THREE.BufferGeometry()); for (const [n, a] of Object.entries(g.attributes)) own.setAttribute(n, a); own.setIndex(g.index); own.setAttribute('soft', soft); own.boundingSphere = g.boundingSphere; }
  o.material = soft ? u.soft : u.plain; o.geometry = soft ? u.own : u.shape;
}
/** Seconds a patch takes to change from light shapes to detailed ones. */
const CHANGE = 0.6;
interface Cell { at: THREE.Vector3; near: THREE.InstancedMesh[]; far: THREE.InstancedMesh[]; swap: number; end: number; /** 0 no plants, 1 light shapes, 2 detailed ones, and on the way between them */ stage: number; soft: THREE.InstancedBufferAttribute; tall: boolean; distant: boolean; mirrored: boolean; small: boolean }
/** Patches of one plant next to each other, whose light shapes are drawn as one while none of them needs anything else. Each thing drawn costs the processor time, and looking across the valley there were 3,600. */
interface Block { cells: Cell[]; far: THREE.InstancedMesh[] }
export class Flora {
  readonly group = new THREE.Group(); private cells: Cell[] = []; private blocks: Block[] = [];
  /** `relief` makes both materials; far plants get them without surface relief, which is too small to see there. `soft`: the ones worn while something changes. */
  constructor(make: (relief: boolean, soft: boolean, gives?: boolean) => { leaf: THREE.MeshStandardMaterial; wood: THREE.MeshStandardMaterial }, /** height of the ground as it is drawn */ ground: (x: number, z: number) => number) {
    const mats = { close: [make(true, false), make(true, true)], away: [make(false, false), make(false, true)], /* at River bend, where animals wade through them */ giving: [make(true, false, true), make(true, true, true)] };
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = v(0, 1, 0), sort = new Map<string, Plant[]>(), blocks = new Map<string, Cell[]>();
    for (const p of plants()) { const name = p.kind === 'conifer' ? (p.size < 0.45 ? 'young' : p.look < 0.38 ? 'monkey' : 'spire') : p.kind === 'log' && p.x < -150 ? 'rotten' : p.kind, kinds = name === 'snag' || name === 'log' || name === 'rotten' || name === 'young' ? 1 : 3, size = leave(p.x, p.z) < 0.5 ? CELL : CELL * 1.6, key = `${name},${Math.floor(p.look * 97) % kinds},${Math.floor(p.x / size)},${Math.floor(p.z / size)},${size}`; if (!sort.has(key)) sort.set(key, []); sort.get(key)!.push(p); }
    const made = new Map<string, { leaf?: THREE.BufferGeometry; wood?: THREE.BufferGeometry }>(), get = (name: string, k: string, far: boolean) => { const id = `${name}${k}${far}`; if (!made.has(id)) { const s = shapes[name](far, 11 + +k * 7); made.set(id, { leaf: s.leaf.idx.length ? s.leaf.build() : undefined, wood: s.wood.idx.length ? s.wood.build() : undefined }); } return made.get(id)!; };
    for (const [key, list] of sort) {
      const [name, k] = key.split(','), at = list.reduce((a, p) => a.add(v(p.x, 0, p.z)), v(0, 0, 0)).divideScalar(list.length), cell: Cell = { at, near: [], far: [], swap: name === 'fern' && within(at.x, at.z) > 0.5 ? 20 /* among the low plants there, the light shape will do sooner */ : SWITCH[name], end: name === 'fern' || name === 'horsetail' ? 230 : 9999, stage: NaN, soft: new THREE.InstancedBufferAttribute(new Float32Array(2), 2, false, list.length) /* one value for the whole patch */, distant: false, small: name === 'fern' && leave(list[0].x, list[0].z) >= 0.5, mirrored: !['fern', 'cycad'].includes(name) && list.some((p) => spot(p.x, p.z).d < 45), tall: list[0].x < (name === 'treefern' ? -235 : -30) && ['monkey', 'spire', 'young', 'treefern'].includes(name) /* between forest and bend the tree ferns are too low to be in the way */ };
      const trodden = ['fern', 'cycad', 'horsetail'].includes(name) && within(at.x, at.z) > 0 && list.some((p) => toHerds(p.x, p.z) < 2.5 || toAnimals(p.x, p.z) < 2.5); // only patches beside a trail need to bend
      for (const far of SWITCH[name] > 900 ? [false] : [false, true]) { const g = get(name, k, far); for (const part of ['leaf', 'wood'] as const) if (g[part]) {
        const [plain, soft] = mats[far ? 'away' : trodden ? 'giving' : 'close'], mesh = new THREE.InstancedMesh(g[part]!, plain[part], list.length); mesh.userData = { plain: plain[part], soft: soft[part], shape: g[part] }; mesh.castShadow = mesh.receiveShadow = true;
        list.forEach((p, i) => { const y = (p.kind === 'fern' || p.kind === 'cycad' || p.kind === 'horsetail') && within(p.x, p.z) ? ground(p.x, p.z) : p.y; mesh.setMatrixAt(i, m.compose(v(p.x, y, p.z), q.setFromAxisAngle(up, p.turn), v(p.size, p.size * (p.kind === 'conifer' ? 0.9 + ((p.look * 31) % 1) * 0.2 : 1), p.size))); const l = 0.78 + ((p.look * 7) % 1) * 0.42, w = (p.look * 13) % 1 + (leave(p.x, p.z) > 0.5 ? (layered(p.x * 0.035 + 50, p.z * 0.05) - 0.42) * 2.6 : 0) /* on the new land, whole patches are yellower or bluer */; const dry = name === 'fern' ? sere(p) : 0, bed = name === 'fern' || name === 'cycad' || name === 'horsetail' ? within(p.x, p.z) : 0; mesh.setColorAt(i, part === 'leaf' ? toned(p, bed, l, C(l * (0.92 + w * 0.35) * (1 + 0.36 * dry), l * (1 - 0.12 * dry), l * (0.95 - w * 0.2) * (1 - 0.1 * dry))) : name === 'log' && p.x > 500 ? C(l * 1.9, l * 1.85, l * 1.75) /* bleached driftwood */ : C(l, l, l)); });
        mesh.computeBoundingSphere(); (far ? cell.far : cell.near).push(mesh); this.group.add(mesh);
      } }
      this.cells.push(cell); if (cell.far.length) { const id = [name, k, cell.tall, cell.mirrored, cell.small, Math.floor(at.x / BLOCK), Math.floor(at.z / BLOCK)].join(); if (!blocks.has(id)) blocks.set(id, []); blocks.get(id)!.push(cell); }
    }
    for (const cells of blocks.values()) if (cells.length > 1) {
      const far = cells[0].far.map((one, i) => {
        const parts = cells.map((c) => c.far[i]), all = new THREE.InstancedMesh(one.geometry, one.material, parts.reduce((n, o) => n + o.count, 0)); let n = 0; all.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(all.count * 3), 3); all.boundingSphere = new THREE.Sphere().makeEmpty();
        for (const o of parts) { all.instanceMatrix.array.set(o.instanceMatrix.array, n * 16); all.instanceColor.array.set(o.instanceColor!.array, n * 3); all.boundingSphere.union(o.boundingSphere!); n += o.count; } all.castShadow = all.receiveShadow = true; this.group.add(all); return all;
      }); this.blocks.push({ cells, far });
    }
  }
  /** Pick the detailed or the light shape for each patch. A patch melts from one to the other in `dt` steps; with no time passing it changes at once. */
  update(eye: THREE.Vector3, dt: number) {
    for (const c of this.cells) {
      const d = c.at.distanceTo(eye), want = c.swap > 900 || d < c.swap ? 2 : d > c.end ? 0 : 1; c.distant = d > 600; if (c.small) for (const o of c.far) o.castShadow = d < 42; /* further off, a fern's own shadow is too small to see */
      const now = dt > 0 && c.stage >= 0 ? c.stage + Math.sign(want - c.stage) * min(Math.abs(want - c.stage), dt / CHANGE) : want; if (now !== c.stage) { c.stage = now; c.soft.setXY(0, now, +c.tall); c.soft.needsUpdate = true; }
    }
    for (const { cells: [c], far, cells } of this.blocks) if (c.small) for (const o of far) o.castShadow = cells.some((x) => x.far[0].castShadow);
    this.show(false);
  }
  /** The mirror in the river needs only what stands near it, in light shapes. Trees over 600 m off are lost in the haze and ripples, and drawing them took about 1 ms a frame looking west. */
  show(mirror: boolean) {
    for (const c of this.cells) {
      const on = c.stage > 0 && (!mirror || (c.mirrored && !c.distant)), only = c.swap > 900, near = only || (c.stage > 1 && !mirror), far = !only && (mirror || c.stage < 2), soft = (c.tall && giving.value > 0) || (!mirror && c.stage % 1 > 0);
      for (const o of c.near) { o.visible = near && on; dress(o, soft ? c.soft : undefined); } for (const o of c.far) { o.visible = far && on; dress(o, soft ? c.soft : undefined); }
    }
    for (const { cells, far } of this.blocks) { const whole = !(cells[0].tall && giving.value > 0) && cells.every((c) => (mirror ? c.stage > 0 && c.mirrored && !c.distant /* the mirror has light shapes only, near or far */ : c.stage === 1)); for (const o of far) o.visible = whole; if (whole) for (const c of cells) for (const o of c.far) o.visible = false; }
  }
  /** Puts every patch in the changing materials, or back, so that their programs too can be made before they are first needed. */
  wear(soft: boolean) { for (const c of this.cells) for (const o of [...c.near, ...c.far]) o.material = soft ? o.userData.soft : o.userData.plain; }
}
