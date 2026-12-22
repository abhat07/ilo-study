// The ground and water meshes, built from the numbers in river.ts.
import * as THREE from 'three';
import { height, shore, WATER } from './river';

/** A sheet that is fine in the middle and coarse far away. `rows` runs away from the camera. */
export function sheet(n: number, near: number, far: number, cx: number, cz: number) {
  const pos = new Float32Array(n * n * 3), index: number[] = [], bend = (u: number) => near * u + (far - near) * u ** 5;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (j * n + i) * 3; pos[k] = cx + bend((i / (n - 1)) * 2 - 1); pos[k + 2] = cz + bend((j / (n - 1)) * 2 - 1); }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(index); return g;
}
/** Each point also carries `shore`: metres from the water's edge (negative in the river), and 1 on the terrace side. */
export function ground() {
  const g = sheet(300, 105, 420, -5, -10), p = g.attributes.position, edge = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { const s = shore(p.getX(i), p.getZ(i)); p.setY(i, height(p.getX(i), p.getZ(i), s)); edge[i * 2] = s.d; edge[i * 2 + 1] = s.inner ? 1 : 0; }
  g.setAttribute('shore', new THREE.BufferAttribute(edge, 2)); g.computeVertexNormals(); return g;
}
export function water() {
  const g = sheet(170, 105, 420, -5, -10), p = g.attributes.position, edge = new Float32Array(p.count * 2), keep: number[] = [], old = g.index!;
  for (let i = 0; i < p.count; i++) { const s = shore(p.getX(i), p.getZ(i)); p.setY(i, WATER); edge[i * 2] = s.d; edge[i * 2 + 1] = s.inner ? 1 : 0; }
  for (let i = 0; i < old.count; i += 3) { const t = [old.getX(i), old.getX(i + 1), old.getX(i + 2)]; if (t.some((v) => edge[v * 2] < 4)) keep.push(...t); } // only where the river is
  g.setIndex(keep); g.setAttribute('shore', new THREE.BufferAttribute(edge, 2)); return g;
}
