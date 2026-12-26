// Small life in the background: insects dancing over the water by day, flocks far off in the sky, and a fish that leaps now and then where the camera looks. Three draws in all, and the last only while a fish is in the air.
import * as THREE from 'three';
import type { Splashes } from './splash';
import { height, LAGOON, MARSH, random, RIVER, WATER } from './world';

const { cos, max, min, PI, sin } = Math, END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
/** Where flocks go round: the middle, how wide and deep, how high. */
const FLOCKS = [[655, -62, 62, 20, 9], [640, 24, 46, 10, 6], [322, -20, 80, 26, 9]];
/** One wing, swept back at the wrist, and the body with its tail: corners of triangles, ahead and out, for half a span of 1. */
const WING = [[0.17, 0.03], [-0.10, 0.03], [0.20, 0.45], [-0.10, 0.03], [0.02, 0.45], [0.20, 0.45], [0.20, 0.45], [0.02, 0.45], [-0.12, 1]], BODY = [[0.36, 0], [-0.05, 0.07], [-0.05, -0.07], [-0.05, 0.07], [-0.40, 0.05], [-0.05, -0.07], [-0.05, -0.07], [-0.40, 0.05], [-0.40, -0.05]];
export class Small {
  readonly group = new THREE.Group(); private u = { time: { value: 0 }, day: { value: 1 }, tall: { value: 900 } }; private midges: THREE.Points; private flock: THREE.Mesh; private fish: THREE.Mesh;
  private leap?: { x: number; z: number; h: number; t: number; v: number; far: number; size: number }; private next = 6; private rnd = random(431);
  constructor(swarms = 26, each = 34) {
    const r = random(91), water = [...LAGOON, ...MARSH.flat(), ...RIVER.filter(([x, z]) => x > -90 && x < 420 && z > -80)], at: number[] = [], how: number[] = [];
    for (let i = 0; i < swarms; i++) { const [x, z, wide] = water[Math.floor(r() * water.length)], a = r() * 2 * PI, cx = x + cos(a) * wide * 0.8, cz = z + sin(a) * wide * 0.8, y = 0.9 + r() * 0.9; for (let k = 0; k < each; k++) { at.push(cx, y, cz); how.push(r() * 6.28, 0.6 + r() * 0.9, r() * 6.28, r()); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('how', new THREE.Float32BufferAttribute(how, 4));
    this.midges = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, vertexShader: `attribute vec4 how; uniform float time, day, tall; varying float a;
      void main(){ float t = time * how.y; vec3 p = position + vec3(sin(t * 1.9 + how.x) * .5 + sin(t * 5.3 + how.z) * .10, sin(t * 3.1 + how.z) * .45 + how.w * .5, cos(t * 1.6 + how.z) * .5 + cos(t * 4.7 + how.x) * .10); vec4 e = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * e;
      float px = .028 * projectionMatrix[1][1] * tall * .5 / -e.z; a = day * clamp(px / 1.6, .35, 1.) * .8; gl_PointSize = a > .02 ? max(px, 1.6) : 0.; }`, fragmentShader: `varying float a; void main(){ float r = length(gl_PointCoord - .5) * 2.; if (r > 1.) discard; gl_FragColor = vec4(vec3(.09, .08, .06), a * (1. - r * r)); }` }));
    // each flyer is two wings and a body; a flock goes round low over the water, for the camera mostly looks down
    const wing: number[] = [], who: number[] = [], ring: number[] = [], size: number[] = []; FLOCKS.forEach(([x, z, wide, deep, y], f) => { const n = 6 + Math.floor(r() * 4), speed = (f % 2 ? 1 : -1) * (6 + r() * 2) / wide; for (let i = 0; i < n; i++) { const a = r() * 0.5 + i * 0.05, off = (r() - 0.5) * 5, up = (r() - 0.5) * 3, span = 1.05 + r() * 0.4; for (const [side, corners] of [[1, WING], [-1, WING], [1, BODY]] as const) for (const [ax, az] of corners) { wing.push(ax * span, 0, az * side * span); who.push(a, off, y + up, r() * 0.01 + i * 1.7); ring.push(x, z, speed); size.push(wide, deep); } } });
    const w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.Float32BufferAttribute(wing, 3)); w.setAttribute('who', new THREE.Float32BufferAttribute(who, 4)); w.setAttribute('ring', new THREE.Float32BufferAttribute(ring, 3)); w.setAttribute('size', new THREE.Float32BufferAttribute(size, 2));
    this.flock = new THREE.Mesh(w, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: `attribute vec4 who; attribute vec3 ring; attribute vec2 size; uniform float time;
      void main(){ float g = who.x * 6.28 + time * ring.z, s = sign(ring.z), beats = smoothstep(-.2, .5, sin(time * .35 + who.w)), span = abs(position.z), flap = sin(time * 7. + who.w) * beats, up = span * (.20 + .60 * flap) - .35 * max(0., span - .5) * (.6 + flap); vec2 wide = size + who.y, ahead = normalize(vec2(-sin(g) * wide.x, cos(g) * wide.y)) * s, side = vec2(ahead.y, -ahead.x);
      vec3 p = vec3(ring.x + cos(g) * wide.x, who.z + sin(time * .21 + who.w), ring.y + sin(g) * wide.y); p.xz += ahead * position.x + side * position.z; p.y += up; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`, fragmentShader: `uniform float day; void main(){ gl_FragColor = vec4(mix(vec3(.06, .08, .11), vec3(.36, .35, .33), day), .92);${END}}` }));
    const body = new THREE.SphereGeometry(1, 10, 6); body.scale(0.5, 0.13, 0.075); const p = body.attributes.position; for (let i = 0; i < p.count; i++) if (p.getX(i) < -0.3) { const k = (-p.getX(i) - 0.3) / 0.2; p.setY(i, p.getY(i) + Math.sign(p.getY(i) || 0) * 0.13 * k); p.setX(i, p.getX(i) - 0.14 * k); }
    body.computeVertexNormals(); this.fish = new THREE.Mesh(body, new THREE.MeshStandardMaterial({ color: 0x9fb0b2, roughness: 0.3, metalness: 0.35 })); this.fish.visible = false;
    for (const o of [this.midges, this.flock]) { o.frustumCulled = false; this.group.add(o); } this.group.add(this.fish);
  }
  /** `place`: where the camera looks. */
  step(dt: number, night: number, tall: number, place: { x: number; z: number }, splash: Splashes) {
    this.u.time.value += dt; this.u.day.value = 1 - night; this.u.tall.value = tall; this.midges.visible = night < 0.9; if (dt <= 0) return; const r = this.rnd, f = this.leap;
    if (!f) {
      if ((this.next -= dt) > 0) return; this.next = 1; const a = r() * 2 * PI, far = 6 + r() * 34, x = place.x + cos(a) * far, z = place.z + sin(a) * far; if (!(height(x, z) < WATER - 0.55)) return;
      const h = r() * 2 * PI, v = 2.2 + r() * 1.3, along = 1.1 + r(); if (!(height(x + cos(h) * along, z - sin(h) * along) < WATER - 0.4)) return; this.leap = { x, z, h, t: 0, v, far: along, size: 0.55 + r() * 0.5 }; this.next = r() < 0.25 ? 1.5 : 7 + r() * 12; splash.burst(x, WATER, z, 0.45, 0.35); splash.ripple(x, z, 1.1); this.fish.scale.setScalar(this.leap.size); this.fish.visible = true; return;
    }
    f.t += dt; const long = (2 * f.v) / 9.8, u = min(1, f.t / long), y = f.v * f.t - 4.9 * f.t * f.t, tip = Math.atan2(f.v - 9.8 * f.t, f.far / long); this.fish.position.set(f.x + cos(f.h) * f.far * u, WATER + max(-0.2, y), f.z - sin(f.h) * f.far * u); this.fish.rotation.set(0, f.h, tip, 'YZX');
    if (u === 1) { this.fish.visible = false; this.leap = undefined; splash.burst(this.fish.position.x, WATER, this.fish.position.z, 0.6, 0.4); splash.ripple(this.fish.position.x, this.fish.position.z, 1.5, 2.8); }
  }
}
