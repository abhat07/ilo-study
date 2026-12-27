// The forest on the mountains: thousands of plain pointed trees, thick enough to hide the ground. Each keeps one shape however near the camera comes, so none can change in flight: the plants' own light conifers where it comes near, plain pointed ones beyond.
import * as THREE from 'three';
import { shapes } from './flora';
import { random } from './world';

/** A conifer 20 m tall as ragged skirts of branches, one above the other: pale at the tips and dark by the trunk. */
function spire(tiers: number, points: number, seed: number) {
  const r = random(seed), pos: number[] = [], nor: number[] = [], col: number[] = [], put = (x: number, y: number, z: number, up: number, light: number) => { const l = Math.hypot(x, z) || 1; pos.push(x, y, z); nor.push((x / l) * (1 - up), up, (z / l) * (1 - up)); col.push(0.022 * light, 0.052 * light, 0.015 * light); };
  for (let t = 0; t < tiers; t++) {
    const low = t / tiers, foot = 1.6 + 16.6 * low ** 0.9, wide = 2.9 * (1 - low) ** 0.85 + 0.3, top = Math.min(20, foot + 20 / tiers + 1.6 + 2 * (1 - low)), lean = (r() - 0.5) * 0.3, turn = r() * 6.3, n = points * 2;
    const ring = Array.from({ length: n }, (_, i) => { const a = turn + (i / n) * Math.PI * 2 + (r() - 0.5) * 0.25, out = wide * (i % 2 ? 0.5 + 0.15 * r() : 0.8 + 0.4 * r()); return [Math.cos(a) * out, foot + (i % 2 ? 0.9 : -0.5 * r()), Math.sin(a) * out, i % 2 ? 0.45 : 1 + 0.35 * r()]; });
    for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n]; put(b[0], b[1], b[2], 0.45, b[3]); put(a[0], a[1], a[2], 0.45, a[3]); const m = [(a[0] + b[0]) * 0.02 + lean, (a[2] + b[2]) * 0.02]; put(m[0], top, m[1], 0.6, t === tiers - 1 ? 1.1 : 0.12); }
  }
  const g = new THREE.BufferGeometry(); for (const [name, a] of [['position', pos], ['normal', nor], ['color', col]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(a, 3)); return g;
}
/** `trees`: x, y, z, size and shade of each (layout.ts). In patches, so that only those in view are drawn. `m`: what the plants wear far off. */
export function forest(trees: Float32Array, m: { leaf: THREE.Material; wood: THREE.Material }) {
  const group = new THREE.Group(), plain = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, envMapIntensity: 0.55 }), sort = new Map<string, number[]>(), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const near = [11, 18].map((seed) => { const s = shapes.young(true, seed); return [[s.leaf.build(), m.leaf], [s.wood.build(), m.wood]] as const; }), beyond = [10, 5].map((tiers, i) => [1, 2].map((k) => [[spire(tiers, 5 - i, k + i * 2), plain]] as const));
  for (let i = 0; i < trees.length; i += 5) { const x = trees[i], z = trees[i + 2], key = `${z < -500 ? 2 : z < 232 ? 1 : z > 335 ? 1 : 0},${i % 2},${Math.floor(x / 130)},${Math.floor(z / 130)}`; if (!sort.has(key)) sort.set(key, []); sort.get(key)!.push(i); }
  for (const [key, list] of sort) {
    const [band, k] = key.split(',').map(Number); for (const [shape, dress] of band ? beyond[band - 1][k] : near[k]) {
      const mesh = new THREE.InstancedMesh(shape, dress, list.length);
      list.forEach((i, n) => { const s = trees[i + 3] * (band ? 1 : k ? 1.5 : 1.2), l = trees[i + 4], w = (l * 17) % 1, b = 0.7 + 0.5 * l, wide = s * (0.8 + 0.45 * ((l * 41) % 1)) * (!band && k ? 0.75 : 1); mesh.setMatrixAt(n, M.compose(new THREE.Vector3(trees[i], trees[i + 1], trees[i + 2]), q.setFromAxisAngle(up, l * 60), new THREE.Vector3(wide, s, wide))); mesh.setColorAt(n, new THREE.Color(b * (0.85 + 0.45 * w), b, b * (1.1 - 0.3 * w))); });
      mesh.computeBoundingSphere(); group.add(mesh); }
  }
  return group;
}
