// What lies loose on the forest floor: shed sprays, dead fronds, twigs, cones, fallen branches, and the roots round the big trunks. Scenery only: not in plants(), so animals and the camera take no notice of it.
import * as THREE from 'three';
import { Shape } from './flora';
import { height, layered, leave, plants, random, spot, toAnimals, toHerds, toNests, type Plant } from './world';

const V3 = THREE.Vector3, { abs, cos, sin, PI, hypot, floor, max, min } = Math, GOLD = 2.39996;
const v = (x: number, y: number, z: number) => new V3(x, y, z), C = (r: number, g: number, b: number) => new THREE.Color(r, g, b);
const RUST = C(5.2, 0.95, 0.75), DRY = C(3.4, 1.05, 0.9), WOOD = C(1.25, 1.05, 0.86), DARK = C(1.2, 0.92, 0.72);
/** Metres from the camera at which each kind has shrunk to nothing, and how far it spreads from its middle at size 1. */
export const LIES = { sprays: { far: 30, wide: 0.75 }, fronds: { far: 38, wide: 1.1 }, twigs: { far: 26, wide: 0.7 }, branch: { far: 40, wide: 1.3 }, roots: { far: 46, wide: 2.1 }, stalks: { far: 34, wide: 0.7 } } as const;
export type Kind = keyof typeof LIES;
/** One small heap of each kind. Everything starts at the ground, so it can shrink into it. */
const shapes: Record<Kind, (s: Shape, r: () => number) => void> = {
  sprays(s, r) { for (let i = 0; i < 9; i++) { const a = i * GOLD, d = 0.6 * r() ** 0.5, l = 0.3 + r() * 0.32; s.frond('spray', v(cos(a) * d, 0.012 + 0.006 * i, sin(a) * d), r() * PI * 2, 0.12 + r() * 0.2, 0.3 + r() * 0.35, l, { segs: 2, wide: 0.85, fold: -0.12, roll: (r() - 0.5) * 0.5, tint: (r() < 0.65 ? RUST : DRY).clone().multiplyScalar(0.75 + r() * 0.5), shade: [0.7, 1.05] }); } },
  fronds(s, r) { for (let i = 0; i < 3; i++) s.frond('treefern', v((r() - 0.5) * 0.7, 0.02 + i * 0.02, (r() - 0.5) * 0.7), i * GOLD + r(), 0.3, 0.6, 1 + r() * 0.5, { segs: 4, wide: 0.75, fold: -0.15, roll: (r() - 0.5) * 0.5, tint: i ? DRY : RUST, shade: [0.45, 0.95] }); },
  stalks(s, r) { for (let i = 0; i < 7; i++) s.frond(i % 2 ? 'tail2' : 'tail3', v((r() - 0.5) * 0.9, 0.02 + i * 0.012, (r() - 0.5) * 0.9), r() * PI * 2, 0.05 + r() * 0.12, 0.15, 0.6 + r() * 0.5, { segs: 1, wide: 0.7, roll: (r() - 0.5) * 0.4, tint: C(1.6, 1, 0.95).multiplyScalar(0.55 + r() * 0.5), shade: [0.6, 1] }); }, // dead horsetails, fallen at the marsh's edge
  twigs(s, r) {
    for (let i = 0; i < 9; i++) { const a = r() * PI * 2, x = (r() - 0.5) * 1.1, z = (r() - 0.5) * 1.1, l = 0.15 + r() * 0.4, b = a + (r() - 0.5), t = 0.006 + r() * 0.009; s.stem([v(x, t, z), v(x + cos(a) * l * 0.5, t + r() * 0.03, z + sin(a) * l * 0.5), v(x + (cos(a) + cos(b)) * l * 0.5, t, z + (sin(a) + sin(b)) * l * 0.5)], [t, t * 0.9, t * 0.4], 3, { rough: 0, hue: WOOD, tint: () => 0.8 + r() * 0.5 }); }
    for (let i = 0; i < 5; i++) { const a = r() * PI * 2, x = (r() - 0.5) * 1.2, z = (r() - 0.5) * 1.2, k = 0.7 + r() * 0.6, d = v(cos(a), 0, sin(a)), at = (t: number) => v(x, 0.024 * k, z).addScaledVector(d, t * k); s.stem([at(0), at(0.012), at(0.03), at(0.034), at(0.052), at(0.056), at(0.075)], [0.006, 0.024, 0.027, 0.021, 0.023, 0.017, 0.004].map((q) => q * k), 7, { rough: 0.25, hue: C(1.7, 1.05, 0.62), tint: (t) => (Math.round(t * 6) % 2 ? 1.25 : 0.7), seed: i }); } // cones: rings of scales
  },
  branch(s, r) {
    const pts = [v(-1.2, 0.03, 0), v(-0.5, 0.07, 0.08), v(0.3, 0.05, 0), v(1.1, 0.03, -0.14)]; s.stem(pts, [0.05, 0.042, 0.032, 0.012], 6, { hue: WOOD, tint: () => 0.95, seed: 4, cap: true, top: 0.8 });
    for (let i = 0; i < 9; i++) { const t = 0.15 + (i / 9) * 0.8, b = pts[min(2, floor(t * 3))].clone().lerp(pts[min(3, floor(t * 3) + 1)], (t * 3) % 1), side = i % 2 ? 1 : -1, l = 0.22 + r() * 0.4; s.stem([b, b.clone().add(v(l * 0.45, 0.02 + r() * 0.08, side * l * 0.5)), b.clone().add(v(l * 0.8, r() * 0.12, side * l))], [0.018, 0.012, 0.004], 3, { rough: 0, hue: WOOD, tint: () => 1.05 }); }
  },
  roots(s, r) { // they leave the trunk inside its foot, then wind along the ground, sink and fork
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * PI * 2 + (r() - 0.5) * 0.5, l = 1.25 + r() * 0.85, w = (r() - 0.5) * 0.9, k = r() * 6, t = 0.055 + r() * 0.05, n = 9, at = (q: number, off = 0) => { const d = 0.2 + (l - 0.2) * q, b = a + w * q * q + 0.09 * sin(q * 9 + k) + off * max(0, q - 0.45); return v(cos(b) * d, 0.34 * max(0, 1 - q * 2.6) ** 2 + t * (0.45 + 0.5 * sin(q * 8 + k)) - 0.13 * q ** 3, sin(b) * d); };
      s.stem(Array.from({ length: n }, (_, j) => at(j / (n - 1))), Array.from({ length: n }, (_, j) => t * (1.5 - 1.25 * (j / (n - 1)) ** 0.7)), 6, { rough: 0.3, hue: DARK, tint: (q) => 0.95 - 0.25 * q, seed: i + 3, top: 0.4 });
      const side = r() < 0.5 ? 1.1 : -1.1; if (i % 2) s.stem([0.45, 0.62, 0.8, 1].map((q) => at(q, side)), [0.6, 0.45, 0.3, 0.1].map((q) => q * t), 4, { hue: DARK, tint: () => 0.8, seed: i });
    }
  },
};

export interface Bit { kind: Kind; x: number; y: number; z: number; size: number; turn: number; tint: number; /** which way the ground faces */ up: [number, number, number] }
const CELL = 14, key = (i: number, j: number) => i * 65536 + j;
/** Works out what lies in a square of ground when it is first needed: the whole valley's at once would hold up the opening. */
export class Strewn {
  private trees = new Map<number, Plant[]>(); private made = new Map<number, Bit[]>();
  constructor(list = plants()) { for (const p of list) if ((p.kind === 'conifer' && p.size > 0.3) || p.kind === 'treefern' || (p.kind === 'horsetail' && p.x < -200) || (p.kind === 'fern' && p.x > 120 && (p.look * 41) % 1 < 0.12)) { const k = key(floor(p.x / CELL), floor(p.z / CELL)); if (!this.trees.has(k)) this.trees.set(k, []); this.trees.get(k)!.push(p); } }
  /** The bits that belong to the trees of one square. */
  cell(i: number, j: number): Bit[] {
    const k = key(i, j), old = this.made.get(k); if (old) return old; const out: Bit[] = [], r = random(((i + 500) * 1009 + j + 500) | 0); this.made.set(k, out);
    const put = (kind: Kind, x: number, z: number, size: number, shore = LIES[kind].wide * size + 0.6) => {
      const turn = r() * PI * 2, tint = r(), reach = LIES[kind].wide * size; if (min(toAnimals(x, z), toHerds(x, z), toNests(x, z)) < reach + 0.3) return; const s = spot(x, z); if (s.d < shore || s.rock > 0.3) return;
      const h = height(x, z, s), e = 0.6, n = v(height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)).normalize(); if (n.y < 0.8) return; out.push({ kind, x, y: h, z, size, turn, tint, up: [n.x, n.y, n.z] });
    };
    const near = this.trees.get(k) ?? [];
    for (const p of near) {
      if (p.kind === 'fern' || p.kind === 'horsetail') continue;
      const round = (from: number, to: number) => { const a = r() * PI * 2, d = from + (to - from) * r(); return [p.x + cos(a) * d, p.z + sin(a) * d] as const; };
      if (p.kind === 'treefern') { put('fronds', ...round(0.5, 1.8), 0.7 + r() * 0.5); continue; }
      if (p.size > 0.5) put('roots', p.x, p.z, p.size * 0.95); const wood = leave(p.x, p.z) > 0.5 && p.x < -90 ? 1 : 0.5;
      for (let n = 0; n < 6 * wood; n++) put('sprays', ...round(1.2, 6), 0.8 + r() * 0.6); for (let n = 0; n < 3 * wood; n++) put('twigs', ...round(1, 5), 0.8 + r() * 0.5); if (r() < 0.4) put('branch', ...round(1.5, 5), 0.7 + r() * 0.7);
    }
    for (const p of near) if (p.kind === 'fern') { const a = r() * PI * 2, d = 0.4 + r() * 0.7; put('fronds', p.x + cos(a) * d, p.z + sin(a) * d, 0.4 + r() * 0.35); } // last year's fronds, lying in the fern drifts
    for (const p of near) if (p.kind === 'horsetail') { const q = (p.look * 37) % 1, a = r() * PI * 2, d = 0.3 + r() * 0.8, at = [p.x + cos(a) * d, p.z + sin(a) * d] as const; if (q < 0.42) put('stalks', ...at, 0.8 + r() * 0.6, 0.15); else if (q < 0.5) put('branch', ...at, 0.6 + r() * 0.5, 0.3); else if (q < 0.58) put('fronds', ...at, 0.5 + r() * 0.4, 0.3); }
    for (let n = 0; n < 26; n++) { const x = (i + r()) * CELL, z = (j + r()) * CELL, s = spot(x, z), drift = (at: number) => abs(s.d - at + (layered(x * 0.2, z * 0.2) - 0.5) * 2.5) < 0.7; if (s.leave < 0.5 && s.soft > 0.5 && (drift(3.6) || drift(7.2))) put(r() < 0.25 ? 'branch' : 'twigs', x, z, 0.6 + r() * 0.6); } // left by the river where it last stood high
    return out;
  }
}
/** Made to shrink away with distance, so that nothing appears or vanishes at once. `bend` holds the distance: nothing down here moves in the wind. */
export const eyeAt = { value: new THREE.Vector3() };
function lying<T extends THREE.MeshStandardMaterial>(m: T) {
  m.onBeforeCompile = (s) => { s.uniforms.eyeAt = eyeAt; s.vertexShader = `attribute float bend; uniform vec3 eyeAt;\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed *= smoothstep(bend, bend * .7, distance(eyeAt, instanceMatrix[3].xyz));'); }; return m;
}
/** One drawing for each kind, holding only what is near the camera. */
export class Litter {
  readonly group = new THREE.Group(); private meshes: Record<Kind, THREE.InstancedMesh>; private last = new V3(Infinity, 0, 0); private strewn = new Strewn();
  constructor(leaf: THREE.MeshStandardMaterial, wood: THREE.MeshStandardMaterial) {
    lying(leaf); lying(wood); const all = {} as Record<Kind, THREE.InstancedMesh>;
    for (const kind of Object.keys(LIES) as Kind[]) { const s = new Shape(); shapes[kind](s, random(77)); s.bend.fill(LIES[kind].far); const m = new THREE.InstancedMesh(s.build(), kind === 'sprays' || kind === 'fronds' || kind === 'stalks' ? leaf : wood, ROOM); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 3), 3); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; all[kind] = m; this.group.add(m); }
    this.meshes = all;
  }
  /** Gathers what is near again each time the camera has gone `STEP` metres. */
  update(eye: THREE.Vector3) {
    eyeAt.value.copy(eye); if (this.last.distanceTo(eye) < STEP) return; this.last.copy(eye); const m = new THREE.Matrix4(), q = new THREE.Quaternion(), t = new THREE.Quaternion(), up = v(0, 1, 0), far = max(...Object.values(LIES).map((l) => l.far)) + STEP + 6; for (const o of Object.values(this.meshes)) o.count = 0;
    if (eye.y < far) for (let i = floor((eye.x - far) / CELL); i <= floor((eye.x + far) / CELL); i++) for (let j = floor((eye.z - far) / CELL); j <= floor((eye.z + far) / CELL); j++) for (const b of this.strewn.cell(i, j)) {
      const o = this.meshes[b.kind]; if (hypot(b.x - eye.x, b.y - eye.y, b.z - eye.z) > LIES[b.kind].far + STEP || o.count === ROOM) continue;
      q.setFromUnitVectors(up, new V3(...b.up)).multiply(t.setFromAxisAngle(up, b.turn)); o.setMatrixAt(o.count, m.compose(new V3(b.x, b.y, b.z), q, new V3(b.size, b.size, b.size))); const l = 0.75 + b.tint * 0.5; o.setColorAt(o.count++, C(l, l * (0.94 + ((b.tint * 7) % 1) * 0.12), l));
    }
    for (const o of Object.values(this.meshes)) { o.visible = o.count > 0; for (const a of [o.instanceMatrix, o.instanceColor!]) { a.clearUpdateRanges(); a.addUpdateRange(0, o.count * a.itemSize); a.needsUpdate = true; } }
  }
}
const ROOM = 2000, STEP = 3;
