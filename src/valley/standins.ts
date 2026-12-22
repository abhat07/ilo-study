// Plain grey shapes of the right length for animals still to be modelled, so the map can be tried before they exist.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { STANDINS, WATER } from './world';

const made = new Map<string, THREE.BufferGeometry>(), grey = new THREE.MeshStandardMaterial({ color: '#a39d92', roughness: 0.95 });
/** Under water things take on its colour with depth. Dark enough here to judge how deep a swimmer may go; stage 5's animals can use the same few lines. */
grey.onBeforeCompile = (s) => { s.vertexShader = `varying float vUnder;\n${s.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>\nvUnder = ${WATER.toFixed(2)} - (modelMatrix * vec4(position, 1.)).y;`); s.fragmentShader = `varying float vUnder;\n${s.fragmentShader}`.replace('#include <map_fragment>', 'if (vUnder > 0.) diffuseColor.rgb = mix(vec3(.035, .11, .13), diffuseColor.rgb, .32 * exp(-vUnder * .5));'); };
/** Trunk, tapering neck and tail, and legs, wings or flippers, by length and height alone. */
export function standin(kind: string) {
  if (!made.has(kind)) {
    const s = STANDINS[kind], sea = ['elasmosaurus', 'mosasaurus', 'archelon'].includes(kind), air = kind === 'pteranodon', long = s.front + s.back, trunk = kind === 'archelon' ? long * 0.8 : kind === 'mosasaurus' ? long * 0.5 : long * 0.27, deep = Math.min(s.tall * (sea ? 1 : 0.5), trunk * 0.6), y = sea || air ? 0 : s.tall - deep / 2, mid = trunk * 0.3, parts: THREE.BufferGeometry[] = [];
    const ball = (l: number, h: number, w: number, x: number, up: number, z = 0) => parts.push(new THREE.SphereGeometry(0.5, 18, 12).scale(l, h, w).translate(x, up, z)), rod = (x0: number, y0: number, r0: number, x1: number, y1: number, r1: number) => { const a = new THREE.Vector3(x0, y0, 0), b = new THREE.Vector3(x1, y1, 0), g = new THREE.CylinderGeometry(r1, r0, a.distanceTo(b), 12); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())); parts.push(g.translate((x0 + x1) / 2, (y0 + y1) / 2, 0)); };
    ball(trunk, deep, Math.min(s.wide * 1.7, deep * 1.3 + (kind === 'archelon' ? 3 : 0)), mid, y); const r = deep * 0.3;
    rod(mid + trunk * 0.38, y, r, s.front, y + (sea || air ? 0 : kind === 'diplodocus' ? 1.6 : kind === 'therizinosaurus' ? 1.2 : 0.1), r * 0.4); ball(long * 0.07, r * 1.1, r, s.front, y + (sea || air ? 0 : kind === 'diplodocus' ? 1.6 : kind === 'therizinosaurus' ? 1.2 : 0.1)); rod(mid - trunk * 0.38, y, r, -s.back, sea ? y : y * 0.8, 0.03);
    if (air) parts.push(new THREE.BoxGeometry(0.7, 0.05, 6)); else if (sea) for (const [x, k] of [[mid + trunk * 0.3, 1], [mid - trunk * 0.3, 0.7]]) parts.push(new THREE.BoxGeometry(0.6 * k, 0.12, s.wide * 2 * k).translate(x, -deep * 0.15, 0)); else for (const x of ['velociraptor', 'therizinosaurus'].includes(kind) ? [0] : [0, trunk * 0.75]) for (const z of [-1, 1]) parts.push(new THREE.CylinderGeometry(r * 0.55, r * 0.42, y, 10).translate(x, y / 2, z * s.wide * 0.45));
    made.set(kind, mergeGeometries(parts.map((g) => g.toNonIndexed()))!);
  }
  const m = new THREE.Mesh(made.get(kind), grey); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; const root = new THREE.Group(); root.add(m); return root;
}
