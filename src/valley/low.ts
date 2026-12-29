// The low plants at River bend: ankle-high ferns, a few big ones in clumps, clubmoss, small horsetails and pebbles, lying as thickly as bed.ts says. Scenery only, like litter.ts: not in plants(), so animals and the camera take no notice of it.
// Three layers, all from the same shapes: plants that bend round the animals near the camera, lighter shapes further off, and beyond them a picture of the bed from above that the ground wears (land.ts).
import * as THREE from 'three';
import { bodyOf, noise, random } from './world';
import { BED, FRESH, PARTS, read, TURNED, WIDE, within, YIELD } from './bed';
import { Shape, wind } from './flora';
import { smooth } from './motion';
import { once } from './thrift';

const V3 = THREE.Vector3, { abs, cos, sin, PI, hypot, floor, max, min } = Math, GOLD = 2.39996;
const v = (x: number, y: number, z: number) => new V3(x, y, z), C = (r: number, g: number, b: number) => new THREE.Color(r, g, b);

// ---- what the shaders share
const blank = () => { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; return t; };
/** The bed as a picture (cover, bronze, damp margin, height), the bed from above, and where the animals press on it. Filled when a valley opens. */
export const shared = { bedMap: { value: blank() as THREE.Texture }, bedTop: { value: blank() as THREE.Texture }, press: { value: blank() as THREE.Texture }, pressAt: { value: new THREE.Vector2() }, eyeAt: { value: new V3() } };
const PIXELS = 512;
export const BEDGLSL = `uniform sampler2D bedMap; vec4 bedAt(vec2 q){ return texture2D(bedMap, (q - vec2(${(BED.x - BED.step / 2).toFixed(2)}, ${(BED.z - BED.step / 2).toFixed(2)})) / vec2(${(BED.w * BED.step).toFixed(1)}, ${(BED.h * BED.step).toFixed(1)})); }`;
const LOWEST = -1, TALLEST = 6;
/** Height above the bed's ground, from `bedAt`. */
export const OVER = (y: string, b: string) => `(${y} - (${b}.a * ${TALLEST.toFixed(1)} + ${LOWEST.toFixed(1)}))`;

// ---- shapes, about a metre across at size 1
type Pic = Parameters<Shape['frond']>[0];
const LOWN = v(0, -1.1, 0);
/** Several small ferns in one patch, or one alone. `far`: fewer, wider fronds. */
function tuft(s: Shape, r: () => number, o: { pic: Pic; crowns: number; spread: number; n: number; long: [number, number]; rise: [number, number]; drop: number; wide: number; segs: number; tint?: THREE.Color; dead?: number; far?: boolean }) {
  for (let c = 0; c < o.crowns; c++) {
    const a = c * GOLD + r(), d = o.spread * ((c + 0.3) / o.crowns) ** 0.5, x = cos(a) * d, z = sin(a) * d, own = 0.75 + r() * 0.45, tone = 0.86 + r() * 0.28;
    for (let i = 0; i < o.n; i++) { const q = i / o.n, dead = i < (o.dead ?? 0), hue = (dead ? C(1.6, 0.8, 0.55) : (o.tint ?? C(1, 1, 1)).clone()).multiplyScalar(tone); s.frond(o.pic, v(x, 0.01 + 0.03 * q, z), i * GOLD + r() * 0.8 + c, dead ? 0.12 : o.rise[0] + (o.rise[1] - o.rise[0]) * q + (r() - 0.5) * 0.25, dead ? 0.35 : o.drop * (0.8 + r() * 0.5) * (o.segs === 1 ? 0.45 /* in one piece: its middle way */ : 1), (o.long[0] + (o.long[1] - o.long[0]) * r()) * own, { segs: o.segs, wide: o.wide * (0.85 + r() * 0.3), fold: 0, roll: (r() - 0.5) * 0.8, shade: dead ? [0.3, 0.7] : o.far ? [0.55, 0.98] : [0.22, 1.05], tint: hue.multiplyScalar(0.8 + r() * 0.4), heart: LOWN, soft: 0.42, sag: 1.35 }); }
  }
}
export const LOW = ['mat', 'run', 'hard', 'tall', 'moss', 'tail', 'stone'] as const;
export type Kind = (typeof LOW)[number];
const shapes: Record<Exclude<Kind, 'stone'>, (s: Shape, r: () => number, far: boolean) => void> = {
  mat(s, r, far) { tuft(s, r, { pic: 'fernlet', far, crowns: far ? 3 : 5, spread: 0.5, n: far ? 4 : 6, long: [0.36, 0.64], rise: [0.42, 1.25], drop: 1.0, wide: far ? 1.25 : 1.3, segs: 2, dead: far ? 0 : 1 }); },
  run(s, r, far) { tuft(s, r, { pic: 'plumelet', far, crowns: far ? 3 : 8, spread: 0.6, n: far ? 2 : 3, long: [0.2, 0.4], rise: [0.35, 1.2], drop: 1.2, wide: far ? 0.82 : 0.72, segs: far ? 1 : 2, tint: C(1.1, 1.04, 0.95) }); },
  hard(s, r, far) { tuft(s, r, { pic: 'bladelet', far, crowns: far ? 1 : 2, spread: 0.36, n: far ? 6 : 10, long: [0.36, 0.62], rise: [0.35, 1.25], drop: 1.15, wide: far ? 0.6 : 0.55, segs: 2, tint: C(0.98, 0.9, 0.95), dead: far ? 0 : 1 }); },
  tall(s, r, far) { tuft(s, r, { pic: 'fern', crowns: 1, spread: 0, n: far ? 7 : 13, long: [0.8, 1.15], rise: [0.5, 1.35], drop: 1.35, wide: far ? 2 : 1.6, segs: far ? 2 : 5, tint: C(1, 0.95, 0.95), dead: far ? 0 : 3 }); },
  moss(s, r, far) { for (let i = 0; i < (far ? 5 : 15); i++) { const a = i * GOLD, d = 0.45 * ((i + 0.4) / (far ? 5 : 15)) ** 0.5; s.frond('monkey', v(cos(a) * d, -0.01, sin(a) * d), r() * PI * 2, 0.7 + r() * 0.6, 0.3 - r() * 0.8, 0.15 + r() * 0.16, { segs: far ? 1 : 2, wide: far ? 2 : 1.15, roll: r() * PI, tint: C(1.6, 1.6, 0.9).multiplyScalar(0.8 + r() * 0.4), shade: [0.35, 1.05], heart: LOWN, soft: 0.6 }); } },
  tail(s, r, far) { const n = far ? 6 : 13; for (let i = 0; i < n; i++) { const a = i * GOLD + r(), d = 0.42 * ((i + 0.5) / n) ** 0.5, old = i === n - 1; for (let k = 0; k < (far ? 1 : 2); k++) s.frond((['tail1', 'tail2', 'tail3'] as const)[i % 3], v(cos(a) * d, -0.03, sin(a) * d), a, old ? 0.6 : PI / 2 - r() * 0.22, (r() - 0.3) * 0.3, 0.4 + r() * 0.5, { segs: 1, wide: far ? 1.2 : 0.7, roll: (k * PI) / 2, shade: [0.35, 1.05], tint: old ? C(2.6, 1.7, 1.5) : i % 3 ? C(1.35, 1.3, 1.1) : C(1.05, 1.1, 0.95), heart: LOWN, soft: 0.6 }); } },
};
/** Pebbles half sunk in the mud, a handful to a patch. */
function pebbles(r: () => number, many: number) {
  const s = new Shape(); for (let n = 0; n < many; n++) {
    const g = new THREE.IcosahedronGeometry(1, 1), p = g.getAttribute('position'), a = n * GOLD, d = 0.55 * r() ** 0.6, k = n < 1 ? 0.07 + r() * 0.06 : 0.018 + r() * 0.04, x = cos(a) * d, z = sin(a) * d, turn = r() * 6, tone = 0.7 + r() * 0.6;
    for (let i = 0; i < p.count; i++) { const q = v(p.getX(i), p.getY(i), p.getZ(i)), lump = 1 + (noise(q.x * 1.3 + n * 5, q.y * 1.3 + q.z * 1.1) - 0.5) * 1.1, m = v(0, 0, 0); for (let j = 0; j < 3; j++) m.add(v(p.getX(i - (i % 3) + j), p.getY(i - (i % 3) + j), p.getZ(i - (i % 3) + j))); /* half by faces, half round: worn stone, neither eggs nor crystals */ m.normalize().lerp(q.clone().normalize(), 0.92).normalize(); q.multiplyScalar(lump); const px = q.x * 1.25, pz = q.z * 0.85; s.idx.push(s.point(v(x + (px * cos(turn) - pz * sin(turn)) * k, (q.y * 0.5 + 0.04) * k, z + (px * sin(turn) + pz * cos(turn)) * k), v(m.x * cos(turn) - m.z * sin(turn), m.y * 1.4, m.x * sin(turn) + m.z * cos(turn)).normalize(), (px + n * 3) * k * 2.6 + q.y * k, pz * k * 2.6 + q.y * k, C(tone, tone * (0.92 + 0.06 * r()), tone * 0.86).multiplyScalar(0.3 + 0.7 * smooth(-0.35, 0.45, q.y)), 0)); }
  } return s;
}

// ---- where they stand
const CELL = 8, TRIES = 215;
const id = (i: number, j: number) => (i + 512) * 1024 + j + 512;
interface Cell { at: THREE.Vector3; m: Record<Kind, Float32Array>; c: Record<Kind, Float32Array> }
export interface Sprig { kind: Kind; x: number; y: number; z: number; size: number; turn: number; tint: [number, number, number] }
/** What grows in one square of ground: the same every time it is asked. */
export function sprigs(bed: Float32Array, i: number, j: number): Sprig[] {
  const r = random((i + 90) * 811 + j + 90), out: Sprig[] = [], b: number[] = [];
  for (let n = 0; n < TRIES; n++) {
    const x = (i + r()) * CELL, z = (j + r()) * CELL, q = r(), pick = r(), old = r(), turn = r() * PI * 2, light = r(); read(bed, x, z, b); const [cover, bronze, margin, y, big] = b;
    if (cover + margin < 0.03) continue; const fine = noise(x * 1.1 + 7, z * 1.1), here = smooth(0.22, 0.78, cover + (fine - 0.5) * 0.5);
    if (q > 0.88 && old < (margin > 0.1 ? 0.7 * margin + 0.1 : 0.55 * smooth(0.12, 0.25, cover) * smooth(0.65, 0.4, cover) * smooth(0.5, 0.65, noise(x * 0.3 + 5, z * 0.3 + 60)))) { out.push({ kind: 'stone', x, y, z, size: 0.6 + light + (light * 13 % 1 > 0.88 ? 1.6 : 0) /* now and then a big one */, turn, tint: [0.85 + light * 0.3, 0.85 + light * 0.3, 0.85 + light * 0.3] }); continue; }
    if (q > here * 0.92) continue; const tall = big > 0.3 && pick < 0.17 * big, wet = margin > 0.25 && pick > 1 - 0.85 * margin * smooth(0.34, 0.56, noise(x * 0.45 + 31, z * 0.45));
    const kind: Kind = tall ? 'tall' : wet ? 'tail' : pick < 0.42 ? 'mat' : pick < 0.68 ? 'run' : pick < 0.86 ? 'hard' : 'moss', edge = 0.6 + 0.4 * smooth(0.2, 0.7, cover), size = (wet ? 0.55 + 0.5 * light : tall ? 0.55 + 0.6 * light : (0.84 + 0.7 * old * old + 0.1 * light) * (0.9 + 0.4 * big)) * edge;
    const t = min(1, max(0, bronze + (old - 0.5) * 0.7)), dead = kind !== 'moss' && kind !== 'tail' && light * 7 % 1 > 0.93, l = (0.72 + 0.5 * light) * (kind === 'moss' ? 0.9 : 1), k = kind === 'tail' ? t * 0.4 : t;
    out.push({ kind, x, y, z, size, turn, tint: dead ? [1.65 * l, 0.84 * l, 0.56 * l] : ([0, 1, 2].map((a) => l * (FRESH[a] + (TURNED[a] - FRESH[a]) * k)) as [number, number, number]) });
  }
  return out;
}

// ---- drawing
/** Metres from the camera: where near shapes give way to light ones, and where those have shrunk into the ground's own picture of them. */
const SWAP = 13, END = 60, MIX = 4, SHADE = 14;
/** Horsetails and stones mark the pools' rims, and are seen from the air: they stay to here, and don't thin with height. */
const RIM = 96, /** where the first of the far plants end; the last do at END */ FIRST = 28;
const ROOM = { near: 3500, far: 4500 }, STEP = 2, TURN = 0.12, SPARE = 8; // a square's own half-width; a turn moves the far ones further, which is added below
const VERTEX = `attribute float bend; uniform float wind; uniform vec3 eyeAt; uniform sampler2D press; uniform vec2 pressAt; varying float vShade;`;
/** `span`: grows in from the first two numbers and is gone between the last two. */
const GROW = (span: [number, number, number, number]) => `
  float stiff = step(.87, uv.x) * step(uv.y, .21); /* a horsetail */ vec3 root = instanceMatrix[3].xyz; float away = distance(eyeAt, root) + 2.5 * (fract(root.x * 7.31 + root.z * 3.77) - .5); transformed *= smoothstep(${span[0].toFixed(1)}, ${span[1].toFixed(1)}, away) * ${span[3] === END ? `smoothstep(0., -10., away * mix(1., ${(END / RIM).toFixed(3)}, stiff) - mix(${FIRST.toFixed(1)}, ${END.toFixed(1)}, fract(root.x * 3.17 + root.z * 5.71))) /* each ends at a distance of its own, or the bed would stop at a line */` : `smoothstep(${span[3].toFixed(1)}, ${span[2].toFixed(1)}, away)`};
  transformed *= smoothstep(0., .1, fract(root.x * 3.17 + root.z * 5.71) + .1 - .42 * smoothstep(5., 14., eyeAt.y - root.y) * (1. - stiff) - .68 * smoothstep(17., 32., eyeAt.y - root.y) * (1. - stiff)); /* fewer from higher up, where the ground's own picture of the bed is enough */
  { float gust = sin(wind * .55 + root.x * .07 + root.z * .05) * .5 + .6; transformed.xz += bend * .028 * gust * vec2(sin(wind * 1.7 + root.x * 1.3 + position.x), cos(wind * 1.35 + root.z * 1.7 + position.z)); }
  ${YIELD}`;
function dressed(m: THREE.Material, span: [number, number, number, number], still = false) {
  m.customProgramCacheKey = () => `low${span.join()}${still}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { wind, eyeAt: shared.eyeAt, press: shared.press, pressAt: shared.pressAt });
    s.vertexShader = `${VERTEX}\n${s.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>\n${still ? 'float away = distance(eyeAt, instanceMatrix[3].xyz); transformed *= smoothstep(' + span[0].toFixed(1) + ', ' + span[1].toFixed(1) + ', away) * smoothstep(' + span[3].toFixed(1) + ', ' + span[2].toFixed(1) + ', away); vShade = 0.;' : GROW(span)}`);
    if (!still && (m as THREE.MeshLambertMaterial).isMeshLambertMaterial) s.fragmentShader = `varying float vShade;\n${s.fragmentShader}`.replace('#include <shadowmap_pars_fragment>', once('true')).replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = (mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.3, .6, .1))), .16) + .006) * (1. - .32 * vShade); /* a little grey, for the sky in the leaves */').replace('#include <normal_fragment_maps>', 'normal = normalize(mix(normalize(vNormal), normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz), vMapUv.x > .87 && vMapUv.y < .21 ? .75 : .3)); /* a bed of leaves is lit from above whichever side of a leaf shows, and upright stems too, or they turn black by moonlight */')
      .replace('#include <alphatest_fragment>', '{ vec2 px = max(abs(dFdx(vMapUv)), abs(dFdy(vMapUv))) * 2048.; diffuseColor.a *= 1. + max(0., log2(max(px.x, px.y))) * .05; }\n#include <alphatest_fragment>');
  }; return m;
}
/** 0 to 1: the lowest are the first to go as the camera climbs (GROW). Each square lists its highest first, so those that have gone needn't be sent. */
const rank = (s: { x: number; z: number }) => { const k = s.x * 3.17 + s.z * 5.71; return k - floor(k); }, left = (up: number) => 1 - 0.42 * smooth(5, 14, up) - 0.58 * smooth(17, 32, up);
export class Low {
  readonly group = new THREE.Group(); readonly press = new Press(); private cells = new Map<number, Cell>(); private near = {} as Record<Kind, THREE.InstancedMesh>; private far = {} as Record<Kind, THREE.InstancedMesh>; private last = new V3(Infinity, 0, 0); private faced = new V3(); private seen = new V3(Infinity, 0, 0); private shade = {} as Record<Kind, number>;
  constructor(private bed: Float32Array, private ground: (x: number, z: number) => number, leaf: THREE.Texture, grain: THREE.Texture, renderer: THREE.WebGLRenderer) {
    const d = new Uint8Array(BED.w * BED.h * 4); for (let k = 0; k < BED.w * BED.h; k++) { const p = k * PARTS; d.set([255 * bed[p], 255 * bed[p + 1], 255 * bed[p + 2], (255 * (bed[p + 3] - LOWEST)) / TALLEST].map((a) => max(0, min(255, Math.round(a)))), k * 4); }
    const map = new THREE.DataTexture(d, BED.w, BED.h); map.magFilter = map.minFilter = THREE.LinearFilter; map.needsUpdate = true; shared.bedMap.value = map;
    const plant = (span: [number, number, number, number], soft: boolean) => dressed(new THREE.MeshLambertMaterial({ map: leaf, vertexColors: true, alphaTest: 0.42, alphaToCoverage: soft, side: THREE.DoubleSide }), span);
    const close = plant([-2, -1, SWAP, SWAP + MIX], true), light = plant([SWAP - 1, SWAP + MIX - 1, END - 18, END], true), cast = dressed(new THREE.MeshDepthMaterial({ map: leaf, alphaTest: 0.5, side: THREE.DoubleSide }), [-2, -1, SHADE - 7, SHADE]), stony = (span: [number, number, number, number]) => dressed(new THREE.MeshStandardMaterial({ map: grain, color: C(0.80, 0.72, 0.60), vertexColors: true, roughness: 0.9 }), span, true), rock = stony([-2, -1, 20, 26]), rockFar = stony([18, 24, RIM - 16, RIM]);
    for (const kind of LOW) {
      const make = (far: boolean) => { let s = new Shape(); if (kind === 'stone') s = pebbles(random(31), far ? 1 : 6); else { shapes[kind](s, random(91), far); if (kind !== 'tail') for (let k = 1; k < s.pos.length; k += 3) s.pos[k] = max(s.pos[k], 0.022 + 0.012 * sin(k)); /* a tip that curls down rests on the ground, or a plant looks like scraps of leaf */ } const o = new THREE.InstancedMesh(s.build(), kind === 'stone' ? (far ? rockFar : rock) : far ? light : close, far ? ROOM.far : ROOM.near); o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(o.count * 3), 3); o.count = 0; o.frustumCulled = false; o.receiveShadow = true; this.group.add(o); return o; };
      const n = (this.near[kind] = make(false)); this.far[kind] = make(true); if (kind === 'stone') continue; n.castShadow = kind === 'tall' || kind === 'tail'; /* the shade of the lowest is painted: under a bed it can't be told from the leaves' own */ n.customDepthMaterial = cast; let all = 0; n.onBeforeShadow = () => { all = n.count; n.count = this.shade[kind]; }; n.onAfterShadow = () => { n.count = all; }; // only the nearest squares cast shadows: they come first
    }
    shared.bedTop.value = this.above(leaf, renderer);
  }
  /** The bed photographed from straight above, 8 m square and without edges: what the ground wears beyond the plants and between them. Alpha is height. */
  private above(leaf: THREE.Texture, renderer: THREE.WebGLRenderer) {
    const size = 8, t = new THREE.WebGLRenderTarget(1024, 1024, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 2, samples: 4 }), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(size / 2, -size / 2 /* mirrored: seen from above with z upwards, x runs to the left */, size / 2, -size / 2, 0, 10), r = random(17); cam.position.set(0, 5, 0); cam.up.set(0, 0, 1); cam.lookAt(0, 0, 0);
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { map: { value: leaf } }, vertexShader: 'attribute vec3 color; varying vec3 vC; varying vec2 vU; varying float vY; void main(){ vC = color * instanceColor; vU = uv; vec4 p = instanceMatrix * vec4(position, 1.); vY = p.y; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: 'uniform sampler2D map; varying vec3 vC; varying vec2 vU; varying float vY; void main(){ vec4 c = texture2D(map, vU); if (c.a < .4) discard; gl_FragColor = vec4(sqrt(clamp(c.rgb * vC * mix(.3, 1.25, smoothstep(.02, .34, vY)) * 2.5, 0., 1.)), .35 + .65 * clamp(vY / .36, 0., 1.)); }' });
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = v(0, 1, 0); for (const kind of ['mat', 'run', 'hard', 'moss'] as const) { const n = { mat: 170, run: 90, hard: 70, moss: 30 }[kind], o = new THREE.InstancedMesh(this.near[kind].geometry, m, n * 9); let k = 0; for (let i = 0; i < n; i++) { const x = (r() - 0.5) * size, z = (r() - 0.5) * size, s = 0.65 + r() * 0.55, l = 0.55 + r() * 0.8, w = r(), dead = r() > 0.93; q.setFromAxisAngle(up, r() * 6.3); for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) { o.setMatrixAt(k, M.compose(v(x + a * size, 0, z + b * size), q, v(s, s, s))); o.setColorAt(k++, dead ? C(l * 1.9, l * 0.9, l * 0.8) : C(l * (0.85 + w * 0.4), l, l * (1.1 - w * 0.3))); } } o.frustumCulled = false; scene.add(o); }
    const was = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha(); renderer.setClearColor(0x000000, 0); renderer.setRenderTarget(t); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(null); renderer.setClearColor(was, alpha); m.dispose(); for (const o of scene.children) (o as THREE.InstancedMesh).dispose(); this.top = t; return t.texture;
  }
  private top!: THREE.WebGLRenderTarget;
  private cell(i: number, j: number): Cell {
    const k = id(i, j), old = this.cells.get(k); if (old) return old; const flat = (x: number, z: number) => { const y = this.ground(x, z); return [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]].every(([a, b]) => abs(this.ground(x + a, z + b) - y) < 0.4); } /* not on the face of a cut bank */, all = sprigs(this.bed, i, j).filter((s) => flat(s.x, s.z)), M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = v(0, 1, 0), m = {} as Cell['m'], c = {} as Cell['c'];
    for (const kind of LOW) { const mine = all.filter((s) => s.kind === kind).sort((a, b) => rank(b) - rank(a)); m[kind] = new Float32Array(mine.length * 16); c[kind] = new Float32Array(mine.length * 3); mine.forEach((s, n) => { M.compose(v(s.x, this.ground(s.x, s.z) - 0.015, s.z), q.setFromAxisAngle(up, s.turn), v(s.size, s.size, s.size)).toArray(m[kind], n * 16); c[kind].set(s.tint, n * 3); }); }
    const cell = { at: v((i + 0.5) * CELL, all[0]?.y ?? 0, (j + 0.5) * CELL), m, c }; this.cells.set(k, cell); return cell;
  }
  /** Gathers what the camera sees again when it has moved or turned a little. Squares just outside the picture come too, so nothing is missing before the next time. */
  update(eye: THREE.Vector3, facing: THREE.Vector3, view: THREE.Frustum, /** a still picture: work out every square now */ now: boolean) {
    shared.eyeAt.value.copy(eye); if (this.last.distanceTo(eye) < STEP && this.faced.distanceTo(facing) < TURN) return; this.last.copy(eye); this.faced.copy(facing);
    const jumped = this.seen.distanceTo(eye) > 12; this.seen.copy(eye); const reach = RIM + STEP + 8, ball = new THREE.Sphere(new V3(), SPARE), list: { cell: Cell; d: number }[] = [], want: { i: number; j: number; d: number }[] = []; for (const o of [...Object.values(this.near), ...Object.values(this.far)]) o.count = 0; for (const kind of LOW) this.shade[kind] = 0;
    if (eye.y < reach + 4) for (let i = floor((eye.x - reach) / CELL); i <= floor((eye.x + reach) / CELL); i++) for (let j = floor((eye.z - reach) / CELL); j <= floor((eye.z + reach) / CELL); j++) {
      const x = (i + 0.5) * CELL, z = (j + 0.5) * CELL; if (!within(x, z) && !within(x - CELL, z) && !within(x + CELL, z)) continue; if (hypot(x - eye.x, z - eye.z) > reach) continue; ball.center.set(x, this.ground(x, z), z); const d = ball.center.distanceTo(eye); ball.radius = SPARE + (TURN + 0.02) * d; if (d < reach && view.intersectsSphere(ball)) want.push({ i, j, d });
    }
    want.sort((a, b) => a.d - b.d); let more = now || jumped ? Infinity : 3; /* new squares a frame, nearest first: all at once would show as a hitch */ for (const { i, j, d } of want) { const known = this.cells.has(id(i, j)); if (!known && more-- <= 0) { this.last.x = Infinity; continue; } list.push({ cell: this.cell(i, j), d }); }
    const half = CELL * 0.71 + STEP + 0.6;
    for (const { cell, d } of list) for (const kind of LOW) for (const [o, on] of [[this.near[kind], d < (kind === 'stone' ? 26 : SWAP + MIX) + half], [this.far[kind], d > (kind === 'stone' ? 18 : SWAP - 1) - half && d < (kind === 'stone' || kind === 'tail' ? RIM : END) + half]] as const) {
      const all = cell.c[kind].length / 3, n = kind === 'stone' || kind === 'tail' ? all : Math.ceil(all * min(left(eye.y - cell.at.y - STEP) + 0.12, o === this.far[kind] ? 0.9 - max(0, d - half - FIRST) / (END - FIRST) : 1)); if (!on || !o || n <= 0) continue; if (o.count + n > o.instanceMatrix.count) { console.warn(`No room for more ${kind}`); continue; } (o.instanceMatrix.array as Float32Array).set(n < all ? cell.m[kind].subarray(0, n * 16) : cell.m[kind], o.count * 16); (o.instanceColor!.array as Float32Array).set(n < all ? cell.c[kind].subarray(0, n * 3) : cell.c[kind], o.count * 3); o.count += n; if (o === this.near[kind] && d < SHADE + half) this.shade[kind] = o.count;
    }
    for (const o of [...Object.values(this.near), ...Object.values(this.far)]) { o.visible = o.count > 0; for (const a of [o.instanceMatrix, o.instanceColor!]) { a.clearUpdateRanges(); a.addUpdateRange(0, o.count * a.itemSize); a.needsUpdate = true; } }
  }
  dispose() { shared.bedMap.value.dispose(); this.top.dispose(); this.press.dispose(); }
}

// ---- the animals' weight
/** Metres between the ground and the belly; the others are about 0.9. */
const BELLY: Record<string, number> = { sarcosuchus: 0.1, dimetrodon: 0.12, polacanthus: 0.35, tanystropheus: 0.15, archelon: 0.04, psittacosaurus: 0.2, velociraptor: 0.3, sinosauropteryx: 0.12, gallimimus: 1.1, diplodocus: 1.6 };
interface Tread { ball: [number, number, number]; yaw: number; swing: boolean; age: number; u: number }
export interface Beast { kind: string; y: number; shade: readonly number[]; walker: { x: number; z: number; h: number; air: number } }
interface Mark { x: number; z: number; yaw: number; long: number; wide: number; at: number }
/** Seconds that trodden plants stay down, and by when they are up again. */
export const DOWN = 9, RISEN = 34;
export const trodden = (age: number) => 1 - smooth(DOWN, RISEN, age);
/** A picture from above of where animals press on the plants, drawn again for every frame from a list of footfalls, so it doesn't matter where the camera has been. */
export class Press {
  /** Two, taking turns: the plants read the one drawn last time, 1/30 s ago. Reading the one just drawn made the graphics chip stop and wait for it, about 0.8 ms a frame. */
  private targets = [0, 1].map(() => ({ t: new THREE.WebGLRenderTarget(PIXELS, PIXELS, { type: THREE.HalfFloatType, depthBuffer: false }), at: new THREE.Vector2() })); marks: Mark[] = []; private time = 0; private was = new WeakMap<object, boolean>(); private scene = new THREE.Scene(); private cam = new THREE.OrthographicCamera(WIDE / 2, -WIDE / 2, WIDE / 2, -WIDE / 2, 0, 10); private quad: THREE.InstancedMesh; private how: THREE.InstancedBufferAttribute; private n = 0; private idle = 0; private m = new THREE.Matrix4(); private q = new THREE.Quaternion();
  constructor() {
    const max = 1400, g = new THREE.PlaneGeometry(2, 2).rotateX(-PI / 2); this.how = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); g.setAttribute('how', this.how);
    const add = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor } as const;
    this.quad = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ ...add, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, vertexShader: 'attribute vec4 how; varying vec2 vP, vOut, vOn; varying vec4 vHow; void main(){ vP = position.xz; vHow = how; mat3 t = mat3(instanceMatrix); vOut = (t * vec3(position.x / dot(t[0], t[0]), 0., position.z / dot(t[2], t[2]))).xz; vOn = normalize(t[0].xz); gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec2 vP, vOut, vOn; varying vec4 vHow; void main(){ float r = length(vP); if (r > 1.) discard; float f = smoothstep(1., vHow.w < 0. ? .8 : .5, r); vec2 off = normalize(vOut + 1e-5) * smoothstep(0., .3, r); gl_FragColor = vec4(normalize(mix(off, vOn, max(0., vHow.w)) + 1e-5) * f * vHow.x, vHow.y * f * f, vHow.z * pow(1. - r * r, 1.5)); }' }), max); this.quad.frustumCulled = false; this.scene.add(this.quad); this.cam.up.set(0, 0, 1);
  }
  private at = new THREE.Vector2(); private eye = new V3();
  /** How much of the shade under an animal here the picture carries, 0 to 1; `Contact` draws the rest. */
  share(x: number, z: number) { return within(x, z) * smooth(WIDE / 2 - 1, WIDE / 2 - 9, max(abs(x - this.at.x), abs(z - this.at.y))) * smooth(42, 32, hypot(x - this.eye.x, z - this.eye.z)) * smooth(26, 18, this.eye.y); }
  clear() { this.marks.length = 0; }
  dispose() { for (const { t } of this.targets) t.dispose(); }
  private put(x: number, z: number, yaw: number, long: number, wide: number, push: number, squash: number, shade: number, onward: number) { if (this.n >= this.how.count) return; this.quad.setMatrixAt(this.n, this.m.compose(v(x, 0, z), this.q.setFromAxisAngle(v(0, 1, 0), yaw), v(long, 1, wide))); this.how.setXYZW(this.n++, push, squash, shade, onward); }
  /** Notes where feet came down. */
  step(dt: number, beasts: Beast[], eye: THREE.Vector3, facing: THREE.Vector3) {
    const flat = hypot(facing.x, facing.z) || 1, texel = WIDE / PIXELS, snap = (a: number) => Math.round(a / texel) * texel; this.eye.copy(eye); this.at.set(snap(eye.x + (facing.x / flat) * WIDE * 0.38), snap(eye.z + (facing.z / flat) * WIDE * 0.38));
    this.time += dt; this.marks = this.marks.filter((m) => this.time - m.at < RISEN);
    for (const b of beasts) { if (b.y || b.walker.air > 0.1 || !within(b.walker.x, b.walker.z)) continue; const [, , , sole, across] = b.shade; for (const f of (b.walker as unknown as { feet?: Tread[] }).feet ?? []) { const up = this.was.get(f); this.was.set(f, f.swing); if (up && !f.swing) this.marks.push({ x: f.ball[0], z: f.ball[2], yaw: f.yaw, long: sole * 0.5 + 0.2, wide: across * 0.5 + 0.2, at: this.time }); } }
  }
  draw(renderer: THREE.WebGLRenderer, beasts: Beast[], /** a still picture: read this one */ now: boolean) {
    const { x, y: z } = this.at, far = (a: number, b: number) => this.eye.y > 27 || hypot(a - this.eye.x, b - this.eye.z) > 44 /* too far to see a frond give way */ || Math.abs(a - x) > WIDE / 2 + 6 || Math.abs(b - z) > WIDE / 2 + 6; this.targets.reverse(); const [mine, last] = this.targets, use = now ? mine : last; mine.at.set(x, z); shared.pressAt.value.copy(use.at); shared.press.value = use.t.texture; this.n = 0;
    {
      for (const b of beasts) { const w = b.walker; if (b.y || w.air > 0.1 || far(w.x, w.z)) continue; const [f, long, wide, sole, across] = b.shade, belly = BELLY[b.kind] ?? 0.9, low = belly < 0.5, share = this.share(w.x, w.z), s = bodyOf(b.kind), ahead = low ? (s.front - s.back) / 2 : f, l = low ? (s.front + s.back) / 2 + 0.2 : long * 0.5;
        this.put(w.x + cos(w.h) * ahead, w.z - sin(w.h) * ahead, w.h, l, low ? s.wide + 0.35 : wide * 0.6, low ? 0.8 : 0.15, 1 / belly, 0.66 * share, low ? -1 /* firm to near its edge: no stem may stand up through a flank */ : 0);
        for (const t of (w as unknown as { feet?: Tread[] }).feet ?? []) this.put(t.ball[0], t.ball[2], t.yaw, sole * 0.5 + (t.swing ? 0.1 : 0.02), across * 0.5 + (t.swing ? 0.1 : 0.02), t.swing ? 1 : 0.4 /* fronds beside a planted foot lean, but still stand against it */, t.swing ? 8 + 12 * abs(2 * t.u - 1) /* lifted, but never so high that a frond can stand up through it */ : 20, 0.5 * share, 0); }
      for (const m of this.marks) if (!far(m.x, m.z)) { const k = trodden(this.time - m.at); this.put(m.x, m.z, m.yaw, m.long, m.wide, k, 16 * k, 0, 0.8); }
    }
    this.idle = this.n ? 0 : this.idle + 1; if (this.idle > 2) return; // nothing treads here, and both pictures are blank
    this.quad.count = this.n; this.quad.instanceMatrix.needsUpdate = this.how.needsUpdate = true; this.cam.position.set(x, 5, z); this.cam.lookAt(x, 0, z);
    const auto = renderer.shadowMap.autoUpdate, need = renderer.shadowMap.needsUpdate, was = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha(); renderer.shadowMap.autoUpdate = renderer.shadowMap.needsUpdate = false; renderer.setClearColor(0, 0); renderer.setRenderTarget(mine.t); renderer.clear(); renderer.render(this.scene, this.cam); renderer.setRenderTarget(null); renderer.setClearColor(was, alpha); renderer.shadowMap.autoUpdate = auto; renderer.shadowMap.needsUpdate = need;
  }
}
