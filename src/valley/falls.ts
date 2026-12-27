// The waterfall at the end of the forest: two sheets of falling water broken into strands, a thin trickle beside them, spray where they land, and white water spreading over the pool.
import * as THREE from 'three';
import { smooth } from './motion';
import { FALL, height, noise, random, WATER } from './world';

export class Falls {
  readonly group = new THREE.Group(); private u = { time: { value: 0 }, light: { value: new THREE.Color() }, tall: { value: 900 } };
  constructor() {
    const pos: number[] = [], uv: number[] = [], index: number[] = [], H = 46, drop = FALL.top - WATER;
    /** Where the rock face is at this height: water falls in front of it, and never comes back in once it has been thrown out. */
    const face = (x: number, y: number) => { let z = FALL.z + 9; while (z > FALL.z - 14 && height(x, z) < y) z -= 0.15; return z; };
    for (const [layer, out, wide, aside, W] of [[0, 0, 1, 0, 22], [1, 0.4, 0.66, 0, 22], [2, 0, 0.13, 4.1, 4]]) { const base = pos.length / 3, front = Array.from({ length: W + 1 }, () => -Infinity); for (let j = 0; j <= H; j++) for (let i = 0; i <= W; i++) {
      const t = j / H, w = (i / W) * 2 - 1, fall = Math.max(0, t - 0.08) / 0.92, toe = smooth(0.86, 1, fall), /* the foot runs out into the pool */ x = FALL.x + aside + w * FALL.wide * wide * (0.5 + 0.12 * fall + 0.10 * smooth(0.40, 0.75, fall) + 0.10 * toe) + (noise(i * 0.7 + layer * 9, t * 5) - 0.5) * 0.7 * fall, y = FALL.top + 0.15 - (aside ? 1.1 : 0) - (drop + 0.25 - (aside ? 1.1 : 0)) * fall ** 1.15 - w * w * 0.1;
      front[i] = Math.max(front[i] + 0.012, face(x, Math.min(y, FALL.top - 0.5)) + 0.95 + out + (noise(i * 0.9, layer * 5) - 0.5) * 0.5);
      pos.push(x, y, front[i] + toe * 1.5 - (1 - Math.min(1, t / 0.08)) * (aside ? 0.8 : 2.6)); uv.push(i / W, (t * drop) / 6 + layer * 5.37, t, aside ? 0.16 : wide);
      if (i < W && j < H) { const a = base + j * (W + 1) + i; index.push(a, a + W + 1, a + 1, a + 1, a + W + 1, a + W + 2); }
    } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('at', new THREE.Float32BufferAttribute(uv, 4)); g.setIndex(index); g.computeBoundingSphere();
    const HASH = 'float h(vec2 p){ p.x = mod(p.x, 64.); return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }';
    const done = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
    const sheet = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...this.u }, fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'attribute vec4 at; varying vec4 vAt; varying float vFogDepth; void main(){ vAt = at; vec4 e = viewMatrix * vec4(position, 1.); vFogDepth = -e.z; gl_Position = projectionMatrix * e; }', fragmentShader: `
      uniform float time, fogDensity; uniform vec3 light, fogColor; varying vec4 vAt; varying float vFogDepth; ${HASH}
      void main(){ float t = vAt.z, x = vAt.x * vAt.w * 1.1 + vAt.y * .02, y = vAt.y - time * .95; // vAt: across, along, how far down (0 to 1), width
        float part = n(vec2(x * 7. + floor(vAt.y / 5.) * 9., t * 5.)), bend = x + (part - .5) * .07; // where the rock parts the water: it stays put, and strands bend round it
        float a = n(vec2(bend * 24., y * 2.6)), b = n(vec2(bend * 70., y * 8.)), strand = part * .42 + a * .34 + b * .24, edge = min(vAt.x, 1. - vAt.x), side = smoothstep(.02, .20, edge + (a - .5) * .16);
        float froth = max(smoothstep(.10, .0, abs(t - .53)), smoothstep(.86, .97, t)) * smoothstep(.25, .6, b * .5 + n(vec2(x * 40., vAt.y * 14. - time * 2.4)) * .5), body = max(smoothstep(.38, .64, strand + (1. - t) * .08), froth * .9); // it whitens where it strikes the ledge and the pool
        gl_FragColor = vec4(light * mix(mix(.40, 1.08, smoothstep(.36, .68, strand)), 1.12, froth), side * mix(.06, .94, body) * (vAt.w < .2 ? .72 : 1.) * smoothstep(1., .97, t)); ${done} }` })); sheet.renderOrder = 4;
    // spray: big soft puffs that rise from the foot and thin out
    const N = 46, r = random(733), how = new Float32Array(N * 4), at = new Float32Array(N * 3); for (let i = 0; i < N; i++) { at.set([FALL.x + (r() - 0.5) * FALL.wide * 1.5, WATER + 0.2 + r() * 0.6, FALL.z + 0.6 + r() * 2.8], i * 3); how.set([r(), 0.6 + r() * 0.8, (r() - 0.5) * 2.4, 0.7 + r() * 0.8], i * 4); }
    const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.BufferAttribute(at, 3)); m.setAttribute('how', new THREE.BufferAttribute(how, 4)); m.boundingSphere = new THREE.Sphere(new THREE.Vector3(FALL.x, 2, FALL.z), 9);
    const spray = new THREE.Points(m, new THREE.ShaderMaterial({ uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...this.u }, fog: true, transparent: true, depthWrite: false, vertexShader: `attribute vec4 how; uniform float time, tall; varying float a, vFogDepth; void main(){ float t = fract(time * .16 * how.y + how.x); vec3 p = position + vec3(how.z * t, 3.4 * t * how.w - 1.2 * t * t, 1.6 * t); vec4 e = viewMatrix * vec4(p, 1.); vFogDepth = -e.z; a = smoothstep(0., .12, t) * (1. - t) * (1. - t) * .30; gl_Position = projectionMatrix * e; gl_PointSize = (1.3 + 3.2 * t) * how.w * projectionMatrix[1][1] * tall * .5 / vFogDepth; }`, fragmentShader: `uniform vec3 light, fogColor; uniform float fogDensity; varying float a, vFogDepth; void main(){ float r = length(gl_PointCoord - .5) * 2.; if (r > 1.) discard; gl_FragColor = vec4(light * .95, a * pow(1. - r * r, 1.6)); ${done} }` })); spray.renderOrder = 5;
    for (const o of [sheet, spray]) { Object.assign((o.material as THREE.ShaderMaterial).uniforms, this.u); this.group.add(o); }
  }
  step(dt: number, night: number, tall: number) { this.u.time.value += dt; this.u.tall.value = tall; this.u.light.value.setRGB(0.80, 0.86, 0.88).lerp(new THREE.Color(0.13, 0.20, 0.31), smooth(0.2, 0.8, night)); }
}
