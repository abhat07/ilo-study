// The ground and water meshes, built from the numbers in layout.ts.
import * as THREE from 'three';
import { landNumbers, type Land } from './layout';
import { FALL, MOUTH_AT, random, WATER } from './world';
import { ROCK } from './stones';
import { BRINE, seaLight } from './brine';
import { smooth } from './motion';
import type { Sky } from './sky';

const attr = (g: THREE.BufferGeometry, name: string, a: Float32Array, size: number) => g.setAttribute(name, new THREE.BufferAttribute(a, size));
const bound = (g: THREE.BufferGeometry, box: number[]) => { const a = new THREE.Vector3(box[0], box[1], box[2]), b = new THREE.Vector3(box[3], box[4], box[5]); g.boundingBox = new THREE.Box3(a, b); g.boundingSphere = new THREE.Sphere(a.clone().add(b).multiplyScalar(0.5), a.distanceTo(b) / 2); };
/** The ground in blocks that share their points, so there are no seams. */
export function ground(l: Land = landNumbers()) {
  const at = { position: new THREE.BufferAttribute(l.pos, 3), normal: new THREE.BufferAttribute(l.nor, 3), shore: new THREE.BufferAttribute(l.edge, 2), cover: new THREE.BufferAttribute(l.cover, 4), kind: new THREE.BufferAttribute(l.kind, 4) };
  return l.ground.map(({ index, box }) => { const g = new THREE.BufferGeometry(); for (const [name, b] of Object.entries(at)) g.setAttribute(name, b); g.setIndex(new THREE.BufferAttribute(index, 1)); bound(g, box); return g; });
}
/** The water's surface, only where there is some: river, marsh, lagoon and sea, all at one height so that one mirror serves them. */
export function water(l: Land = landNumbers()) {
  return l.water.map((w) => { const g = new THREE.BufferGeometry(); attr(g, 'position', w.pos, 3); attr(g, 'shore', w.edge, 2); attr(g, 'flow', w.flow, 2); attr(g, 'salt', w.salt, 3); attr(g, 'normal', w.nor, 3); g.setIndex(new THREE.BufferAttribute(w.index, 1)); bound(g, w.box); return g; });
}

/** Four layers of smooth repeating noise in one small picture: far cheaper for the graphics chip than working noise out at every pixel. */
const cloud = (() => { const n = 256, d = new Uint8Array(n * n * 4), r = random(9), grid = Array.from({ length: 4 }, () => Float32Array.from({ length: 64 * 64 }, r)); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 4; c++) { const fx = x / 4, fy = y / 4, i = Math.floor(fx), j = Math.floor(fy), u = smooth(0, 1, fx - i), v = smooth(0, 1, fy - j), g = (a: number, b: number) => grid[c][(b & 63) * 64 + (a & 63)]; d[(y * n + x) * 4 + c] = 255 * ((g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v); } const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; })();
const NOISE = `const vec2 MOUTH = vec2(${MOUTH_AT.map((v) => v.toFixed(1)).join()}); /* the sand fan off the river mouth */ float fanAt(vec2 q){ return smoothstep(64., 52., length(q - MOUTH)) * smoothstep(550., 566., q.x); }
  uniform sampler2D cloud; vec4 soft4(vec2 p){ return texture2D(cloud, p / 64.); }
  /* the river's share of the water, torn into drifting wisps where the two meet. The surface and the bed under it tear alike */
  float torn(float share, vec2 q, float time){ if (share < .002 || share > .998) return share; vec4 a = soft4(q * .10 + vec2(-time * .020, time * .012)), b = soft4(q * vec2(.30, .42) + a.xy * 3.4 - time * .02); return smoothstep(.2, .8, share + (a.z * .55 + b.y * .3 + b.x * .15 - .5) * 2.6 * min(.5, 2.5 * share * (1. - share))); }`;
/** Three.js's lighting with fainter shadows where `much` (0 to 1) says so: open water and the deep sea bed don't show the sharp edge of a cliff's shadow. */
const fainter = (much: string) => { const c = THREE.ShaderChunk.lights_fragment_begin, r = c.replace(/(receiveShadow \) \? )(getShadow\( directionalShadowMap[^;]*?)( : 1\.0;)/, `$1 mix( 1., $2, 1. - ${much} )$3`); if (r === c) throw new Error('three.js changed its lighting code: shadows on the sea need a new way'); return r; };
/** Seconds, for everything that moves with the water: ripples, breakers, and the thin sheet that runs up the beach after each one. */
const clock = { value: 0 }, BEAT = '6.5';
/** Mud, forest litter and gravel, laid by where a point is. Wet ground is only darker and shinier, never lower: the animals need it flat. */
export function groundMaterial(pic: (name: string, colour?: boolean) => THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1 }), tile = (n: string, c: boolean) => { const t = pic(n, c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return { value: t }; };
  const tiles: Record<string, THREE.IUniform> = {}; for (const k of ['mud', 'litter', 'gravel', 'sand', 'rock']) { tiles[`${k}C`] = tile(`${k}-colour`, true); tiles[`${k}N`] = tile(`${k}-normal`, false); }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, tiles, { cloud: { value: cloud }, time: clock, seaLight });
    s.vertexShader = `attribute vec2 shore; attribute vec4 cover, kind; varying vec2 vShore; varying vec4 vCover, vKind; varying vec3 vAt;\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvShore = shore; vCover = cover; vAt = position; vKind = kind;');
    s.fragmentShader = `varying vec2 vShore; varying vec4 vCover, vKind; varying vec3 vAt; uniform sampler2D mudC, mudN, litterC, litterN, gravelC, gravelN, sandC, sandN; uniform float time; float wet, stony, film, dp, river, uneven; vec3 bump, face;${NOISE}${ROCK}${BRINE}
      // each tile is used twice, turned and at another size, and noise picks which shows, to hide the repeat. Only what shows is read.
      void lay(sampler2D c, sampler2D b, vec2 p, vec2 dx, vec2 dy, float pick, out vec3 col, out vec3 nor){
        col = vec3(0.); nor = vec3(0.); mat2 r = mat2(.8, .6, -.6, .8);
        if (pick < .99) { col += textureGrad(c, p, dx, dy).rgb * (1. - pick); nor += (textureGrad(b, p, dx, dy).xyz * 2. - 1.) * (1. - pick); }
        if (pick > .01) { vec2 q = r * p * .81 + 3.7; dx = r * dx * .81; dy = r * dy * .81; col += textureGrad(c, q, dx, dy).rgb * pick; vec3 n = textureGrad(b, q, dx, dy).xyz * 2. - 1.; n.xy = mat2(.8, -.6, .6, .8) * n.xy; nor += n * pick; } }
      ${s.fragmentShader}`.replace('#include <map_fragment>', `
        vec2 p = vec2(vAt.x, -vAt.z) / 2.6, dx = dFdx(p), dy = dFdy(p); vec4 s1 = soft4(vAt.xz * .05), s2 = soft4(vAt.xz * .16 + 11.), s3 = soft4(vAt.xz * 1.3), s4 = soft4(vAt.xz * 6.1 + 5.);
        float big = s1.x, mid = mix(s2.x, s3.z, .3), fine = mix(s3.x, s4.x, .35), rag = (mid - .5) * .5 + (fine - .5) * .55, pick = smoothstep(.42, .58, s2.y + (fine - .5) * .25), d = vShore.x, inner = vShore.y, tread = vCover.y;
        float stones = inner * smoothstep(.47, .64, s2.z + rag * .5 - max(0., d - 3.) * .055) + (1. - inner) * smoothstep(1.4, .2, d + rag) * .7, leaves = smoothstep(.12, .70, vCover.x + rag * 1.3);
        vec3 c1, c2 = vec3(0.), c3 = vec3(0.), n1, n2 = vec3(0., 0., 1.), n3 = n2; dp = mix(vKind.z, max(0., -.28 - vAt.y) * step(d, 0.), vKind.w); river = torn(vKind.w, vAt.xz, time); float bed = smoothstep(.2, mix(.9, .5, river), dp); /* the bed under water is drawn below. dp: metres deep */
        // the mountains (range in world.ts): bare rock where it is steep, and elsewhere dark forest seen from afar, or close to the ground under the trees
        float hill = smoothstep(0., 16., max(max(-566. - vAt.x, vAt.z - 232.), -626. - vAt.z) - 24. * s1.y + 10. * (fine - .5)), off = hill * smoothstep(35., 130., distance(cameraPosition, vAt)); if (max(bed, off) < 1.) lay(mudC, mudN, p, dx, dy, pick, c1, n1); else { c1 = vec3(.2); n1 = vec3(0., 0., 1.); leaves = stones = 0.; } if (leaves > .01) lay(litterC, litterN, p, dx, dy, pick, c2, n2); if (stones > .01) lay(gravelC, gravelN, p, dx, dy, pick, c3, n3);
        c1 = mix(c1, vec3(.222, .166, .108) * (.8 + .4 * s4.y), smoothstep(.40, .62, s2.w + rag * .4) * .8) * vec3(1.24, 1.16, 1.04); // smooth mud between the cracked patches
        vec3 col = mix(c1, c3, stones); bump = mix(n1, n3, stones); col = mix(col, c2 * 1.25, leaves); bump = mix(bump, n2, leaves);
        float moss = smoothstep(.30, .80, vCover.w * .75 + rag * 1.2 + (s4.z - .5) * .5) * (1. - stones) * smoothstep(3., 7., d); col = mix(col, vec3(.070, .100, .026) * (.55 + 1.1 * fine) * (.7 + 3. * dot(col, vec3(.33))), moss * .72);
        col *= mix(.80, 1.16, big) * mix(.9, 1.08, mid); col = mix(col, c1 * vec3(.80, .77, .73) * (.8 + .35 * fine), tread * .55 * (1. - leaves)); bump.xy *= 1. + tread * .5;
        float cut = (1. - inner) * smoothstep(.0, .4, d) * smoothstep(3.2, 1.2, d); if (cut > 0.) { float seam = soft4(vec2(vAt.x * .35 + vAt.z * .2, vAt.y * 7. + fine)).y; col = mix(col, vec3(.21, .145, .092) * mix(.55, 1.25, seam), cut * .8); }
        stony = 0.; if (vKind.x + vKind.y > .01) { 
          vec4 h1 = vec4(.5), h2; if (hill > 0.) { vec2 q = vAt.xz + vAt.y * vec2(-.8, 1.); /* height counts too, or the pattern would run in stripes down a steep face */ h1 = soft4(q * .035); h2 = soft4(q * .21 + 11.); vec4 h3 = soft4(q * .9); float crowns = h2.y * .5 + h3.x * .5;
            col = mix(col, mix(vec3(.010, .022, .008), vec3(.066, .092, .028), smoothstep(.25, .75, crowns)) * mix(.7, 1.35, h1.z), off); bump = mix(bump, vec3((h2.zw - .5) * 1.4 + (h3.zw - .5) * 1.4, 1.), off); }
          vec3 way = normalize(vNormal * mat3(viewMatrix)); float sandy = smoothstep(.25, .6, vKind.x + rag * .3); if (sandy > .01 && bed < 1.) { vec3 c, n; lay(sandC, sandN, p * .8, dx * .8, dy * .8, pick, c, n); col = mix(col, c * mix(.86, 1.12, mid), sandy); bump = mix(bump, n * vec3(.7, .7, 1.), sandy); }
          stony = smoothstep(.3, .6, vKind.y) * smoothstep(mix(.94, .77, hill), mix(.72, .64, hill), way.y + hill * ((h1.x - .5) * .35 + (h1.y - .5) * .12)); if (stony > .01) { vec3 c; mat3 dip = hill > 0. ? mat3(.88, .42, .22, -.46, .86, .22, -.10, -.29, .95) : mat3(1.); /* the mountains' beds lie at a slant */ rocky(dip * vAt / (hill > 0. ? 17. : 4.2), dip * way, c, face); face = face * dip; vec3 grey = c * vec3(.92, .88, .80); float tilt = vAt.y + vAt.x * .045 + vAt.z * .03 + (big - .5) * 2., bed = soft4(vec2(tilt * .95, 3.)).x * .6 + soft4(vec2(tilt * 2.7, 9.)).y * .4, dark = smoothstep(.60, .72, bed + (s2.x - .5) * .35), run = soft4(vec2((vAt.x + vAt.z) * .55, vAt.y * .05)).z, damp = vAt.x < 0. ? smoothstep(13., 3., abs(vAt.x + 399.) + run * 5.) : 0.; c *= mix(vec3(1.25, 1.02, .74), vec3(1.32, 1.24, 1.05), smoothstep(.3, .55, bed)); c = mix(c, c * vec3(.62, .58, .56), dark); c *= mix(.80, 1.08, smoothstep(.2, .6, run * .6 + s1.y * .4)); if (vAt.x < 0.) { c = mix(c * vec3(.62, .66, .62), c * vec3(.26, .29, .27), damp); c = mix(c, vec3(.034, .054, .015) * (.4 + 1.3 * fine), smoothstep(.62, .92, face.y * .9 + s2.z * .5 + (fine - .5) * .5 + damp * .04) * .8); } if (hill > 0.) c = mix(c, mix(grey * mix(.6, 1.15, smoothstep(.25, .75, h1.w)), vec3(.030, .046, .016), smoothstep(.55, .75, h2.y * .5 + h1.y * .5) * .7), hill); col = mix(col, c * mix(.75, 1.12, mid), stony); bump = mix(bump, vec3(0., 0., 1.), stony); } }
        wet = (1. - stony * .8) * (1. - hill) * max(smoothstep(1.9, .15, d + rag * 1.6), smoothstep(.45, .85, vCover.z + rag * .6) * .92) * (1. - leaves * .6) * mix(.62, 1., inner); 
          film = 0.; float froth = 0.; if (vKind.z < -.01) { // the beach: weed and shells left at the tide line, wet sand, and a sheet of water that runs up and drains back
            float up = d, lobes = (s1.y - .5) * 2.4 + (mid - .5) * 1.1, p = fract(time / ${BEAT} + s1.z * .5), front = .3 + 3. * smoothstep(0., .32, p) * smoothstep(1., .30, p) + lobes * .8; col = mix(col, vec3(.075, .058, .032) * (.6 + fine), smoothstep(.55, .75, fine * .6 + s4.y * .5) * smoothstep(.55, .1, abs(up - 5.2 - lobes)) * .85);
            wet = max(wet, smoothstep(4.2, 2.9, up - lobes * .5) * .74); film = smoothstep(front, front - .25, up); froth = smoothstep(.30, .02, abs(up - front + .12)) * smoothstep(.30, .55, fine + (s4.x - .5) * .6) * smoothstep(1.02, .7, p); wet = mix(wet, .97, film); }
          float pool = smoothstep(.80, .95, wet + (fine - .5) * .12) * step(.0, d);
        col *= mix(1., .40, wet); bump.xy *= mix(1., .55, wet) * mix(1., .12, pool); if (d < 0.) col = mix(col, vec3(.09, .078, .045), smoothstep(0., -5., d) * (1. - smoothstep(0., .4, dp))); if (dp > .02 && !(vKind.w < .002 && d < -45. && distance(cameraPosition, vAt) > 345.)) { /* the water shuts out the bed that far off */ // pale sand in ripples, weed and reef in ragged patches, thickest towards the drop-off, and nets of light where it is shallow
          vec2 q = vAt.xz; vec4 a1 = soft4(q * .030 + 2.), a2 = river < .998 ? soft4(q * .11 + 7.) : vec4(.5), a3 = soft4(q * .42), a4 = soft4(q * 1.7), a5 = soft4(q * 5.3); vec3 floorC = vec3(0.); float reef = 0.; if (river < .998) {
          float rippled = sin(dot(q, vec2(.35, 1.)) * 2.6 + a2.x * 9. + a3.y * 2.5), sandy = .86 + .10 * rippled * smoothstep(5., 1., dp) + (a3.z - .5) * .22 + (a4.x - .5) * .14; vec3 sand = vec3(.74, .65, .47) * sandy;
          float where = a1.x * .50 + a2.y * .30 + a3.x * .20 + (a4.y - .5) * .13 + (a5.x - .5) * .07 + .10 * smoothstep(3., 7., dp) - .16 * smoothstep(1.4, .5, dp) - .07 * smoothstep(10., 16., dp); reef = smoothstep(.545, .585, where); float thin = smoothstep(.49, .56, where) * .35;
          vec3 weed = mix(vec3(.050, .058, .026), vec3(.150, .105, .050), smoothstep(.35, .7, a4.z)) * (.45 + 1.3 * a5.y * a4.w * 2.); weed = mix(weed, vec3(.34, .27, .17), smoothstep(.66, .8, a5.z * .6 + a4.x * .4) * .7);
          float rim = smoothstep(.50, .545, where) * (1. - reef); sand *= 1. - .38 * rim; /* the shade at the foot of a reef */
          floorC = mix(sand, weed, max(reef, thin)); } vec3 rough = vec3((a5.xy - .5) * 1.6 * reef, 1.);
          if (river > .002) { // the river's: pale sand in ripples, beds of gravel and cobbles, sunken leaves. The forest's water lies on dark silt
            vec4 bent = soft4(mat2(.8, .6, -.6, .8) * q * .13 + (a3.xz - .5) * .8 + (a4.xz - .5) * .3); /* turned and bent, or the beds would have straight sides */ float dark = smoothstep(-150., -230., vAt.x), close = smoothstep(70., 15., distance(cameraPosition, vAt)), beds = a1.z * .30 + bent.w * .50 + a3.y * .2 + (a4.x - .5) * .16 - .10 * smoothstep(470., 520., vAt.x) - .05 * dark; uneven = (bent.x - .5) * .7 + (a3.w - .5) * .25;
            float broad = sin(dot(q, vec2(1., .3)) * 3.4 + bent.z * 8. + a3.x * 3.), small = sin(dot(q, vec2(.9, .45)) * 13. + a3.z * 9. + a4.x * 3.) * close;
            vec3 c = mix(vec3(.60, .52, .38), vec3(.13, .105, .070), dark) * (.86 + .08 * broad + .07 * small + (a4.y - .5) * .24 + (a5.x - .5) * .26 + (a3.z - .5) * .22), n = vec3(small * .16 + (a5.zw - .5) * .5, 1.);
            if (beds > .33) { vec3 gc = textureGrad(gravelC, p * .55, dx * .55, dy * .55).rgb; /* once, with no relief, is enough: patches and ripples hide the difference */ float stony = smoothstep(-.05, .05, beds - .47 + (dot(gc, vec3(.33)) - .22) * .55); /* the tops of the stones show first through the sand */
              gc *= mix(vec3(1.1, .95, .8), vec3(1.7, 1.45, 1.12), smoothstep(.35, .65, a4.w)) * mix(1., .55, dark); c = mix(c, gc, stony); }
            floorC = mix(floorC, c, river); rough = mix(rough, n, river); }
          float net = 0., deepest = mix(99., 1.7, river); if (dp < deepest) { vec4 l1 = soft4(q * 1.25 + vec2(time * .35, a3.x * 1.5)), l2 = soft4(q.yx * 1.4 + vec2(9. - time * .3, a3.y * 1.5)); net = (.75 * pow(1. - smoothstep(0., .30, abs(l1.x - l2.y)), 2.) + .6 * pow(1. - smoothstep(0., .26, abs(l1.z - l2.w)), 2.)) * smoothstep(deepest, deepest - .7, dp); }
          floorC *= .92 + mix(1.05, .6, river) * net * exp(-dp * .42) * smoothstep(.15, .7, dp); float show = mix(smoothstep(.05, .5, dp), smoothstep(.0, .16, dp), max(river, fanAt(q) * smoothstep(-1., -6., d))); /* bars are pale to the top */ col = mix(col, floorC, show); bump = mix(bump, rough, show); }
        col = mix(col, vec3(.62, .64, .62), froth); diffuseColor.rgb = col;`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = max(max(stony * .9, .95 * smoothstep(0., mix(1.5, .2, river), dp)), mix(mix(.97, .42, wet), .09, smoothstep(.80, .95, wet + (soft4(vAt.xz * 1.3).x - .5) * .12)));')
        .replace('#include <lights_fragment_begin>', fainter('mix(0., .8, smoothstep(1., 11., vKind.z))')).replace('#include <opaque_fragment>', 'if (dp > 0.) { vec3 lit = outgoingLight; if (river < .998) outgoingLight = mix(lit, brined(lit, vAt, 1.), smoothstep(0., .3, dp)); if (river > .002) outgoingLight = mix(outgoingLight, stained(lit, vAt - vec3(0., uneven * smoothstep(.1, 1.2, dp), 0.), 1.), river); }\n#include <opaque_fragment>')
        .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(bump.x, 0., -bump.y, 0.)).xyz * 1.15); if (stony > .01) normal = normalize(mix(normal, (viewMatrix * vec4(face, 0.)).xyz, stony));');
  }; return m;
}
/** The river: its own depth colour near the edges and in the middle, ripples running downstream, and a mirror picture of the trees and sky. */
export class River {
  readonly mesh = new THREE.Group(); readonly mirror = new THREE.WebGLRenderTarget(960, 600, { type: THREE.HalfFloatType, samples: 2 }); private cam = new THREE.PerspectiveCamera(); private to = { value: new THREE.Matrix4() }; readonly time = clock; private plane = new THREE.Plane(); /** 0 by day, 1 by moonlight. */ readonly night = { value: 0 };
  constructor(pic: (name: string, colour?: boolean) => THREE.Texture, sky: Sky, numbers?: Land) {
    const ripple = pic('ripple-normal', false); ripple.wrapS = ripple.wrapT = THREE.RepeatWrapping; const m = new THREE.MeshStandardMaterial({ roughness: 0.13, transparent: true, envMapIntensity: 0 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { cloud: { value: cloud }, ripple: { value: ripple }, mirror: { value: this.mirror.texture }, toMirror: this.to, time: this.time, seaLight, deep: sky.water, brine: sky.brine, shine: sky.shine, night: this.night });
      s.vertexShader = `attribute vec2 shore, flow; attribute vec3 salt; varying float vSalt, vRiver, vDeep; varying vec2 vShore, vFlow; varying vec3 vAt; varying vec4 vMirror; uniform mat4 toMirror;\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvShore = shore; vFlow = flow; vSalt = salt.x; vRiver = salt.y; vDeep = salt.z; vAt = position; vMirror = toMirror * vec4(position, 1.);');
      s.fragmentShader = `varying vec2 vShore, vFlow; varying float vSalt, vRiver, vDeep; varying vec3 vAt; varying vec4 vMirror; uniform sampler2D ripple, mirror; uniform float time, shine, night; uniform vec3 deep, brine, seaLight; vec3 wave; float foam, river, crest = 0.;${NOISE}\n${s.fragmentShader}`
        .replace('#include <map_fragment>', `
          float deepness = max(0., -vShore.x) * mix(.34, .1, vShore.y); vec2 along = normalize(vFlow), a = vec2(dot(vAt.xz, along), dot(vAt.xz, vec2(-along.y, along.x)));
          river = torn(vRiver, vAt.xz, time); wave = vec3(0., 1., 0.); if (vSalt < .01 || (river > 0. && vSalt < .995)) { /* open sea has waves of its own, below */ float speed = .22 * smoothstep(0., 4., -vShore.x) + .03, calm = mix(.25, 1., soft4(vAt.xz * .06 + vec2(time * .02, 0.)).x) * smoothstep(-.2, 2.5, -vShore.x);
          // two copies half a beat apart, faded in and out, so the pattern can run with the bends without tearing
          float t1 = fract(time * .12), t2 = fract(time * .12 + .5), w = abs(t1 * 2. - 1.); vec2 back = along * speed * 8.3; vec3 r1 = texture2D(ripple, (vAt.xz - back * t1) / 4.3).xyz, r2 = texture2D(ripple, (vAt.xz - back * t2) / 4.3 + .37).xyz, r3 = texture2D(ripple, (vAt.zx + time * .11) / 1.7).xyz;
          vec2 rip = (mix(r1, r2, w).xy * 2. - 1.) * .75 + (r3.xy * 2. - 1.) * .4; wave = normalize(vec3(rip.x * .085 * calm, 1., -rip.y * .085 * calm)); }
          diffuseColor = vec4(deep * mix(1.5, .75, smoothstep(.1, 1.2, deepness)), smoothstep(0., .42, deepness) * .93); diffuseColor = mix(diffuseColor, vec4(brine, smoothstep(0., 1.6, deepness) * .5), vSalt);
          foam = 0.; if (vAt.x < -350.) { float r = length((vAt.xz - vec2(${FALL.x.toFixed(1)}, ${(FALL.z+ 2.2).toFixed(1)}) ) * vec2(.8, 1.)), churn = soft4(vAt.xz * 2.3 - along * time * 1.1).x * .6 + soft4(vAt.xz * 5.7 + time * vec2(.9, -.7)).y * .4; foam = smoothstep(.0, .35, churn - .30 - r * .062 + .28 * smoothstep(4.5, 1.5, r)); }
          if (vSalt > .01) {
            float off = -vShore.x, far = length(cameraPosition - vAt); vec2 q = vAt.xz; vec4 slow = soft4(q * .045 + time * .008); diffuseColor.rgb = mix(diffuseColor.rgb, brine * mix(vec3(2.1, 1.9, 1.35), vec3(.9), smoothstep(3., 55., off)), vSalt);
            // swell: three long waves coming in, flattened far off where they would only flicker
            vec2 k1 = vec2(-.10, .33), k2 = vec2(.22, .50), k3 = vec2(-.62, .95); float swell = vSalt * smoothstep(2., 16., off) * mix(.25, 1., smoothstep(320., 50., far)); vec2 tilt = k1 * cos(dot(q, k1) - time * .95 + slow.x * 7.) * .30 + k2 * cos(dot(q, k2) - time * 1.25 + slow.y * 6.) * .15 + k3 * cos(dot(q, k3) - time * 1.7 + slow.z * 6.) * .07; wave = normalize(wave + vec3(tilt.x, 0., tilt.y) * swell);
            { // short chop on top of the swell, stronger in the gusts
              vec4 gust = soft4(q * .021 + vec2(time * .02, 0.)); float blow = mix(.55, 1.25, smoothstep(.3, .7, gust.x)) * smoothstep(0., 7., off); vec2 c1 = texture2D(ripple, (mat2(.94, .34, -.34, .94) * q + vec2(0., -time * .8)) / vec2(15., 8.)).xy * 2. - 1., c2 = texture2D(ripple, (mat2(.87, -.5, .5, .87) * q - vec2(time * .5, time * .3)) / vec2(7.4, 4.1)).xy * 2. - 1., c3 = texture2D(ripple, (q.yx + time * .35) / 2.3).xy * 2. - 1.; vec2 chop = (c1 * .34 + c2 * .27 + c3 * .12) * blow; wave = normalize(mix(wave, vec3(tilt.x * swell * .4 + chop.x, 1., tilt.y * swell * .4 + chop.y), mix(1., vSalt, river))); crest = c1.y * .55 + c2.y * .45 + (gust.x - .5) * .5; }
            // breakers: lines of foam that move in and leave torn lace behind them
            if (off < 27. || vRiver > .002) { float fan = fanAt(q) * smoothstep(0., .3, vRiver); /* at the river mouth they break on the outer bar instead */ if (fan > 0.) off = mix(off, length(q - MOUTH) - 38. + (slow.y - .5) * 13. + (soft4(q * .22).x - .5) * 5., fan); float ph = off / 9. + time / ${BEAT} + (slow.x - .5) * 1.6, line = floor(ph), f = fract(ph), some = textureLod(cloud, vec2(dot(q, vec2(.05, .014)) + line * 7.3, line * 3.1) / 64., 0.).y; /* no smoothing: it would see the jump from one line to the next and draw a dotted edge */ vec4 n1 = soft4(q * 1.5 + slow.xy * 3.), n2 = soft4(q * 4.1 - time * .15); float torn = n1.x * .55 + n2.y * .45, lace = smoothstep(.80, .97, 1. - abs(n1.y * .6 + n2.x * .4 - .5) * 2.) , near = smoothstep(27., 12., off) * smoothstep(-.6, .8, off), strong = smoothstep(.34, .58, some + smoothstep(14., 3., off) * .12) * mix(1., smoothstep(1.5, .35, vDeep), fan);
            diffuseColor.rgb *= 1. - .35 * smoothstep(.80, .99, f) * near * strong; foam = max(foam, vSalt * near * strong * max(smoothstep(.0, .015, f) * smoothstep(.17, .03, f + (torn - .5) * .16) * smoothstep(.18, .40, torn + .10), lace * smoothstep(.85, .08, f) * .7));
            foam = max(foam, vSalt * smoothstep(3.2, .2, off) * smoothstep(-4., 0., off) * lace * .75); foam *= mix(1., smoothstep(.1, .9, off), vSalt * (1. - fan)); foam = max(foam, fan * lace * smoothstep(.62, .2, vDeep) * smoothstep(-7., 0., off) * smoothstep(9., 2., off) * .8); /* white water left on the bar */ } }`)
        .replace('#include <lights_fragment_begin>', fainter('.85 * vSalt'))
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(wave, 0.)).xyz);')
        .replace('#include <opaque_fragment>', `
          vec3 eye = normalize(cameraPosition - vAt); float look = max(dot(eye, wave), 0.), fres = .02 + .98 * pow(1. - look, 5.); vec2 at = vMirror.xy / vMirror.w + wave.xz * mix(vec2(.45, .9), vec2(.12, .22), vSalt); float soft = mix(.006, .016, vSalt);
          vec3 seen = texture2D(mirror, at).rgb * .55 + (texture2D(mirror, at + vec2(0., soft)).rgb + texture2D(mirror, at - vec2(0., soft)).rgb) * .225; float k = clamp(fres * 1.5 + .10, 0., .96); k = mix(k, min(fres * 1.15 + .008, .62), vSalt); /* seen from above, open water is mostly window, not mirror */
          outgoingLight = totalDiffuse * (1. - k) + seen * k + reflectedLight.directSpecular * shine; diffuseColor.a = max(diffuseColor.a, k * smoothstep(0., .12, deepness)); outgoingLight = mix(outgoingLight, totalDiffuse / max(diffuseColor.rgb, vec3(.004)) * .55, foam); diffuseColor.a = max(diffuseColor.a, foam);
          if (vSalt > .01 && river < .998) { vec3 glint = reflectedLight.directSpecular * shine; float g = clamp(max(glint.r, max(glint.g, glint.b)), 0., 1.), film = clamp(k + g, 0., 1.), face = smoothstep(.02, .30, dot(wave.xz, normalize(eye.xz))); vec3 top = (seen * k + glint) / max(film, .02); vec3 body = vec3(.006, .100, .120) * seaLight; float b = .26 * face * smoothstep(3., 20., -vShore.x); vec3 both = (top * film + body * b) / (film + b);
            float all = clamp(film + b, 0., 1.) * smoothstep(0., .5, -vShore.x), shut = (1. - all) * smoothstep(110., 330., length(cameraPosition - vAt)) * smoothstep(6., 40., -vShore.x); /* far off the bed can't be made out: or its edge would show through the haze */ both = mix(both, vec3(.004, .075, .112) * seaLight, shut / max(all + shut, .01)); all += shut;
            outgoingLight = mix(outgoingLight, mix(both, vec3(.80, .86, .87) * seaLight, foam), vSalt); diffuseColor.a = mix(diffuseColor.a, max(all, foam), vSalt); }
          if (river > .002) { // the river, lagoon and marsh: a clear window on to the bed, which has its colour already, and a mirror only at low angles
            vec3 glint = reflectedLight.directSpecular * shine; float m = clamp(fres * 1.7 + .02, 0., .95), g = clamp(max(glint.r, max(glint.g, glint.b)), 0., 1.), film = clamp(m + g, 0., 1.); vec3 top = mix((seen * m + glint) / max(film, .02), totalDiffuse / max(diffuseColor.rgb, vec3(.004)) * .55, foam); film = max(film, foam) * smoothstep(0., .10, -vShore.x);
            float both = mix(diffuseColor.a, film, river); outgoingLight = mix(outgoingLight * diffuseColor.a, top * film, river) / max(both, .002); diffuseColor.a = both; }
          outgoingLight += vec3(.02, .30, .46) * foam * foam * vSalt * night * .8; /* at night, tiny living things light up where the water breaks */
          #include <opaque_fragment>`);
    };
    for (const g of water(numbers)) { const b = new THREE.Mesh(g, m); b.receiveShadow = true; this.mesh.add(b); }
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
