// Low cloud on the mountains: a few soft, slow banks that lie just in front of the rock, in the haze's own colour.
import * as THREE from 'three';
import { smooth } from './motion';
import { height } from './world';

const COLS = 28, ROWS = 6, CLEAR = 7; /** metres kept in front of the rock, so no bank is ever cut by it */
/** Which wall, the middle of the bank along it, its length, the height of its foot, and how thick it is, in metres. */
export const BANKS: ['west' | 'south', number, number, number, number][] = [['west', -30, 230, 56, 34], ['west', -230, 170, 64, 28], ['south', 400, 210, 46, 28], ['south', 90, 170, 44, 26]]; // none in the north, where the haze hides them
/** The corners of a bank, row by row from its foot. */
export function bank([wall, mid, long, low, thick]: (typeof BANKS)[number]): THREE.Vector3[] {
  const spot = (s: number, out: number) => (wall === 'south' ? [s, 232 + out] : [-566 - out, s]), at: THREE.Vector3[] = [];
  const reach = Array.from({ length: COLS + 1 }, (_, i) => { const s = mid + (i / COLS - 0.5) * long, rows = new Array<number>(ROWS + 1).fill(Infinity); for (let out = 6, j = 0; out < 200 && j <= ROWS; out += 5) { const [x, z] = spot(s, out), y = height(x, z); while (j <= ROWS && y >= low + (j / ROWS) * thick - CLEAR) rows[j++] = out; } for (let j = 0; j <= ROWS; j++) rows[j] = Math.min(rows[j], 200, j ? rows[j - 1] + 5 : 200); /* never leaning far back, or it shows as a bright fold from below */ return rows; });
  for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= COLS; i++) { const near = reach.slice(Math.max(0, i - 2), i + 3).map((r) => r[j]), out = Math.min(...near) - CLEAR, s = mid + (i / COLS - 0.5) * long, [x, z] = spot(s, out); at.push(new THREE.Vector3(x, low + (j / ROWS) * thick, z)); }
  return at;
}
export class CloudBanks {
  readonly mesh: THREE.Mesh; private time = { value: 0 };
  constructor() {
    const pos: number[] = [], at: number[] = [], index: number[] = [];
    BANKS.forEach((b, k) => { const base = pos.length / 3; bank(b).forEach((p, n) => { const i = n % (COLS + 1), j = Math.floor(n / (COLS + 1)), u = i / COLS, v = j / ROWS; pos.push(p.x, p.y, p.z); at.push((u * b[2]) / 34 + k * 17, (v * b[4]) / 15, smooth(0, 0.3, u) * smooth(1, 0.7, u), v); if (i < COLS && j < ROWS) { const a = base + n; index.push(a, a + 1, a + COLS + 1, a + 1, a + COLS + 2, a + COLS + 1); } }); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('at', new THREE.Float32BufferAttribute(at, 4)); g.setIndex(index);
    const m = new THREE.ShaderMaterial({ uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog) }, fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: 'attribute vec4 at; varying vec4 vAt; varying float vFogDepth; void main(){ vAt = at; vec4 e = viewMatrix * vec4(position, 1.); vFogDepth = -e.z; gl_Position = projectionMatrix * e; }', fragmentShader: `
      uniform float time, fogDensity; uniform vec3 fogColor; varying vec4 vAt; varying float vFogDepth;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){ vec2 q = vAt.xy - vec2(time * .012, 0.); float a = n(q), b = n(q * 2.3 + a + time * .010), c = n(q * 5.1 + b * 1.5), puff = a * .5 + b * .32 + c * .18, top = vAt.w + (.5 - puff) * .9; // a level foot, and a top that billows
        gl_FragColor = vec4(pow(fogColor, vec3(2.2)) * mix(.98, 1.16, smoothstep(.2, .8, vAt.w + (puff - .5))), .72 * vAt.z * smoothstep(0., .26, vAt.w) * smoothstep(1., .82, vAt.w) * smoothstep(.95, .30, top) * smoothstep(.22, .55, puff));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    m.uniforms.time = this.time; this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3;
  }
  step(dt: number) { this.time.value += dt; }
}
