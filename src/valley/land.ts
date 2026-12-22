// The ground and water meshes, built from the numbers in river.ts.
import * as THREE from 'three';
import { height, layered, noise, outside, random, shore, toAnimals, WATER } from './river';
import { clamp, smooth } from './motion';
import type { Sky } from './sky';

/** A sheet that is fine in the middle and coarse far away. `rows` runs away from the camera. */
export function sheet(n: number, near: number, far: number, cx: number, cz: number) {
  const pos = new Float32Array(n * n * 3), index: number[] = [], bend = (u: number) => near * u + (far - near) * u ** 5;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = (j * n + i) * 3; pos[k] = cx + bend((i / (n - 1)) * 2 - 1); pos[k + 2] = cz + bend((j / (n - 1)) * 2 - 1); }
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(index); return g;
}
/** Each point also carries `shore`: metres from the water's edge (negative in the river), and 1 on the terrace side. */
export function ground() {
  const g = sheet(300, 105, 420, -5, -10), p = g.attributes.position, edge = new Float32Array(p.count * 2);
  const cover = new Float32Array(p.count * 4); // litter, trodden by animals, damp hollows, low moss
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), s = shore(x, z); p.setY(i, height(x, z, s)); edge[i * 2] = s.d; edge[i * 2 + 1] = s.inner ? 1 : 0;
    const out = s.inner ? outside(x, z) : 1, drift = layered(x * 0.13, z * 0.13), clear = Math.abs(x) < 100 && Math.abs(z) < 80 && s.inner ? toAnimals(x, z) : 99, damp = smooth(0.5, 0.72, layered(x * 0.055 + 40, z * 0.09));
    cover.set([clamp(Math.max((0.42 + 0.58 * smooth(0.28, 0.6, drift)) * smooth(0.6, 5.5, clear), smooth(0.2, 0.8, out)) * smooth(s.inner ? 3 : 0.8, s.inner ? 8 : 3, s.d), 0, 1), smooth(2.6, 0.5, clear + (noise(x * 0.6, z * 0.6) - 0.5) * 1.4), damp * (1 - 0.8 * out), (0.35 + 0.65 * smooth(0.3, 0.62, layered(x * 0.1 + 9, z * 0.1))) * smooth(0.4, 4.5, clear)], i * 4);
  }
  g.setAttribute('shore', new THREE.BufferAttribute(edge, 2)); g.setAttribute('cover', new THREE.BufferAttribute(cover, 4)); g.computeVertexNormals(); return g;
}
export function water() {
  const g = sheet(170, 105, 420, -5, -10), p = g.attributes.position, edge = new Float32Array(p.count * 2), flow = new Float32Array(p.count * 2), keep: number[] = [], old = g.index!;
  for (let i = 0; i < p.count; i++) { const s = shore(p.getX(i), p.getZ(i)); p.setY(i, WATER); edge[i * 2] = s.d; edge[i * 2 + 1] = s.inner ? 1 : 0; flow.set(s.flow, i * 2); }
  for (let i = 0; i < old.count; i += 3) { const t = [old.getX(i), old.getX(i + 1), old.getX(i + 2)]; if (t.some((v) => edge[v * 2] < 4)) keep.push(...t); } // only where the river is
  g.setIndex(keep); g.setAttribute('shore', new THREE.BufferAttribute(edge, 2)); g.setAttribute('flow', new THREE.BufferAttribute(flow, 2)); return g;
}

/** Four layers of smooth repeating noise in one small picture: far cheaper for the graphics chip than working noise out at every pixel. */
const cloud = (() => { const n = 256, d = new Uint8Array(n * n * 4), r = random(9), grid = Array.from({ length: 4 }, () => Float32Array.from({ length: 64 * 64 }, r)); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 4; c++) { const fx = x / 4, fy = y / 4, i = Math.floor(fx), j = Math.floor(fy), u = smooth(0, 1, fx - i), v = smooth(0, 1, fy - j), g = (a: number, b: number) => grid[c][(b & 63) * 64 + (a & 63)]; d[(y * n + x) * 4 + c] = 255 * ((g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v); } const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; })();
const NOISE = `uniform sampler2D cloud; vec4 soft4(vec2 p){ return texture2D(cloud, p / 64.); }`;
/** Mud, forest litter and gravel, laid by where a point is. Wet ground is only darker and shinier, never lower: the animals need it flat. */
export function groundMaterial(pic: (name: string, colour?: boolean) => THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1 }), tile = (n: string, c: boolean) => { const t = pic(n, c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return { value: t }; };
  const tiles: Record<string, THREE.IUniform> = {}; for (const k of ['mud', 'litter', 'gravel']) { tiles[`${k}C`] = tile(`${k}-colour`, true); tiles[`${k}N`] = tile(`${k}-normal`, false); }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, tiles, { cloud: { value: cloud } });
    s.vertexShader = `attribute vec2 shore; attribute vec4 cover; varying vec2 vShore; varying vec4 vCover; varying vec3 vAt;\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvShore = shore; vCover = cover; vAt = position;');
    s.fragmentShader = `varying vec2 vShore; varying vec4 vCover; varying vec3 vAt; uniform sampler2D mudC, mudN, litterC, litterN, gravelC, gravelN; float wet; vec3 bump;${NOISE}
      // each tile is used twice, turned and at another size, and noise picks which shows, to hide the repeat. Only what shows is read.
      void lay(sampler2D c, sampler2D b, vec2 p, vec2 dx, vec2 dy, float pick, out vec3 col, out vec3 nor){
        col = vec3(0.); nor = vec3(0.); mat2 r = mat2(.8, .6, -.6, .8);
        if (pick < .99) { col += textureGrad(c, p, dx, dy).rgb * (1. - pick); nor += (textureGrad(b, p, dx, dy).xyz * 2. - 1.) * (1. - pick); }
        if (pick > .01) { vec2 q = r * p * .81 + 3.7; dx = r * dx * .81; dy = r * dy * .81; col += textureGrad(c, q, dx, dy).rgb * pick; vec3 n = textureGrad(b, q, dx, dy).xyz * 2. - 1.; n.xy = mat2(.8, -.6, .6, .8) * n.xy; nor += n * pick; } }
      ${s.fragmentShader}`.replace('#include <map_fragment>', `
        vec2 p = vec2(vAt.x, -vAt.z) / 2.6, dx = dFdx(p), dy = dFdy(p); vec4 s1 = soft4(vAt.xz * .05), s2 = soft4(vAt.xz * .16 + 11.), s3 = soft4(vAt.xz * 1.3), s4 = soft4(vAt.xz * 6.1 + 5.);
        float big = s1.x, mid = mix(s2.x, s3.z, .3), fine = mix(s3.x, s4.x, .35), rag = (mid - .5) * .5 + (fine - .5) * .55, pick = smoothstep(.42, .58, s2.y + (fine - .5) * .25), d = vShore.x, inner = vShore.y, tread = vCover.y;
        float stones = inner * smoothstep(.47, .64, s2.z + rag * .5 - max(0., d - 3.) * .055) + (1. - inner) * smoothstep(1.4, .2, d + rag) * .7, leaves = smoothstep(.12, .70, vCover.x + rag * 1.3);
        vec3 c1, c2 = vec3(0.), c3 = vec3(0.), n1, n2 = vec3(0., 0., 1.), n3 = n2; lay(mudC, mudN, p, dx, dy, pick, c1, n1); if (leaves > .01) lay(litterC, litterN, p, dx, dy, pick, c2, n2); if (stones > .01) lay(gravelC, gravelN, p, dx, dy, pick, c3, n3);
        c1 = mix(c1, vec3(.222, .166, .108) * (.8 + .4 * s4.y), smoothstep(.40, .62, s2.w + rag * .4) * .8) * vec3(1.06, .98, .88); // smooth mud between the cracked patches
        vec3 col = mix(c1, c3, stones); bump = mix(n1, n3, stones); col = mix(col, c2 * 1.25, leaves); bump = mix(bump, n2, leaves);
        float moss = smoothstep(.30, .80, vCover.w * .75 + rag * 1.2 + (s4.z - .5) * .5) * (1. - stones) * smoothstep(3., 7., d); col = mix(col, vec3(.070, .100, .026) * (.55 + 1.1 * fine) * (.7 + 3. * dot(col, vec3(.33))), moss * .72);
        col *= mix(.80, 1.16, big) * mix(.9, 1.08, mid); col = mix(col, c1 * vec3(.80, .77, .73) * (.8 + .35 * fine), tread * .55 * (1. - leaves)); bump.xy *= 1. + tread * .5;
        float cut = (1. - inner) * smoothstep(.0, .4, d) * smoothstep(3.2, 1.2, d); if (cut > 0.) { float seam = soft4(vec2(vAt.x * .35 + vAt.z * .2, vAt.y * 7. + fine)).y; col = mix(col, vec3(.21, .145, .092) * mix(.55, 1.25, seam), cut * .8); }
        wet = max(smoothstep(1.9, .15, d + rag * 1.6), smoothstep(.45, .85, vCover.z + rag * .6) * .92) * (1. - leaves * .6) * mix(.62, 1., inner); float pool = smoothstep(.80, .95, wet + (fine - .5) * .12) * step(.0, d);
        col *= mix(1., .40, wet); bump.xy *= mix(1., .55, wet) * mix(1., .12, pool); if (d < 0.) col = mix(col, vec3(.09, .078, .045), smoothstep(0., -5., d));
        diffuseColor.rgb = col;`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(.97, .42, wet), .09, smoothstep(.80, .95, wet + (soft4(vAt.xz * 1.3).x - .5) * .12));')
        .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(bump.x, 0., -bump.y, 0.)).xyz * 1.15);');
  }; return m;
}
/** The river: its own depth colour near the edges and in the middle, ripples running downstream, and a mirror picture of the trees and sky. */
export class River {
  readonly mesh: THREE.Mesh; private mirror = new THREE.WebGLRenderTarget(960, 600, { type: THREE.HalfFloatType, samples: 2 }); private cam = new THREE.PerspectiveCamera(); private to = { value: new THREE.Matrix4() }; private time = { value: 0 }; private plane = new THREE.Plane();
  constructor(pic: (name: string, colour?: boolean) => THREE.Texture, sky: Sky) {
    const ripple = pic('ripple-normal', false); ripple.wrapS = ripple.wrapT = THREE.RepeatWrapping; const m = new THREE.MeshStandardMaterial({ roughness: 0.13, transparent: true, envMapIntensity: 0 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { cloud: { value: cloud }, ripple: { value: ripple }, mirror: { value: this.mirror.texture }, toMirror: this.to, time: this.time, deep: sky.water, shine: sky.shine });
      s.vertexShader = `attribute vec2 shore, flow; varying vec2 vShore, vFlow; varying vec3 vAt; varying vec4 vMirror; uniform mat4 toMirror;\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvShore = shore; vFlow = flow; vAt = position; vMirror = toMirror * vec4(position, 1.);');
      s.fragmentShader = `varying vec2 vShore, vFlow; varying vec3 vAt; varying vec4 vMirror; uniform sampler2D ripple, mirror; uniform float time, shine; uniform vec3 deep; vec3 wave;${NOISE}\n${s.fragmentShader}`
        .replace('#include <map_fragment>', `
          float deepness = vShore.y > .5 ? max(0., -vShore.x) * .1 : max(0., -vShore.x) * .34; vec2 along = normalize(vFlow), a = vec2(dot(vAt.xz, along), dot(vAt.xz, vec2(-along.y, along.x)));
          float speed = .22 * smoothstep(0., 4., -vShore.x) + .03, calm = mix(.25, 1., soft4(vAt.xz * .06 + vec2(time * .02, 0.)).x) * smoothstep(-.2, 2.5, -vShore.x);
          // two copies half a beat apart, faded in and out, so the pattern can run with the bends without tearing
          float t1 = fract(time * .12), t2 = fract(time * .12 + .5), w = abs(t1 * 2. - 1.); vec2 back = along * speed * 8.3; vec3 r1 = texture2D(ripple, (vAt.xz - back * t1) / 4.3).xyz, r2 = texture2D(ripple, (vAt.xz - back * t2) / 4.3 + .37).xyz, r3 = texture2D(ripple, (vAt.zx + time * .11) / 1.7).xyz;
          vec2 rip = (mix(r1, r2, w).xy * 2. - 1.) * .75 + (r3.xy * 2. - 1.) * .4; wave = normalize(vec3(rip.x * .085 * calm, 1., -rip.y * .085 * calm));
          diffuseColor = vec4(deep * mix(1.5, .75, smoothstep(.1, 1.2, deepness)), smoothstep(0., .42, deepness) * .93);`)
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(wave, 0.)).xyz);')
        .replace('#include <opaque_fragment>', `
          vec3 eye = normalize(cameraPosition - vAt); float look = max(dot(eye, wave), 0.), fres = .02 + .98 * pow(1. - look, 5.); vec2 at = vMirror.xy / vMirror.w + wave.xz * vec2(.45, .9);
          vec3 seen = texture2D(mirror, at).rgb * .55 + (texture2D(mirror, at + vec2(0., .006)).rgb + texture2D(mirror, at - vec2(0., .006)).rgb) * .225; float k = clamp(fres * 1.5 + .10, 0., .96);
          outgoingLight = totalDiffuse * (1. - k) + seen * k + reflectedLight.directSpecular * shine; diffuseColor.a = max(diffuseColor.a, k * smoothstep(0., .12, deepness));
          #include <opaque_fragment>`);
    };
    this.mesh = new THREE.Mesh(water(), m); this.mesh.receiveShadow = true;
  }
  /** Take the mirror picture: the scene from below the water, cut off at its surface. */
  reflect(renderer: THREE.WebGLRenderer, scene: THREE.Scene, eye: THREE.PerspectiveCamera, dt: number, only: (mirror: boolean) => void) {
    this.time.value += dt; const c = this.cam, dir = eye.getWorldDirection(new THREE.Vector3()), at = eye.position; c.projectionMatrix.copy(eye.projectionMatrix); c.position.set(at.x, 2 * WATER - at.y, at.z); c.lookAt(at.x + dir.x, 2 * WATER - at.y - dir.y, at.z + dir.z); c.updateMatrixWorld();
    this.to.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const p = this.plane.setComponents(0, 1, 0, -WATER + 0.02).applyMatrix4(c.matrixWorldInverse), clip = new THREE.Vector4(p.normal.x, p.normal.y, p.normal.z, p.constant), e = c.projectionMatrix.elements, q = new THREE.Vector4((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); clip.multiplyScalar(2 / clip.dot(q)); e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    const auto = renderer.shadowMap.autoUpdate; this.mesh.visible = false; only(true); renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(this.mirror); renderer.clear(); renderer.render(scene, c); renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate = auto; this.mesh.visible = true; only(false);
  }
}

/** Soft dark patches where feet and bellies are near the ground. Real shade there comes from everything around, which one sun's shadow can't show. */
export class Contact {
  readonly mesh: THREE.InstancedMesh; private n = 0; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private up = new THREE.Vector3(0, 1, 0);
  constructor(max: number) {
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: false }); this.mesh = new THREE.InstancedMesh(g, mat, max); this.mesh.frustumCulled = false; this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
    mat.onBeforeCompile = (s) => { s.vertexShader = `varying vec2 vP; varying float vK;\n${s.vertexShader}`.replace('#include <color_vertex>', 'vP = position.xz * 2.; vK = instanceColor.r;'); s.fragmentShader = `varying vec2 vP; varying float vK;\n${s.fragmentShader}`.replace('#include <color_fragment>', 'float r = min(1., length(vP)); diffuseColor = vec4(0., 0., 0., vK * pow(1. - r * r, 2.));'); };
  }
  start() { this.n = 0; }
  put(x: number, z: number, turn: number, long: number, wide: number, dark: number) { this.mesh.setMatrixAt(this.n, this.m.compose(new THREE.Vector3(x, 0.012, z), this.q.setFromAxisAngle(this.up, turn), new THREE.Vector3(long, 1, wide))); this.mesh.instanceColor!.setX(this.n++, dark); }
  done() { this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true; }
}
