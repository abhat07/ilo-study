/** Shared 3D parts for the lesson scenes: materials, the DNA helix, protein surfaces. Units are ångström-like: one base pair is 3.38 long. */
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export type V3 = T.Vector3;
export const V = (x: number, y = 0, z = 0) => new T.Vector3(x, y, z);
export const clamp = (x: number) => Math.min(1, Math.max(0, x));
export const ease = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };

/** What a scene family gives the stage: its objects, how to draw one moment, and where its labels point. */
export interface Family {
  G: T.Group;
  draw: (v: Record<string, number>, t: number) => void;
  /** null: that thing isn't on screen now, so its label hides */
  anchor: (id: string) => V3 | null;
  /** half the width and height the camera must fit */
  fit: [number, number];
  /** where to look from for this state; near < 1 moves closer. Default: straight on, everything in view */
  view?: (v: Record<string, number>) => { at: V3; near: number; from: V3 };
  /** DNA lying left to right: it turns, by itself or by hand, round its own length */
  roll?: true;
  /** parts of the state that turn the label warning-coloured */
  bad?: (id: string) => boolean;
  dispose?: () => void;
}

export const matte = (color: string, o: T.MeshPhysicalMaterialParameters = {}) =>
  new T.MeshPhysicalMaterial({ color, roughness: 0.42, clearcoat: 0.22, clearcoatRoughness: 0.4, ...o });
export const shadow = <M extends T.Mesh>(m: M) => { m.castShadow = m.receiveShadow = true; return m; };

export const BASE: Record<string, string> = { A: '#4d9b5e', T: '#cf5b52', U: '#c4577f', G: '#dcab2f', C: '#3a93a0' };
export const PAIR: Record<string, string> = { A: 'T', T: 'A', G: 'C', C: 'G' };
export const NEW = '#cf8248', OLD = '#c9c2b4', SISTER = '#7f9fc4';

const plate = {
  R: new RoundedBoxGeometry(4.4, 8.6, 1.9, 4, 0.8).translate(0, 4.3, 0),
  Y: new RoundedBoxGeometry(4.4, 6.5, 1.9, 4, 0.8).translate(0, 3.25, 0),
};
const dot = new T.SphereGeometry(1.46, 24, 16), bondG = new T.CylinderGeometry(0.2, 0.2, 1, 8);
for (const g of [plate.R, plate.Y, dot, bondG]) g.userData.keep = true; // shared by every scene, so closing one must not free them
const baseMat = Object.fromEntries(Object.entries(BASE).map(([k, c]) => [k, matte(c)]));
const bondM = new T.MeshBasicMaterial({ color: '#7d766b' });
export const tint = (dark: boolean) => bondM.color.set(dark ? '#f3eee4' : '#7d766b');

export interface Pose { s: V3; q: T.Quaternion }
/** One nucleotide: a bead on the backbone and its base plate. */
export class Nt extends T.Group {
  plate: T.Mesh;
  constructor(public b: string, bone: T.Material) {
    super();
    this.plate = shadow(new T.Mesh(plate['AG'.includes(b) ? 'R' : 'Y'], baseMat[b]));
    this.add(shadow(new T.Mesh(dot, bone)), this.plate);
  }
  pose(p: Pose, s = 1) { this.position.copy(p.s); this.quaternion.copy(p.q); this.scale.setScalar(Math.max(s, 1e-3)); this.visible = s > 0.01; }
  tip() { return V(0, 'AG'.includes(this.b) ? 8.6 : 6.5).applyQuaternion(this.quaternion).add(this.position); }
}
export const frame = (y: V3, z: V3) => {
  y = y.clone().normalize();
  const x = new T.Vector3().crossVectors(y, z).normalize();
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, new T.Vector3().crossVectors(x, y)));
};
export const mix = (a: Pose, b: Pose, t: number): Pose => ({ s: a.s.clone().lerp(b.s, t), q: a.q.clone().slerp(b.q, t) });

/** A backbone. Each run of points is its own piece, so a strand can have gaps and nicks. */
export class Strand extends T.Group {
  constructor(private mat: T.Material, private r = 1.45) { super(); }
  set(runs: V3[][]) {
    runs = runs.filter((r) => r.length > 1);
    while (this.children.length > runs.length) { const m = this.children[this.children.length - 1] as T.Mesh; m.geometry.dispose(); this.remove(m); }
    runs.forEach((pts, i) => {
      const g = new T.TubeGeometry(new T.CatmullRomCurve3(pts, false, 'centripetal'), pts.length * 7, this.r, 12);
      const m = this.children[i] as T.Mesh | undefined;
      if (m) { m.geometry.dispose(); m.geometry = g; } else { const n = shadow(new T.Mesh(g, this.mat)); n.frustumCulled = false; this.add(n); }
    });
  }
}
export class Bonds extends T.Group {
  constructor(n: number) { super(); for (let i = 0; i < n; i++) { const c = new T.Mesh(bondG, bondM); c.position.x = (i - (n - 1) / 2) * 1.35; this.add(c); } }
  between(a: Nt, b: Nt, on: number) {
    this.visible = on > 0.02 && a.visible && b.visible;
    if (!this.visible) return;
    const p = a.tip(), q = b.tip();
    this.position.copy(p).lerp(q, 0.5); this.quaternion.copy(a.quaternion); this.scale.set(on, p.distanceTo(q) * on, on);
  }
}

/** Ideal B-DNA, lying left to right. p: base pair number from the middle; k: 1 the top strand, -1 its partner. */
export const helix = (p: number, k: number, turn = 0): Pose => {
  const a = p * Math.PI / 5 + turn, c = Math.cos(a), s = Math.sin(a);
  const r = (x: number, y: number, z: number) => V(z, s * x + c * y, -(c * x - s * y));
  return { s: r(-0.6, 8.6 * k, 3.38 * p - k), q: frame(r(0.6, -k, 0.11 * k), r(0, 0, k)) };
};

const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
export const random = (seed: string) => { let a = hash(seed); return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

/** A lumpy folded-protein surface, the same every time for the same name. Simplified: not that protein's measured shape. */
export function protein(name: string, color: string, size: number): T.Mesh {
  const rnd = random(name), g = new T.IcosahedronGeometry(1, 30), pos = g.getAttribute('position'), n = pos.count;
  const on = () => V(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize();
  const big = Array.from({ length: 5 }, () => ({ d: on(), a: 0.16 + 0.16 * rnd() })), small = Array.from({ length: 170 }, () => ({ d: on(), a: 0.07 + 0.09 * rnd() }));
  const stretch = V(1.12 + 0.2 * rnd(), 0.88 + 0.12 * rnd(), 0.9), c = new T.Color(color), col = new Float32Array(n * 3), v = V(0), dark = new T.Color();
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    let r = 0.8, bump = 0;
    for (const b of big) r += b.a * Math.exp(-(1 - v.dot(b.d)) * 3.2);
    for (const b of small) bump = Math.max(bump, b.a * Math.exp(-(1 - v.dot(b.d)) * 60));
    dark.copy(c).multiplyScalar(0.45 + 0.55 * clamp(bump / 0.1)).toArray(col, i * 3); // creases between the bumps are darker
    v.multiplyScalar((r + bump) * size).multiply(stretch); pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.setAttribute('color', new T.BufferAttribute(col, 3)); g.computeVertexNormals();
  // the icosahedron has separate triangles: share normals by position so the surface is smooth
  const nor = g.getAttribute('normal'), sum = new Map<string, V3>(), key = (i: number) => `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
  for (let i = 0; i < n; i++) { const k = key(i), q = sum.get(k); v.fromBufferAttribute(nor, i); if (q) q.add(v); else sum.set(k, v.clone()); }
  for (let i = 0; i < n; i++) { const q = sum.get(key(i))!; v.copy(q).normalize(); nor.setXYZ(i, v.x, v.y, v.z); }
  return shadow(new T.Mesh(g, matte('#fff', { vertexColors: true, roughness: 0.46 })));
}

const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;
export interface MeshData { n: number; pos: string; ao: string; lab: string; idx: string }
/** A measured structure from the Protein Data Bank, prepared outside the app: two-coloured by `lab`, creases darkened by `ao`. */
export function measured(m: MeshData, c0: string, c1: string): T.Mesh {
  const g = new T.BufferGeometry(), p = new Int16Array(bytes(m.pos)), ao = new Uint8Array(bytes(m.ao)), lab = new Uint8Array(bytes(m.lab));
  const a = new T.Color(c0), b = new T.Color(c1), c = new T.Color(), col = new Float32Array(m.n * 3);
  for (let i = 0; i < m.n; i++) c.copy(a).lerp(b, ease((lab[i] / 255 - 0.3) / 0.4)).multiplyScalar(0.16 + 0.84 * (ao[i] / 255)).toArray(col, i * 3);
  g.setAttribute('position', new T.BufferAttribute(Float32Array.from(p, (x) => x / 100), 3)); g.setAttribute('color', new T.BufferAttribute(col, 3));
  g.setIndex(new T.BufferAttribute(new Uint16Array(bytes(m.idx)), 1)); g.computeVertexNormals();
  return shadow(new T.Mesh(g, matte('#fff', { vertexColors: true, roughness: 0.46 })));
}
