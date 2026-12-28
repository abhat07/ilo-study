// Water thrown up by whatever breaks the surface, rings that spread from it, and sand flung by digging feet. One draw for the drops and one for the rings, whoever makes them.
import * as THREE from 'three';
import type { Body } from './animals';
import { GAIT, type Member } from './herd';
import { MOUTH } from './habits';
import { smooth, type V } from './motion';
import { bodyOf, height, WATER } from './world';

const DROPS = 1400, RINGS = 48, { abs, cos, hypot, max, min, PI, random, sin } = Math;
interface Mark { p: V; ring: number; sand: number }
export class Splashes {
  readonly group = new THREE.Group(); private u = { time: { value: 0 }, tall: { value: 900 }, light: { value: new THREE.Color() } };
  private drops = new THREE.BufferGeometry(); private rings = new THREE.BufferGeometry(); private drop = 0; private ring = 0; private last = new WeakMap<Member, Mark[]>(); private down = new WeakMap<Member, boolean[]>(); private paws = new WeakMap<Member, boolean>();
  constructor() {
    const attr = (g: THREE.BufferGeometry, name: string, n: number, k: number, v = 0) => g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n * k).fill(v), k));
    attr(this.drops, 'position', DROPS, 3); attr(this.drops, 'go', DROPS, 3); attr(this.drops, 'how', DROPS, 4, -99); // born, seconds it lasts, size, 1 for sand, 2 for a leaf
    attr(this.rings, 'position', RINGS * 4, 3); attr(this.rings, 'how', RINGS * 4, 4, -99); const at: number[] = [], index: number[] = []; for (let i = 0; i < RINGS; i++) { at.push(-1, -1, 1, -1, 1, 1, -1, 1); index.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4, i * 4 + 3, i * 4 + 2); } this.rings.setAttribute('at', new THREE.Float32BufferAttribute(at, 2)); this.rings.setIndex(index);
    const shared = { transparent: true, depthWrite: false }, uniforms = this.u, done = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
    const points = new THREE.Points(this.drops, new THREE.ShaderMaterial({ ...shared, uniforms, vertexShader: `attribute vec3 go; attribute vec4 how; uniform float time, tall; varying float a, sand;
      void main(){ float t = time - how.x, u = t / how.y; sand = how.w; a = u >= 0. && u < 1. ? smoothstep(0., .06, u) * (1. - u * u) : 0.; vec3 p = position + go * (sand > 2.5 ? how.y * .5 * (1. - exp(-2. * u)) : t) - (sand > 2.5 ? vec3(0.) : sand > 1.5 ? vec3(.12 * sin(t * 5. + how.x * 40.), .75 * t, .12 * cos(t * 4. + how.x * 40.)) : vec3(0., 4.9 * t * t, 0.)); if (a <= 0. || p.y < ${(WATER - 0.02).toFixed(2)}) { gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 0.; return; }
      vec4 e = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * e; gl_PointSize = max(1.5, how.z * (1. + (sand > 2.5 ? 3. : 1.) * u) * projectionMatrix[1][1] * tall * .5 / -e.z); }`,
      fragmentShader: `uniform vec3 light; varying float a, sand;\nvoid main(){ float r = length(gl_PointCoord - .5) * 2.; if (r > 1.) discard; gl_FragColor = vec4(light * (sand > 2.5 ? vec3(.42, .30, .19) : sand > 1.5 ? vec3(.09, .15, .03) : mix(vec3(1.), vec3(.60, .47, .33), sand)), a * (sand > 2.5 ? .22 : mix(.62, .8, min(1., sand))) * (1. - r * r)); ${done} }` }));
    const flat = new THREE.Mesh(this.rings, new THREE.ShaderMaterial({ ...shared, uniforms, vertexShader: `attribute vec2 at; attribute vec4 how; uniform float time; varying vec2 q; varying float u, seed;
      void main(){ u = (time - how.x) / how.y; q = at; seed = fract(how.x * 7.13) * 6.28; if (u < 0. || u >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; } vec3 p = position + vec3(at.x, 0., at.y) * how.z * (.15 + .85 * sqrt(u)); vec4 e = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * e; }`,
      fragmentShader: `uniform vec3 light; varying vec2 q; varying float u, seed;\nvoid main(){ float r = length(q); if (r > 1.) discard; float g = atan(q.y, q.x), e = .8 + .05 * sin(g * 3. + seed) + .03 * sin(g * 7. - seed * 2.), broken = .55 + .45 * sin(g * 5. + seed * 3.) * sin(g * 2. - seed), w = broken * (smoothstep(.13, 0., abs(r - e)) + .5 * smoothstep(.10, 0., abs(r - e * .66))) * .30 + (1. - smoothstep(0., .22, u)) * .55 * smoothstep(1., .2, r); gl_FragColor = vec4(light, w * (1. - u) * (1. - u) * .8); ${done} }` }));
    points.renderOrder = 6; flat.renderOrder = 5; for (const o of [points, flat]) { o.frustumCulled = false; this.group.add(o); }
  }
  /** `strength` about 1 for a man-sized dive; `sand` instead of water, thrown towards `back` radians. */
  burst(x: number, y: number, z: number, strength: number, wide: number, sand = false, back?: number) {
    const n = Math.round(min(320, sand ? 7 : 8 + 60 * strength * wide)), P = this.drops.attributes.position, G = this.drops.attributes.go, H = this.drops.attributes.how, up = sand ? 1.7 : min(6.5, (1.4 + 1.7 * strength) * (0.75 + 0.25 * wide));
    for (let i = 0; i < n; i++, this.drop = (this.drop + 1) % DROPS) { const a = back === undefined ? random() * 2 * PI : back + (random() - 0.5) * 0.9, out = (back === undefined ? 0.35 + random() * 0.55 : 0.7 + random() * 0.6) * up * 0.7, r = random() * wide * 0.8, v = up * (0.35 + 0.65 * random()); P.setXYZ(this.drop, x + cos(a) * r, y, z - sin(a) * r); G.setXYZ(this.drop, cos(a) * out, v, -sin(a) * out); H.setXYZW(this.drop, this.u.time.value, (2 * v) / 9.8 + 0.12, (sand ? 0.03 : 0.022 + 0.05 * random() ** 2 * min(1.8, strength)) * (0.5 + 0.5 * min(1.6, wide)), sand ? 1 : 0); }
    for (let i = 0; sand && i < 3; i++, this.drop = (this.drop + 1) % DROPS) { const a = back === undefined ? random() * 2 * PI : back + (random() - 0.5) * 1.2; P.setXYZ(this.drop, x, y + 0.05, z); G.setXYZ(this.drop, cos(a) * 0.7, 0.25 + random() * 0.3, -sin(a) * 0.7); H.setXYZW(this.drop, this.u.time.value, 1.3 + random() * 0.8, 0.10 + 0.55 * wide * (0.6 + 0.4 * random()), 3); } // and the dust that hangs after
    P.needsUpdate = G.needsUpdate = H.needsUpdate = true;
  }
  /** A few leaves shaken loose where something browses. */
  leaves(x: number, y: number, z: number) {
    const P = this.drops.attributes.position, G = this.drops.attributes.go, H = this.drops.attributes.how; for (let i = 0; i < 3; i++, this.drop = (this.drop + 1) % DROPS) { P.setXYZ(this.drop, x + (random() - 0.5) * 0.5, y, z + (random() - 0.5) * 0.5); G.setXYZ(this.drop, (random() - 0.5) * 0.3, 0, (random() - 0.5) * 0.3); H.setXYZW(this.drop, this.u.time.value, y / 0.75, 0.035 + 0.035 * random(), 2); }
    P.needsUpdate = G.needsUpdate = H.needsUpdate = true;
  }
  ripple(x: number, z: number, size: number, long = 2.2) {
    const P = this.rings.attributes.position, H = this.rings.attributes.how; for (let k = 0; k < 4; k++) { P.setXYZ(this.ring * 4 + k, x, WATER + 0.03, z); H.setXYZW(this.ring * 4 + k, this.u.time.value, long, size, 0); } this.ring = (this.ring + 1) % RINGS; P.needsUpdate = H.needsUpdate = true;
  }
  /** Watches an animal that is doing something: its mouth, its back and the end of its tail against the water, and its feet when they dig. */
  watch(m: Member & { body: Body }, dt: number) {
    const w = m.walker, d = m.doing, busy = d.now || d.trip, feet = (w as unknown as { feet?: { swing: boolean; ball: V; y?: number }[] }).feet, dry = !m.y && (w.base > -0.01 || !d.trip) && w.air < 0.03;
    if (feet && dry) { const was = this.down.get(m), hard = w.act.paw > 0.05 || w.speed > 1.12 * GAIT[m.kind].walk; if (was && hard) feet.forEach((f, i) => { if (!f.swing && was[i] && height(f.ball[0], f.ball[2]) > WATER + 0.1) this.burst(f.ball[0], 0.03 + (f.y ?? 0), f.ball[2], 0.3, 0.12 + 0.12 * bodyOf(m.kind).wide, true); }); this.down.set(m, feet.map((f) => f.swing)); }
    if (dry && w.act.paw > 0.05) { const n = w.names.fingersL ?? w.names.toesL, p = w.toWorld(w.wp[n]), low = p[1] < 0.12, was = this.paws.get(m); if (low && was === false) this.burst(p[0], 0.03, p[2], 0.4, 0.3, true, w.h + PI); this.paws.set(m, low); } if (!busy || dt <= 0) { this.last.delete(m); return; }
    const wide = min(2.4, bodyOf(m.kind).wide * 1.5 + 0.12), y0 = m.y + w.base + w.air, tail = w.names[`tail${Object.keys(w.names).filter((n) => /^tail\d+$/.test(n)).length}`], at = (p: V): V => { const q = w.toWorld(p); return [q[0], q[1] + y0 + sin(2 * Math.atan2(w.lay[2], w.lay[3])) * p[0], q[2]]; };
    const now = [w.reach(MOUTH[m.kind].tip), w.wp[w.names.pelvis], w.wp[tail ?? 0]].map(at), was = this.last.get(m), t = this.u.time.value, sizes = [0.45, 1, 0.55];
    const marks = now.map((p, i): Mark => {
      const o = was?.[i]; if (!o) return { p, ring: t, sand: t }; const vy = (p[1] - o.p[1]) / dt, going = hypot(p[0] - o.p[0], p[2] - o.p[2]) / dt, k = wide * sizes[i]; let { ring, sand } = o;
      if ((p[1] - WATER) * (o.p[1] - WATER) < 0 && abs(vy) > 0.45 && height(p[0], p[2]) < WATER - 0.03) { const s = min(3, abs(vy) / 2.2) * (vy < 0 ? 1 : 0.6); this.burst(p[0], WATER, p[2], s, k); this.ripple(p[0], p[2], 0.8 + 2.4 * k * min(1.4, s)); ring = t; }
      else if (i !== 1 && abs(p[1] - WATER) < 0.10 && t - ring > (going > 1.5 ? 0.07 : 0.75) && height(p[0], p[2]) < WATER - 0.03) { this.ripple(p[0], p[2], going > 1.5 ? 0.35 + 0.5 * k : 0.35 + 0.8 * k, going > 1.5 ? 0.9 : 1.8); if (going > 1.5) this.burst(p[0], WATER, p[2], 0.25, k); ring = t; } // a mouth that drinks or skims
      else if (i === 1 && d.trip && going > 0.2 && y0 < WATER - 0.3 && t - ring > 0.8) { this.ripple(p[0], p[2], 1.6 + wide, 2.6); ring = t; } // wading or swimming
      if (i === 0 && dry && d.now?.habit.is === 'feed' && p[1] > 1.7 && w.act.jaw > 0.12 && t - sand > 0.9) { this.leaves(p[0], p[1], p[2]); sand = t; } // browsing up in the leaves
      if (i === 0 && t - sand > 0.09 && (w.act.dig > 0.5 || w.act.rake < -0.12)) { const n = w.act.dig > 0.5 ? (sin(w.time * 0.55 * 2 * PI) > 0 ? 'toesL' : 'toesR') : 'fingersL', f = w.names[n]; if (f !== undefined) { const q = at(w.wp[f]); this.burst(q[0], max(0.02, q[1]), q[2], 0.4, 0.25, true, w.h + PI); } sand = t; }
      return { p, ring, sand };
    });
    this.last.set(m, marks);
  }
  step(dt: number, night: number, tall: number) { this.u.time.value += dt; this.u.tall.value = tall; this.u.light.value.setRGB(0.84, 0.90, 0.92).lerp(new THREE.Color(0.14, 0.21, 0.32), smooth(0.2, 0.8, night)); }
}
