// The ground and water meshes, built from the numbers in river.ts.
import * as THREE from 'three';
import { outside } from './river';
import { drifts, FALL, height, layered, noise, random, sea, spot, toAnimals, toNests, WATER } from './world';
import { ROCK } from './stones';
import { clamp, lerp, smooth } from './motion';
import type { Sky } from './sky';

/** Lines of the ground's grid in one direction: the approved bend's own (300 of them, close in the middle), split where they are too far apart for the new places, then carried on ever more widely. */
function lines(middle: number, from: number, to: number, gap: number, ends: [number, number]) {
  const out: number[] = [], near = 105, far = 420; for (let i = 0; i < 300; i++) { const u = (i / 299) * 2 - 1; out.push(middle + near * u + (far - near) * u ** 5); }
  for (let x = out[0], w = 4; x > ends[0]; w *= x > from ? 1 : 1.13) out.unshift((x -= x > from ? gap : w)); for (let x = out[out.length - 1], w = 4; x < ends[1]; w *= x < to ? 1 : 1.13) out.push((x += x < to ? gap : w));
  return out.flatMap((x, i) => { const g = (out[i + 1] ?? x) - x, n = x > from && x < to ? Math.ceil(g / gap - 0.01) : 1; return Array.from({ length: Math.max(1, n) }, (_, k) => x + (g * k) / Math.max(1, n)); });
}
const XS = lines(-5, -470, 830, 1.7, [-1250, 1900]), ZS = lines(-10, -190, 140, 1.7, [-1400, 420]), BLOCK = 56;
/** The grid cut into blocks, so that only what the camera sees is drawn. `f` gets the first and last column and row of each. */
const blocks = <T>(f: (i0: number, i1: number, j0: number, j1: number) => T | undefined) => { const r: T[] = []; for (let j = 0; j < ZS.length - 1; j += BLOCK) for (let i = 0; i < XS.length - 1; i += BLOCK) { const t = f(i, Math.min(i + BLOCK, XS.length - 1), j, Math.min(j + BLOCK, ZS.length - 1)); if (t) r.push(t); } return r; };
/** Each point carries `shore`: metres from the water's edge (negative in it) and how gently the bank slopes; `cover`; and `kind`: sand, rock, metres of sea over it. The blocks share their points, so there are no seams. */
export function ground() {
  const w = XS.length, n = w * ZS.length, pos = new Float32Array(n * 3), edge = new Float32Array(n * 2), kind = new Float32Array(n * 3), cover = new Float32Array(n * 4); // litter, trodden by animals, damp hollows, low moss
  for (let k = 0; k < n; k++) {
    const x = XS[k % w], z = ZS[Math.floor(k / w)], s = spot(x, z), v = s.leave; pos.set([x, height(x, z, s), z], k * 3); edge.set([s.d, s.soft], k * 2); kind.set([s.sand, s.rock, s.d < 0 ? s.sea * s.deep : x > 500 && s.d < 9 && s.rock < 0.05 ? -clamp(1 - sea(x, z) / 8, 0, 1) : 0], k * 3); /* the last: metres of sea over it, or below zero on the beach: -1 at the sea's edge, 0 8 m up */ if (s.sea === 1 || z < -480 || z > 260) { cover[k * 4] = 1; continue; }
    const wood = smooth(-150, -225, x), out = lerp(s.soft > 0.5 ? outside(x, z) : 1, wood, v), open = v * smooth(150, 200, x), way = s.soft > 0.5 ? toAnimals(x, z) : 99, drift = lerp(layered(x * 0.13, z * 0.13), 0.2 + 0.45 * drifts(x, z), open), clear = Math.min(way + open * (0.5 + (layered(x * 0.09 + 60, z * 0.09) - 0.42) * 11), toNests(x, z) < 6 ? Math.max(0, toNests(x, z)) : 99), /* growth creeps over the tracks here and there, or each would be a neat bare ring */ damp = smooth(0.5, 0.72, layered(x * 0.055 + 40, z * 0.09));
    cover.set([clamp(Math.max((0.42 + 0.58 * smooth(0.28, 0.6, drift)) * smooth(0.6, 5.5, clear), smooth(0.2, 0.8, out)) * smooth(s.soft > 0.5 ? 3 : 0.8, s.soft > 0.5 ? 8 : 3, s.d), 0, 1), smooth(2.6, 0.5, clear + (noise(x * 0.6, z * 0.6) - 0.5) * 1.4), damp * (1 - 0.8 * out) * (1 - s.sand), (0.35 + 0.65 * smooth(0.3, 0.62, layered(x * 0.1 + 9, z * 0.1))) * smooth(0.4, 4.5, clear) * (1 - 0.55 * wood * v)], k * 4);
  }
  const nor = new Float32Array(n * 3), y = (i: number, j: number) => pos[(j * w + i) * 3 + 1]; for (let j = 0; j < ZS.length; j++) for (let i = 0; i < w; i++) { const a = Math.max(0, i - 1), b = Math.min(w - 1, i + 1), c = Math.max(0, j - 1), d = Math.min(ZS.length - 1, j + 1), gx = (y(b, j) - y(a, j)) / (XS[b] - XS[a]), gz = (y(i, d) - y(i, c)) / (ZS[d] - ZS[c]), l = Math.hypot(gx, 1, gz); nor.set([-gx / l, 1 / l, -gz / l], (j * w + i) * 3); }
  const at = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nor, 3), shore: new THREE.BufferAttribute(edge, 2), cover: new THREE.BufferAttribute(cover, 4), kind: new THREE.BufferAttribute(kind, 3) };
  return blocks((i0, i1, j0, j1) => {
    const index: number[] = []; let lo = Infinity, hi = -Infinity; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const h = y(i, j); lo = Math.min(lo, h); hi = Math.max(hi, h); if (i < i1 && j < j1) { const a = j * w + i; index.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); } }
    const g = new THREE.BufferGeometry(); for (const [name, b] of Object.entries(at)) g.setAttribute(name, b); g.setIndex(index); bound(g, i0, i1, j0, j1, lo, hi); return g;
  });
}
const bound = (g: THREE.BufferGeometry, i0: number, i1: number, j0: number, j1: number, lo: number, hi: number) => { const a = new THREE.Vector3(XS[i0], lo, ZS[j0]), b = new THREE.Vector3(XS[i1], hi, ZS[j1]); g.boundingBox = new THREE.Box3(a, b); g.boundingSphere = new THREE.Sphere(a.clone().add(b).multiplyScalar(0.5), a.distanceTo(b) / 2); };
/** The water's surface, only where there is some: river, marsh, lagoon and sea, all at one height so that one mirror serves them. */
export function water() {
  return blocks((i0, i1, j0, j1) => {
    const w = i1 - i0 + 1, h = j1 - j0 + 1, pos: number[] = [], edge: number[] = [], flow: number[] = [], salt: number[] = [], index: number[] = [];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = XS[i0 + i], z = ZS[j0 + j], s = spot(x, z); pos.push(x, WATER, z); edge.push(s.d, s.soft); flow.push(...s.flow); salt.push(s.sea); if (i && j) { const a = (j - 1) * w + i - 1, t = [a, a + w, a + 1, a + 1, a + w, a + w + 1]; if (t.some((v) => edge[v * 2] < 4)) index.push(...t); } }
    if (!index.length) return undefined; const g = new THREE.BufferGeometry(), f = (n: string, a: number[], k: number) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); f('position', pos, 3); f('shore', edge, 2); f('flow', flow, 2); f('salt', salt, 1); f('normal', pos.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3); g.setIndex(index); bound(g, i0, i1, j0, j1, WATER, WATER); return g;
  });
}

/** Four layers of smooth repeating noise in one small picture: far cheaper for the graphics chip than working noise out at every pixel. */
const cloud = (() => { const n = 256, d = new Uint8Array(n * n * 4), r = random(9), grid = Array.from({ length: 4 }, () => Float32Array.from({ length: 64 * 64 }, r)); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 4; c++) { const fx = x / 4, fy = y / 4, i = Math.floor(fx), j = Math.floor(fy), u = smooth(0, 1, fx - i), v = smooth(0, 1, fy - j), g = (a: number, b: number) => grid[c][(b & 63) * 64 + (a & 63)]; d[(y * n + x) * 4 + c] = 255 * ((g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v); } const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; })();
const NOISE = `uniform sampler2D cloud; vec4 soft4(vec2 p){ return texture2D(cloud, p / 64.); }`;
/** Three.js's lighting with fainter shadows where `much` (0 to 1) says so: open water and the deep sea bed don't show the sharp edge of a cliff's shadow. */
const fainter = (much: string) => { const c = THREE.ShaderChunk.lights_fragment_begin, r = c.replace(/(receiveShadow \) \? )(getShadow\( directionalShadowMap[^;]*?)( : 1\.0;)/, `$1 mix( 1., $2, 1. - ${much} )$3`); if (r === c) throw new Error('three.js changed its lighting code: shadows on the sea need a new way'); return r; };
/** Seconds, for everything that moves with the water: ripples, breakers, and the thin sheet that runs up the beach after each one. */
const clock = { value: 0 }, BEAT = '6.5';
/** Mud, forest litter and gravel, laid by where a point is. Wet ground is only darker and shinier, never lower: the animals need it flat. */
export function groundMaterial(pic: (name: string, colour?: boolean) => THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1 }), tile = (n: string, c: boolean) => { const t = pic(n, c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return { value: t }; };
  const tiles: Record<string, THREE.IUniform> = {}; for (const k of ['mud', 'litter', 'gravel', 'sand', 'rock']) { tiles[`${k}C`] = tile(`${k}-colour`, true); tiles[`${k}N`] = tile(`${k}-normal`, false); }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, tiles, { cloud: { value: cloud }, time: clock });
    s.vertexShader = `attribute vec2 shore; attribute vec4 cover; attribute vec3 kind; varying vec2 vShore; varying vec4 vCover; varying vec3 vAt, vKind;\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvShore = shore; vCover = cover; vAt = position; vKind = kind;');
    s.fragmentShader = `varying vec2 vShore; varying vec4 vCover; varying vec3 vAt, vKind; uniform sampler2D mudC, mudN, litterC, litterN, gravelC, gravelN, sandC, sandN; uniform float time; float wet, stony, film; vec3 bump, face;${NOISE}${ROCK}
      // each tile is used twice, turned and at another size, and noise picks which shows, to hide the repeat. Only what shows is read.
      void lay(sampler2D c, sampler2D b, vec2 p, vec2 dx, vec2 dy, float pick, out vec3 col, out vec3 nor){
        col = vec3(0.); nor = vec3(0.); mat2 r = mat2(.8, .6, -.6, .8);
        if (pick < .99) { col += textureGrad(c, p, dx, dy).rgb * (1. - pick); nor += (textureGrad(b, p, dx, dy).xyz * 2. - 1.) * (1. - pick); }
        if (pick > .01) { vec2 q = r * p * .81 + 3.7; dx = r * dx * .81; dy = r * dy * .81; col += textureGrad(c, q, dx, dy).rgb * pick; vec3 n = textureGrad(b, q, dx, dy).xyz * 2. - 1.; n.xy = mat2(.8, -.6, .6, .8) * n.xy; nor += n * pick; } }
      ${s.fragmentShader}`.replace('#include <map_fragment>', `
        vec2 p = vec2(vAt.x, -vAt.z) / 2.6, dx = dFdx(p), dy = dFdy(p); vec4 s1 = soft4(vAt.xz * .05), s2 = soft4(vAt.xz * .16 + 11.), s3 = soft4(vAt.xz * 1.3), s4 = soft4(vAt.xz * 6.1 + 5.);
        float big = s1.x, mid = mix(s2.x, s3.z, .3), fine = mix(s3.x, s4.x, .35), rag = (mid - .5) * .5 + (fine - .5) * .55, pick = smoothstep(.42, .58, s2.y + (fine - .5) * .25), d = vShore.x, inner = vShore.y, tread = vCover.y;
        float stones = inner * smoothstep(.47, .64, s2.z + rag * .5 - max(0., d - 3.) * .055) + (1. - inner) * smoothstep(1.4, .2, d + rag) * .7, leaves = smoothstep(.12, .70, vCover.x + rag * 1.3);
        vec3 c1, c2 = vec3(0.), c3 = vec3(0.), n1, n2 = vec3(0., 0., 1.), n3 = n2; float bed = smoothstep(3., 5., vKind.z); /* deep sea bed: no detail, it can't be seen */ if (bed < 1.) lay(mudC, mudN, p, dx, dy, pick, c1, n1); else { c1 = vec3(.2); n1 = vec3(0., 0., 1.); leaves = stones = 0.; } if (leaves > .01) lay(litterC, litterN, p, dx, dy, pick, c2, n2); if (stones > .01) lay(gravelC, gravelN, p, dx, dy, pick, c3, n3);
        c1 = mix(c1, vec3(.222, .166, .108) * (.8 + .4 * s4.y), smoothstep(.40, .62, s2.w + rag * .4) * .8) * vec3(1.24, 1.16, 1.04); // smooth mud between the cracked patches
        vec3 col = mix(c1, c3, stones); bump = mix(n1, n3, stones); col = mix(col, c2 * 1.25, leaves); bump = mix(bump, n2, leaves);
        float moss = smoothstep(.30, .80, vCover.w * .75 + rag * 1.2 + (s4.z - .5) * .5) * (1. - stones) * smoothstep(3., 7., d); col = mix(col, vec3(.070, .100, .026) * (.55 + 1.1 * fine) * (.7 + 3. * dot(col, vec3(.33))), moss * .72);
        col *= mix(.80, 1.16, big) * mix(.9, 1.08, mid); col = mix(col, c1 * vec3(.80, .77, .73) * (.8 + .35 * fine), tread * .55 * (1. - leaves)); bump.xy *= 1. + tread * .5;
        float cut = (1. - inner) * smoothstep(.0, .4, d) * smoothstep(3.2, 1.2, d); if (cut > 0.) { float seam = soft4(vec2(vAt.x * .35 + vAt.z * .2, vAt.y * 7. + fine)).y; col = mix(col, vec3(.21, .145, .092) * mix(.55, 1.25, seam), cut * .8); }
        stony = 0.; if (vKind.x + vKind.y > .01) { 
          vec3 way = normalize(vNormal * mat3(viewMatrix)); float sandy = smoothstep(.25, .6, vKind.x + rag * .3); if (sandy > .01) { vec3 c, n; lay(sandC, sandN, p * .8, dx * .8, dy * .8, pick, c, n); col = mix(col, c * mix(.86, 1.12, mid), sandy); bump = mix(bump, n * vec3(.7, .7, 1.), sandy); }
          stony = smoothstep(.3, .6, vKind.y) * smoothstep(.94, .72, way.y); if (stony > .01) { vec3 c; rocky(vAt / 4.2, way, c, face); float tilt = vAt.y + vAt.x * .045 + vAt.z * .03 + (big - .5) * 2., bed = soft4(vec2(tilt * .95, 3.)).x * .6 + soft4(vec2(tilt * 2.7, 9.)).y * .4, dark = smoothstep(.60, .72, bed + (s2.x - .5) * .35), run = soft4(vec2((vAt.x + vAt.z) * .55, vAt.y * .05)).z, damp = vAt.x < 0. ? smoothstep(13., 3., abs(vAt.x + 399.) + run * 5.) : 0.; c *= mix(vec3(1.25, 1.02, .74), vec3(1.32, 1.24, 1.05), smoothstep(.3, .55, bed)); c = mix(c, c * vec3(.62, .58, .56), dark); c *= mix(.80, 1.08, smoothstep(.2, .6, run * .6 + s1.y * .4)); if (vAt.x < 0.) { c = mix(c * vec3(.62, .66, .62), c * vec3(.26, .29, .27), damp); c = mix(c, vec3(.034, .054, .015) * (.4 + 1.3 * fine), smoothstep(.62, .92, face.y * .9 + s2.z * .5 + (fine - .5) * .5 + damp * .04) * .8); } col = mix(col, c * mix(.75, 1.12, mid), stony); bump = mix(bump, vec3(0., 0., 1.), stony); } }
        wet = (1. - stony * .8) * max(smoothstep(1.9, .15, d + rag * 1.6), smoothstep(.45, .85, vCover.z + rag * .6) * .92) * (1. - leaves * .6) * mix(.62, 1., inner); 
          film = 0.; float froth = 0.; if (vKind.z < -.01) { // the beach: weed and shells left at the tide line, wet sand, and a sheet of water that runs up and drains back
            float up = d, lobes = (s1.y - .5) * 2.4 + (mid - .5) * 1.1, p = fract(time / ${BEAT} + s1.z * .5), front = .3 + 3. * smoothstep(0., .32, p) * smoothstep(1., .30, p) + lobes * .8; col = mix(col, vec3(.075, .058, .032) * (.6 + fine), smoothstep(.55, .75, fine * .6 + s4.y * .5) * smoothstep(.55, .1, abs(up - 5.2 - lobes)) * .85);
            wet = max(wet, smoothstep(4.2, 2.9, up - lobes * .5) * .74); film = smoothstep(front, front - .25, up); froth = smoothstep(.30, .02, abs(up - front + .12)) * smoothstep(.30, .55, fine + (s4.x - .5) * .6) * smoothstep(1.02, .7, p); wet = mix(wet, .97, film); }
          float pool = smoothstep(.80, .95, wet + (fine - .5) * .12) * step(.0, d);
        col *= mix(1., .40, wet); bump.xy *= mix(1., .55, wet) * mix(1., .12, pool); if (d < 0.) col = mix(col, vec3(.09, .078, .045), smoothstep(0., -5., d) * (1. - smoothstep(0., .4, vKind.z))); col = mix(col, vec3(.035, .11, .13), smoothstep(.0, .8, 1. - exp(-vKind.z * .32)));
        col = mix(col, vec3(.62, .64, .62), froth); diffuseColor.rgb = col;`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = max(max(stony * .9, .95 * smoothstep(0., 1.5, vKind.z)), mix(mix(.97, .42, wet), .09, smoothstep(.80, .95, wet + (soft4(vAt.xz * 1.3).x - .5) * .12)));')
        .replace('#include <lights_fragment_begin>', fainter('.95 * smoothstep(.6, 3.5, vKind.z)'))
        .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(bump.x, 0., -bump.y, 0.)).xyz * 1.15); if (stony > .01) normal = normalize(mix(normal, (viewMatrix * vec4(face, 0.)).xyz, stony));');
  }; return m;
}
/** The river: its own depth colour near the edges and in the middle, ripples running downstream, and a mirror picture of the trees and sky. */
export class River {
  readonly mesh = new THREE.Group(); private mirror = new THREE.WebGLRenderTarget(960, 600, { type: THREE.HalfFloatType, samples: 2 }); private cam = new THREE.PerspectiveCamera(); private to = { value: new THREE.Matrix4() }; readonly time = clock; private plane = new THREE.Plane(); /** 0 by day, 1 by moonlight. */ readonly night = { value: 0 };
  constructor(pic: (name: string, colour?: boolean) => THREE.Texture, sky: Sky) {
    const ripple = pic('ripple-normal', false); ripple.wrapS = ripple.wrapT = THREE.RepeatWrapping; const m = new THREE.MeshStandardMaterial({ roughness: 0.13, transparent: true, envMapIntensity: 0 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { cloud: { value: cloud }, ripple: { value: ripple }, mirror: { value: this.mirror.texture }, toMirror: this.to, time: this.time, deep: sky.water, brine: sky.brine, shine: sky.shine, night: this.night });
      s.vertexShader = `attribute vec2 shore, flow; attribute float salt; varying float vSalt; varying vec2 vShore, vFlow; varying vec3 vAt; varying vec4 vMirror; uniform mat4 toMirror;\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvShore = shore; vFlow = flow; vSalt = salt; vAt = position; vMirror = toMirror * vec4(position, 1.);');
      s.fragmentShader = `varying vec2 vShore, vFlow; varying float vSalt; varying vec3 vAt; varying vec4 vMirror; uniform sampler2D ripple, mirror; uniform float time, shine, night; uniform vec3 deep, brine; vec3 wave; float foam;${NOISE}\n${s.fragmentShader}`
        .replace('#include <map_fragment>', `
          float deepness = max(0., -vShore.x) * mix(.34, .1, vShore.y); vec2 along = normalize(vFlow), a = vec2(dot(vAt.xz, along), dot(vAt.xz, vec2(-along.y, along.x)));
          float speed = .22 * smoothstep(0., 4., -vShore.x) + .03, calm = mix(.25, 1., soft4(vAt.xz * .06 + vec2(time * .02, 0.)).x) * smoothstep(-.2, 2.5, -vShore.x);
          // two copies half a beat apart, faded in and out, so the pattern can run with the bends without tearing
          float t1 = fract(time * .12), t2 = fract(time * .12 + .5), w = abs(t1 * 2. - 1.); vec2 back = along * speed * 8.3; vec3 r1 = texture2D(ripple, (vAt.xz - back * t1) / 4.3).xyz, r2 = texture2D(ripple, (vAt.xz - back * t2) / 4.3 + .37).xyz, r3 = texture2D(ripple, (vAt.zx + time * .11) / 1.7).xyz;
          vec2 rip = (mix(r1, r2, w).xy * 2. - 1.) * .75 + (r3.xy * 2. - 1.) * .4; wave = normalize(vec3(rip.x * .085 * calm, 1., -rip.y * .085 * calm));
          diffuseColor = vec4(deep * mix(1.5, .75, smoothstep(.1, 1.2, deepness)), smoothstep(0., .42, deepness) * .93); diffuseColor = mix(diffuseColor, vec4(brine, smoothstep(0., 1.6, deepness) * .5), vSalt);
          foam = 0.; if (vAt.x < -350.) { float r = length((vAt.xz - vec2(${FALL.x.toFixed(1)}, ${(FALL.z+ 2.2).toFixed(1)}) ) * vec2(.8, 1.)), churn = soft4(vAt.xz * 2.3 - along * time * 1.1).x * .6 + soft4(vAt.xz * 5.7 + time * vec2(.9, -.7)).y * .4; foam = smoothstep(.0, .35, churn - .30 - r * .062 + .28 * smoothstep(4.5, 1.5, r)); }
          if (vSalt > .01) {
            float off = -vShore.x, far = length(cameraPosition - vAt); vec2 q = vAt.xz; vec4 slow = soft4(q * .045 + time * .008); diffuseColor.rgb = mix(diffuseColor.rgb, brine * mix(vec3(2.1, 1.9, 1.35), vec3(.9), smoothstep(3., 55., off)), vSalt);
            // swell: three long waves coming in, flattened far off where they would only flicker
            vec2 k1 = vec2(-.10, .33), k2 = vec2(.22, .50), k3 = vec2(-.62, .95); float swell = vSalt * smoothstep(2., 16., off) * mix(.25, 1., smoothstep(320., 50., far)); vec2 tilt = k1 * cos(dot(q, k1) - time * .95 + slow.x * 7.) * .30 + k2 * cos(dot(q, k2) - time * 1.25 + slow.y * 6.) * .15 + k3 * cos(dot(q, k3) - time * 1.7 + slow.z * 6.) * .07; wave = normalize(wave + vec3(tilt.x, 0., tilt.y) * swell);
            // breakers: lines of foam that move in and leave torn lace behind them
            float ph = off / 9. + time / ${BEAT} + (slow.x - .5) * 1.6, line = floor(ph), f = fract(ph), some = textureLod(cloud, vec2(dot(q, vec2(.05, .014)) + line * 7.3, line * 3.1) / 64., 0.).y; /* no smoothing: it would see the jump from one line to the next and draw a dotted edge */ vec4 n1 = soft4(q * 1.5 + slow.xy * 3.), n2 = soft4(q * 4.1 - time * .15); float torn = n1.x * .55 + n2.y * .45, lace = smoothstep(.80, .97, 1. - abs(n1.y * .6 + n2.x * .4 - .5) * 2.) , near = smoothstep(27., 12., off) * smoothstep(-.6, .8, off), strong = smoothstep(.34, .58, some + smoothstep(14., 3., off) * .12);
            diffuseColor.rgb *= 1. - .35 * smoothstep(.80, .99, f) * near * strong; foam = max(foam, vSalt * near * strong * max(smoothstep(.0, .015, f) * smoothstep(.17, .03, f + (torn - .5) * .16) * smoothstep(.18, .40, torn + .10), lace * smoothstep(.85, .08, f) * .7));
            foam = max(foam, vSalt * smoothstep(3.2, .2, off) * lace * .75); foam *= mix(1., smoothstep(.1, .9, off), vSalt); }`)
        .replace('#include <lights_fragment_begin>', fainter('.85 * vSalt'))
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(wave, 0.)).xyz);')
        .replace('#include <opaque_fragment>', `
          vec3 eye = normalize(cameraPosition - vAt); float look = max(dot(eye, wave), 0.), fres = .02 + .98 * pow(1. - look, 5.); vec2 at = vMirror.xy / vMirror.w + wave.xz * mix(vec2(.45, .9), vec2(.12, .22), vSalt); float soft = mix(.006, .016, vSalt);
          vec3 seen = texture2D(mirror, at).rgb * .55 + (texture2D(mirror, at + vec2(0., soft)).rgb + texture2D(mirror, at - vec2(0., soft)).rgb) * .225; float k = clamp(fres * 1.5 + .10, 0., .96); k = mix(k, min(k * .8, .58), vSalt); /* open water is never still enough to be a full mirror */
          outgoingLight = totalDiffuse * (1. - k) + seen * k + reflectedLight.directSpecular * shine; diffuseColor.a = max(diffuseColor.a, k * smoothstep(0., .12, deepness)); outgoingLight = mix(outgoingLight, totalDiffuse / max(diffuseColor.rgb, vec3(.004)) * .55, foam); diffuseColor.a = max(diffuseColor.a, foam); outgoingLight += vec3(.02, .30, .46) * foam * foam * vSalt * night * .8; /* at night, tiny living things light up where the water breaks */
          #include <opaque_fragment>`);
    };
    for (const g of water()) { const b = new THREE.Mesh(g, m); b.receiveShadow = true; this.mesh.add(b); }
  }
  /** Is any water in the picture? */
  seen(view: THREE.Frustum) { return this.mesh.children.some((b) => view.intersectsBox((b as THREE.Mesh).geometry.boundingBox!)); }
  /** Take the mirror picture: the scene from below the water, cut off at its surface. */
  reflect(renderer: THREE.WebGLRenderer, scene: THREE.Scene, eye: THREE.PerspectiveCamera, only: (mirror: boolean) => void) {
    const c = this.cam, dir = eye.getWorldDirection(new THREE.Vector3()), at = eye.position; c.projectionMatrix.copy(eye.projectionMatrix); c.position.set(at.x, 2 * WATER - at.y, at.z); c.lookAt(at.x + dir.x, 2 * WATER - at.y - dir.y, at.z + dir.z); c.updateMatrixWorld();
    this.to.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const p = this.plane.setComponents(0, 1, 0, -WATER + 0.02).applyMatrix4(c.matrixWorldInverse), clip = new THREE.Vector4(p.normal.x, p.normal.y, p.normal.z, p.constant), e = c.projectionMatrix.elements, q = new THREE.Vector4((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); clip.multiplyScalar(2 / clip.dot(q)); e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    const auto = renderer.shadowMap.autoUpdate; this.mesh.visible = false; only(true); renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(this.mirror); renderer.clear(); renderer.render(scene, c); renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate = auto; this.mesh.visible = true; only(false);
  }
}

/** Soft dark patches where feet and bellies are near the ground. Real shade there comes from everything around, which one sun's shadow can't show. */
export class Contact {
  readonly mesh: THREE.InstancedMesh; private n = 0; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private tip = new THREE.Quaternion(); private up = new THREE.Vector3(0, 1, 0);
  constructor(max: number) {
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: false }); this.mesh = new THREE.InstancedMesh(g, mat, max); this.mesh.frustumCulled = false; this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    mat.onBeforeCompile = (s) => { s.vertexShader = `varying vec2 vP; varying float vK;\n${s.vertexShader}`.replace('#include <color_vertex>', 'vP = position.xz * 2.; vK = instanceColor.r;'); s.fragmentShader = `varying vec2 vP; varying float vK;\n${s.fragmentShader}`.replace('#include <color_fragment>', 'float r = min(1., length(vP)); diffuseColor = vec4(0., 0., 0., vK * pow(1. - r * r, 2.));'); };
  }
  start() { this.n = 0; }
  put(x: number, z: number, turn: number, long: number, wide: number, dark: number, lie?: { y: number; q: [number, number, number, number] }) { this.q.setFromAxisAngle(this.up, turn); if (lie) this.q.multiply(this.tip.fromArray(lie.q)); this.mesh.setMatrixAt(this.n, this.m.compose(new THREE.Vector3(x, 0.012 + (lie?.y ?? 0), z), this.q, new THREE.Vector3(long, 1, wide))); this.mesh.instanceColor!.setX(this.n++, dark); }
  done() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true; }
}
