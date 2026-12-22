// Fireflies: one set of soft glowing points that wander and blink over the ferns and the water's edge. No lamps, so they cost almost nothing.
import * as THREE from 'three';
import { plants as bend, random } from './river';
import { plants } from './world';

export class Fireflies {
  readonly points: THREE.Points; private u = { time: { value: 0 }, night: { value: 0 }, tall: { value: 900 } };
  constructor(count = 260, more = 420) {
    const r = random(77), homes = bend().filter((p) => (p.kind === 'fern' || p.kind === 'horsetail' || p.kind === 'cycad') && Math.abs(p.x) < 75 && p.z > -62 && p.z < 50), rest = plants().filter((p) => (p.kind === 'fern' || p.kind === 'horsetail') && ((p.x < -200 && p.x > -400 && p.z > -140 && p.z < 30) || (p.x > 200 && p.x < 480 && p.z > -20 && p.z < 130))), at = new Float32Array((count + more) * 3), how = new Float32Array((count + more) * 4);
    for (let i = 0; i < count + more; i++) { const from = i < count ? homes : rest, p = from[Math.floor(r() * from.length)]; at.set([p.x + (r() - 0.5) * 5, p.y + 0.35 + r() ** 1.6 * 2.6, p.z + (r() - 0.5) * 5], i * 3); how.set([r() * 6.28, 0.5 + r() * 0.9, r() * 6.28, 0.6 + r() * 0.7], i * 4); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setAttribute('how', new THREE.BufferAttribute(how, 4));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `
      attribute vec4 how; uniform float time, night, tall; varying float lit;
      void main(){ float t = time * how.y * .35 + how.x; vec3 p = position + vec3(sin(t) + .5 * sin(t * 2.3 + how.z), .35 * sin(t * 1.7 + how.z), cos(t * .8 + how.z) + .4 * sin(t * 1.9)) * 1.1;
        float beat = fract(time * .16 * how.y + how.x); lit = night * smoothstep(0., .10, beat) * smoothstep(.62, .22, beat); vec4 e = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * e; float px = .24 * how.w * projectionMatrix[1][1] * tall * .5 / -e.z; lit *= min(1., .8 + px / 5.) * smoothstep(1.5, 5., -e.z); gl_PointSize = lit > .002 ? max(px, 7.) : 0.; }`, fragmentShader: `
      varying float lit; void main(){ float r = length(gl_PointCoord - .5) * 2.; if (r > 1.) discard; float core = smoothstep(.20, .04, r), halo = pow(1. - r, 2.6); gl_FragColor = vec4(vec3(1., .86, .32) * core * 5. + vec3(.62, .78, .16) * halo * .85, 1.) * lit;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); this.points.frustumCulled = false; this.points.renderOrder = 5;
  }
  step(dt: number, night: number, tall: number) { this.u.time.value += dt; this.u.night.value = Math.max(0, night * 2 - 1); this.u.tall.value = tall; this.points.visible = night > 0.5; }
}
