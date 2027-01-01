/** One thing on its own, turning slowly: what a step is about, when no picture of what happens would help. */
import * as T from 'three';
import { Bonds, type Family, helix, matte, type MeshData, measured, NEW, Nt, OLD, PAIR, random, shadow, Strand, V, type V3 } from './kit';

type Part = { G: T.Group; fit: [number, number]; from?: V3 };
const TAU = 2 * Math.PI, ball = (r: number, m: T.Material, p = V(0)) => { const s = shadow(new T.Mesh(new T.SphereGeometry(r, 36, 24), m)); s.position.copy(p); return s; };
const tube = (pts: V3[], r: number, m: T.Material, closed = false) => shadow(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts, closed, 'centripetal'), pts.length * 6, r, 14, closed), m));
const ring = (n: number, f: (a: number, i: number) => V3) => [...Array(n).keys()].map((i) => f(i / n * TAU, i));

/** A surface from the Protein Data Bank (art/scenes/molecules.py). What it holds (DNA, RNA, haem) is orange. */
async function protein(load: () => Promise<{ default: unknown }>, color: string, tall = 0.95): Promise<Part> {
  const d = (await load()).default as MeshData & { r: number; tall?: number }, G = new T.Group(); G.add(measured(d, color, NEW));
  return { G, fit: [d.r * 1.02, d.r * Math.min(1, (d.tall ?? tall) * 1.15)] };
}
function dna(): Part {
  const G = new T.Group(), a = new Strand(matte(NEW)), b = new Strand(matte(OLD)), top: V3[] = [], low: V3[] = []; G.add(a, b);
  [...'GCATCGGATCGTCAGCTAGC'].forEach((c, i) => {
    const x = new Nt(c, matte(NEW)), y = new Nt(PAIR[c], matte(OLD)), h = new Bonds('GC'.includes(c) ? 3 : 2);
    x.pose(helix(i - 9.5, 1)); y.pose(helix(i - 9.5, -1)); G.add(x, y, h); h.between(x, y, 1); top.push(x.position.clone()); low.push(y.position.clone());
  });
  a.set([top]); b.set([low]); return { G, fit: [40, 20] };
}
/** Lambda: an icosahedral head, a long flexible tail that isn't contractile, and thin fibres at its tip. */
function phage(): Part {
  const G = new T.Group(), coat = matte('#7f9fc4', { flatShading: true }), tail = matte('#c9c2b4'), fibre = matte('#9a8f7c');
  const head = shadow(new T.Mesh(new T.IcosahedronGeometry(13, 0), coat)); head.position.y = 19; G.add(head);
  const knob = matte('#9db7d6'), p = head.geometry.getAttribute('position'), seen = new Set<string>();
  for (let i = 0; i < p.count; i++) { const q = V(p.getX(i), p.getY(i), p.getZ(i)), k = q.toArray().map((x) => x.toFixed(1)).join(); if (!seen.has(k)) { seen.add(k); G.add(ball(1.7, knob, q.multiplyScalar(0.97).add(head.position))); } }
  const bend = (u: number) => V(2.2 * Math.sin(u * 3), 7.5 - 32 * u, 1.4 * Math.sin(u * 4));
  for (let i = 0; i < 24; i++) { const r = shadow(new T.Mesh(new T.TorusGeometry(1.55, 0.85, 10, 24), tail)); r.position.copy(bend(i / 23)); r.rotation.x = Math.PI / 2; G.add(r); }
  const tip = bend(1); G.add(ball(2, tail, tip));
  for (let k = 0; k < 4; k++) { const a = k * TAU / 4 + 0.5, o = V(Math.cos(a), 0, Math.sin(a)); G.add(tube([tip.clone(), tip.clone().addScaledVector(o, 5).add(V(0, 2, 0)), tip.clone().addScaledVector(o, 10).add(V(0, -5, 0))], 0.4, fibre)); }
  return { G, fit: [24, 36] };
}
/** A rod-shaped bacterium, its chromosome and a few plasmids showing through the wall. */
function bacterium(): Part {
  const G = new T.Group(), r = random('coli'), wall = new T.Mesh(new T.CapsuleGeometry(13, 34, 16, 48), matte('#8fbf9a', { transparent: true, opacity: 0.34, depthWrite: false })); wall.rotation.z = Math.PI / 2; G.add(wall);
  G.add(tube(ring(46, (a, i) => V(15 * Math.cos(a) + 5 * (r() - 0.5), (i % 2 ? 6.5 : 2.5) * Math.sin(a * 5) + 3 * (r() - 0.5), 5.5 * Math.cos(a * 7))), 0.8, matte(NEW), true));
  for (const [x, y, z] of [[-22, 3, 4], [21, -4, 5], [23, 4, -4]]) { const q = shadow(new T.Mesh(new T.TorusGeometry(2.8, 0.6, 12, 36), matte('#7b5bc4'))); q.position.set(x, y, z); q.rotation.set(r() * 2, r() * 2, 0); G.add(q); }
  for (let k = 0; k < 4; k++) { const y = (k - 1.5) * 3.4, z = (k % 2 ? 3 : -3); G.add(tube([...Array(9).keys()].map((i) => V(-29 - i * 3, y * (1 + i * 0.18) + 1.8 * Math.sin(i * 1.5 + k), z + 1.8 * Math.cos(i * 1.5 + k))), 0.42, matte('#9a8f7c'))); }
  G.position.x = 9; const all = new T.Group(); all.add(G); return { G: all, fit: [44, 22], from: V(0.15, 0.3, 1) };
}
function plasmid(): Part {
  const G = new T.Group(), R = 22, n = 260, at = (k: number) => (u: number) => { const a = u * TAU, q = u * 24 * TAU + k * Math.PI, r = R + 2.5 * Math.cos(q); return V(r * Math.cos(a), r * Math.sin(a), 2.5 * Math.sin(q)); };
  for (const k of [0, 1]) for (const [from, to, c] of [[0, 0.14, '#4fa05f'], [0.14, 0.42, k ? OLD : '#ddd6c8'], [0.42, 0.68, '#7b5bc4'], [0.68, 1, k ? OLD : '#ddd6c8']] as const)
    G.add(tube([...Array(Math.round((to - from) * n) + 1).keys()].map((i, _, l) => at(k)(from + (to - from) * i / (l.length - 1))), 1.1, matte(c)));
  return { G, fit: [30, 28], from: V(0, 0.45, 1) };
}
/** One nucleosome: eight histones with DNA wrapped about 1.7 times round them. */
function nucleosome(): Part {
  const G = new T.Group(), tone = ['#8fb3d9', '#7fa3cc', '#a3c0e0', '#6f96c2'].map((c) => matte(c));
  for (let k = 0; k < 8; k++) { const a = (k % 4) * Math.PI / 2 + 0.4 + (k > 3 ? 0.5 : 0); G.add(ball(5, tone[k % 4], V(4.6 * Math.cos(a), 4.6 * Math.sin(a), k > 3 ? -3.4 : 3.4))); }
  const c = new T.CatmullRomCurve3([...Array(60).keys()].map((i) => { const u = i / 59, a = u * 2.05 * TAU, out = 13.8 + 16 * Math.max(0, Math.abs(u - 0.5) - 0.42) * 6; return V(out * Math.cos(a), out * Math.sin(a), 8 - 16 * u); }));
  for (const k of [0, 1]) G.add(tube([...Array(300).keys()].map((i) => { const u = i / 299, t = c.getTangent(u), s = V(0, 0, 1).cross(t).normalize(), q = u * 17 * TAU + k * 2.5; return c.getPoint(u).addScaledVector(s, 1.5 * Math.cos(q)).addScaledVector(s.clone().cross(t), 1.5 * Math.sin(q)); }), 0.9, matte(k ? OLD : NEW)));
  for (let k = 0; k < 6; k++) { const a = k * TAU / 6 + 0.3, z = k % 2 ? 5 : -5, o = V(Math.cos(a), Math.sin(a), 0); G.add(tube([o.clone().multiplyScalar(8).setZ(z), o.clone().multiplyScalar(17).setZ(z * 1.7), o.clone().multiplyScalar(22).applyAxisAngle(V(0, 0, 1), 0.18).setZ(z * 1.2)], 0.65, tone[1])); }
  return { G, fit: [29, 25], from: V(0.5, 0.25, 1) };
}
/** A copied chromosome: two sister chromatids held at the centromere. */
function chromosome(): Part {
  const G = new T.Group(), m = matte('#8a78c2'), r = random('chromosome');
  for (const s of [-1, 1]) for (const e of [-1, 1]) {
    const len = e > 0 ? 22 : 29, n = 15;
    for (let i = 0; i < n; i++) { const u = i / (n - 1), x = s * (2.6 + 6.2 * Math.sin(u * 1.45)), b = ball(4.5 * (1 - 0.22 * u ** 6), m, V(x, e * (1.5 + len * u), 0)); b.scale.y = 0.62; b.rotation.y = r() * 3; G.add(b); }
  }
  G.add(ball(4, matte('#d1a24a'), V(0))); return { G, fit: [22, 35] };
}
const MAKE: Record<string, () => Part | Promise<Part>> = {
  dna, phage, bacterium, plasmid, nucleosome, chromosome,
  polymerase: () => protein(() => import('./assets/pol1.json'), '#6c94c8'),
  taq: () => protein(() => import('./assets/taq.json'), '#5aa287', 0.6),
  ligase: () => protein(() => import('./assets/ligase.json'), '#b58a4e'),
  bamhi: () => protein(() => import('./assets/bamhi.json'), '#5aa287'),
  rnapol: () => protein(() => import('./assets/rnapol.json'), '#6c94c8'),
  rt: () => protein(() => import('./assets/rt.json'), '#8a78c2'),
  antibody: () => protein(() => import('./assets/antibody.json'), '#7f9fc4'),
  transposase: () => protein(() => import('./assets/transposase.json'), '#a86f8f'),
  homeodomain: () => protein(() => import('./assets/homeodomain.json'), '#5aa287'),
  trna: () => protein(() => import('./assets/trna.json'), '#c4577f'),
  haemoglobin: () => protein(() => import('./assets/haemoglobin.json'), '#b9544a'),
  phosphatase: () => protein(() => import('./assets/phosphatase.json'), '#7d9a5b'),
  pnk: () => protein(() => import('./assets/pnk.json'), '#5f93a3'),
  eif4e: () => protein(() => import('./assets/eif4e.json'), '#8a78c2'),
  gfp: () => protein(() => import('./assets/gfp.json'), '#4fa84f'),
  helicase: () => protein(() => import('./assets/helicase.json'), '#6c94c8'),
  argonaute: () => protein(() => import('./assets/argonaute.json'), '#5f93a3'),
  gus: () => protein(() => import('./assets/gus.json'), '#4f7fc4'),
  lacz: () => protein(() => import('./assets/lacz.json'), '#5b86c9'),
  luciferase: () => protein(() => import('./assets/luciferase.json'), '#b9a23f'),
  pabp: () => protein(() => import('./assets/pabp.json'), '#7d9a5b'),
  dicer: () => protein(() => import('./assets/dicer.json'), '#a86f8f'),
  dnase: () => protein(() => import('./assets/dnase.json'), '#b58a4e'),
  rnase: () => protein(() => import('./assets/rnase.json'), '#b9744a'),
  exonuclease: () => protein(() => import('./assets/exonuclease.json'), '#5f93a3'),
  aav: () => protein(() => import('./assets/aav.json'), '#8fa9c9'),
  photolyase: async () => { const d = (await import('./assets/lyase.json')).default as unknown as { mesh: MeshData; com: number[] }, G = new T.Group(), m = measured(d.mesh, '#5aa287', '#5aa287'); m.position.set(-d.com[0], -d.com[1], -d.com[2]); G.add(m); return { G, fit: [44, 42] }; },
};

export async function model(_names: Record<string, string>, kind: string): Promise<Family> {
  const p = await MAKE[kind]();
  return { G: p.G, fit: p.fit, roll: kind === 'dna' || undefined, draw() {}, anchor: () => null, view: () => ({ at: V(0), near: 1.06, from: p.from ?? V(0, 0.12, 1) }) };
}
