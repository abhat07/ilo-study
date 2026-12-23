// Rain and ash: one set of small streaks or flakes that fall through a box in front of the camera and wrap round, so there is always enough of it and it costs one draw.
import * as THREE from 'three';
import { random } from './world';

export class Falling {
  readonly mesh: THREE.Mesh; private u = { time: { value: 0 }, ash: { value: 0 }, much: { value: 0 }, middle: { value: new THREE.Vector3() }, tall: { value: 900 }, tint: { value: new THREE.Color() } };
  constructor(count = 3600) {
    const r = random(301), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count * 4 }, r), 4)); g.instanceCount = count;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: `
      attribute vec4 seed; uniform float time, ash, much, tall; uniform vec3 middle; varying vec2 at; varying float seen;
      void main(){ vec3 box = vec3(90., 44., 70.), fall = mix(vec3(1.6, -17., .6), vec3(.7, -.95, .25), ash) * (.8 + .4 * seed.w);
        vec3 p = mod(seed.xyz * box + fall * time - middle, box) - box * .5 + middle; p.xz += ash * vec2(sin(time * .7 + seed.w * 40.), cos(time * .5 + seed.x * 40.)) * .8;
        vec4 e = viewMatrix * vec4(p, 1.); float px = -e.z * 2. / (projectionMatrix[1][1] * tall), wide = max(mix(.02, .07 + .07 * seed.w, ash), px * 1.5), high = mix(1.25, wide, ash);
        vec3 side = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = mix(normalize(fall), vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), ash);
        at = position.xy * 2.; seen = step(seed.w, much) * smoothstep(5., 11., -e.z) * smoothstep(.5, .4, max(abs(p.x - middle.x) / box.x, max(abs(p.y - middle.y) / box.y, abs(p.z - middle.z) / box.z)));
        gl_Position = seen > 0. ? projectionMatrix * viewMatrix * vec4(p + side * position.x * wide + up * position.y * high, 1.) : vec4(2., 2., 2., 1.); }`, fragmentShader: `
      uniform float ash; uniform vec3 tint; varying vec2 at; varying float seen;
      void main(){ float soft = mix((1. - abs(at.x)) * (1. - at.y * at.y) * .62, smoothstep(1., .3, length(at)) * .62, ash); gl_FragColor = vec4(tint, soft * seen);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.visible = false;
  }
  /** `level` as in extras.ts, and in between while it changes. */
  step(dt: number, level: number, night: number, tall: number, eye: THREE.Vector3, ahead: THREE.Vector3) {
    const u = this.u, ash = level > 2.5; this.mesh.visible = level > 1.2; if (!this.mesh.visible) return;
    u.time.value += dt; u.ash.value = +ash; u.much.value = ash ? (level - 2.5) * 2 : level > 2 ? (2.5 - level) * 2 : (level - 1.2) / 0.8; u.tall.value = tall; u.middle.value.copy(eye).addScaledVector(ahead, 34);
    u.tint.value.set(ash ? '#4d4741' : '#dfe9ef').multiplyScalar(ash ? 1 - 0.5 * night : 1 - 0.55 * night);
  }
}
