// Shoals of small silver fish off the coast. Each goes round a slow bent ring; the graphics chip moves every fish, so they cost no time to work out, and a shoal out of view is not drawn.
import * as THREE from 'three';
import { BRINE, seaLight } from './brine';
import { random, WATER } from './world';

/** Where a shoal goes round: the middle, how far to each side, metres under, how many fish, how long and how wide it is stretched, metres a second (below zero: the other way round). */
export const SHOALS: { x: number; z: number; wide: number; far: number; deep: number; n: number; long: number; body: number; pace: number }[] = [
  { x: 662, z: -56.5, wide: 17, far: 2.4, deep: 1.7, n: 900, long: 30, body: 2.2, pace: 0.7 }, { x: 633.5, z: -100, wide: 4, far: 12, deep: 1.2, n: 420, long: 17, body: 1.8, pace: -0.6 },
  { x: 742, z: -66, wide: 19, far: 6, deep: 2.4, n: 620, long: 24, body: 3, pace: 0.8 }, { x: 733, z: -30, wide: 11, far: 2.6, deep: 1.1, n: 260, long: 13, body: 1.6, pace: -0.55 }, { x: 740, z: -168, wide: 24, far: 9, deep: 3.2, n: 700, long: 32, body: 4, pace: 0.8 },
];
/** The ring's size changes a little on the way round, so that no shoal swims a neat oval. The same sum as in the shader. */
export const ringAt = (s: (typeof SHOALS)[number], a: number): [number, number] => { const k = 1 + 0.16 * Math.sin(3 * a + s.x); return [s.x + Math.cos(a) * s.wide * k, s.z + Math.sin(a) * s.far * k]; };

/** One small fish, 1 long, its back darker than its belly. */
function fish() {
  const ring = [[0.5, 0], [0.3, 0.09], [0.05, 0.125], [-0.25, 0.07], [-0.36, 0.022]], p: number[] = [], c: number[] = [], tri = (...v: number[][]) => { for (const a of v) { p.push(...a); const b = a[1] > -0.03 ? 0.10 : 0.8; c.push(b * 0.62, b * 0.72, b * 0.74); } };
  const at = (i: number, k: number) => { const a = (k / 5) * Math.PI * 2; return [ring[i][0], Math.sin(a) * ring[i][1], Math.cos(a) * ring[i][1] * 0.5]; };
  for (let i = 0; i < 4; i++) for (let k = 0; k < 5; k++) { if (i) tri(at(i, k), at(i, k + 1), at(i + 1, k)); tri(at(i, k + 1), at(i + 1, k + 1), at(i + 1, k)); }
  tri([-0.34, 0, 0], [-0.52, 0.12, 0.03], [-0.44, 0, 0]); tri([-0.34, 0, 0], [-0.44, 0, 0], [-0.52, -0.12, 0.03]); const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); return g;
}
export class Shoals {
  readonly group = new THREE.Group(); private time = { value: 0 };
  constructor() {
    SHOALS.forEach((s, k) => {
      const r = random(5 + k * 13), gauss = () => (r() + r() + r() - 1.5) / 1.5, g = fish(), who: number[] = [], how: number[] = [], round = Math.sqrt(s.wide * s.far);
      for (let i = 0; i < s.n; i++) { const t = gauss(), taper = Math.sqrt(1 - Math.min(0.97, t * t)); who.push((t * s.long) / 2 / round, gauss() * s.body * taper, gauss() * 0.8, 0.40 + r() * 0.24); how.push(r() * 6.28, r()); }
      g.setAttribute('who', new THREE.InstancedBufferAttribute(new Float32Array(who), 4)); g.setAttribute('how', new THREE.InstancedBufferAttribute(new Float32Array(how), 2)); g.instanceCount = s.n; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(s.x, WATER - s.deep, s.z), Math.max(s.wide, s.far) * 1.16 + s.body + 1);
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, side: THREE.DoubleSide }), u = { ring: { value: new THREE.Vector4(s.x, s.z, s.wide, s.far) }, go: { value: new THREE.Vector3(s.pace / round, WATER - s.deep, k * 1.9) } };
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, u, { time: this.time, seaLight });
        sh.vertexShader = `attribute vec4 who; attribute vec2 how; uniform vec4 ring; uniform vec3 go; uniform float time; varying vec3 vSea;
          vec2 ringAt(float a){ return ring.xy + vec2(cos(a), sin(a)) * ring.zw * (1. + .16 * sin(3. * a + ring.x)); }\n${sh.vertexShader}`
          .replace('#include <beginnormal_vertex>', `float a = go.z + time * go.x + who.x * (1. + .12 * sin(time * .11 + how.x)); vec2 mid = ringAt(a), ahead = normalize(ringAt(a + sign(go.x) * .02) - mid), way = normalize(ahead + vec2(-ahead.y, ahead.x) * .22 * sin(time * .5 + how.x)); mat3 turn = mat3(way.x, 0., way.y, 0., 1., 0., -way.y, 0., way.x);
          vec3 objectNormal = turn * normal;`)
          .replace('#include <begin_vertex>', `vec3 q = position * who.w; q.z += sin(time * (7. + 3. * how.y) + how.x - position.x * 4.) * .07 * who.w * smoothstep(.3, -.5, position.x);
          vec3 transformed = turn * q + vec3(mid.x, go.y + who.z + .15 * sin(time * .4 + how.x), mid.y); transformed.xz += vec2(-ahead.y, ahead.x) * (who.y * (1. + .25 * sin(time * .17 + who.x * 4.)) + .2 * sin(time * .8 + how.x)); vSea = transformed;`);
        sh.fragmentShader = `varying vec3 vSea;${BRINE}\n${sh.fragmentShader}`.replace('#include <opaque_fragment>', 'outgoingLight = brined(outgoingLight, vSea, .8);\n#include <opaque_fragment>');
      };
      const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; this.group.add(mesh); // no shadow of their own: it would be cast from where they were made
    });
  }
  step(dt: number) { this.time.value += dt; }
}
