// Things that don't grow: boulders, and the nests on the plain. Shapes are made here; the surfaces are the rock tile (art/valley/scene/tiles.py) and the ground's own.
import * as THREE from 'three';
import { lerp, smooth } from './motion';
import { BRINE, seaLight } from './brine';
import { height, NESTS, noise, random, stones, type Stone } from './world';

/** Reads the rock tile from three sides, so nothing is stretched on a steep face. `p`: metres, `n`: which way the surface looks. */
export const ROCK = `uniform sampler2D rockC, rockN;
  /* even: p before any bending, for how finely to read. Bent spacing costs many more samples */ void rocky(vec3 p, vec3 even, vec3 n, /* pick the side by the way the surface itself runs, not by n */ bool own, out vec3 col, out vec3 nor){ vec3 dx = dFdx(even), dy = dFdy(even), t, k = pow(abs(own ? normalize(cross(dx, dy)) : n), vec3(5.)); k /= k.x + k.y + k.z; col = vec3(0.); nor = n;
    if (k.x > .02) { col += textureGrad(rockC, p.zy, dx.zy, dy.zy).rgb * k.x; t = textureGrad(rockN, p.zy, dx.zy, dy.zy).xyz * 2. - 1.; nor += vec3(0., t.y, t.x) * k.x; }
    if (k.y > .02) { col += textureGrad(rockC, p.xz, dx.xz, dy.xz).rgb * k.y; t = textureGrad(rockN, p.xz, dx.xz, dy.xz).xyz * 2. - 1.; nor += vec3(t.x, 0., t.y) * k.y; }
    if (k.z > .02) { col += textureGrad(rockC, p.xy, dx.xy, dy.xy).rgb * k.z; t = textureGrad(rockN, p.xy, dx.xy, dy.xy).xyz * 2. - 1.; nor += vec3(t.x, t.y, 0.) * k.z; } nor = normalize(nor); }`;

/** A worn block: a ball cut by a few flat planes, then roughened. */
function boulder(seed: number, detail: number) {
  const r = random(seed), g = new THREE.IcosahedronGeometry(1, detail), p = g.getAttribute('position') as THREE.BufferAttribute, v = new THREE.Vector3(), nor = new Float32Array(p.count * 3), cuts = Array.from({ length: 11 }, () => ({ n: new THREE.Vector3(r() - 0.5, (r() - 0.35) * 0.9, r() - 0.5).normalize(), at: 0.58 + r() * 0.3 }));
  const shape = (q: THREE.Vector3) => { for (const c of cuts) { const over = q.dot(c.n) - c.at; if (over > 0) q.addScaledVector(c.n, -over * 0.9); } return q.multiplyScalar(1 + (noise(q.x * 2.1 + seed, q.y * 2.1 + q.z * 1.7) - 0.5) * 0.16 + (noise(q.x * 6 + q.z * 5, q.y * 6 + seed) - 0.5) * 0.05); };
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), s = new THREE.Vector3(), t = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); s.set(-v.z, 0, v.x); if (s.lengthSq() < 1e-6) s.set(1, 0, 0); s.normalize(); t.crossVectors(v, s); const e = 0.07; shape(a.copy(v)); shape(b.copy(v).addScaledVector(s, e).normalize()).sub(a); shape(c.copy(v).addScaledVector(t, e).normalize()).sub(a); b.cross(c).normalize(); if (b.dot(v) < 0) b.negate(); nor.set([b.x, b.y, b.z], i * 3); p.setXYZ(i, a.x, a.y, a.z); }
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); return g;
}
export function rockMaterial(pic: (name: string, colour?: boolean) => THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.93 }), tile = (n: string, c: boolean) => { const t = pic(n, c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return { value: t }; }, tiles = { rockC: tile('rock-colour', true), rockN: tile('rock-normal', false) };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, tiles, { seaLight });
    s.vertexShader = `varying float vUp; varying vec3 vAt, vWay;\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (modelMatrix * instanceMatrix * vec4(position, 1.)).xyz; vWay = normalize(mat3(instanceMatrix) * normal); vUp = position.y;');
    s.fragmentShader = `varying float vUp; varying vec3 vAt, vWay; vec3 rough; ${ROCK}${BRINE}\n${s.fragmentShader}`.replace('#include <color_fragment>', `
      vec3 rc; rocky(vAt / 2.1, vAt / 2.1, normalize(vWay), false, rc, rough); float g = dot(rc, vec3(.333)), mossy = smoothstep(-130., -230., vAt.x), wetR = smoothstep(.35, .02, vAt.y + .28 + (g - .25) * .5);
      rc *= vColor.rgb; rc = mix(rc, vec3(.060, .090, .022) * (.4 + 3. * g), smoothstep(.75, .95, rough.y + (g - .28) * 1.1) * mix(.25, .95, mossy)); diffuseColor.rgb = rc * mix(1.15, .42, wetR);
      float sunk = smoothstep(540., 560., vAt.x) * smoothstep(.4, 1.3, -.28 - vAt.y); if (sunk > 0.) { // out at sea: crusts and weed on top, bare and dark at the foot
        float patchy = sin(vAt.x * 1.9 + sin(vAt.z * 2.3) * 1.4) * sin(vAt.z * 1.7 + sin(vAt.x * 1.3) * 1.6) * .5 + .5, lit = smoothstep(-.35, .85, rough.y + (g - .25) * 1.2); vec3 crust = mix(vec3(.20, .155, .075), mix(vec3(.085, .105, .040), vec3(.33, .235, .165), smoothstep(.62, .80, patchy)), smoothstep(.30, .50, patchy));
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.05, .046, .036), crust * (.45 + 2.3 * g), lit) * vColor.rgb * mix(.30, 1.25, smoothstep(-.35, .55, vUp)), sunk); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(roughness, .35, wetR), 1., sunk);').replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(rough, 0.)).xyz);').replace('#include <opaque_fragment>', '{ vec3 dry = outgoingLight; float brown = smoothstep(75., 50., distance(vAt.xz, vec2(552., 6.))); /* off the river mouth, as the bed round them */ outgoingLight = watered(dry, vAt, 1.); if (brown > 0.) outgoingLight = mix(outgoingLight, stained(dry, vAt, 1.), brown); }\n#include <opaque_fragment>');
  }; return m;
}
/** All the boulders, in patches so that only those in view are drawn. */
export function boulders(m: THREE.Material, all = stones()) {
  const group = new THREE.Group(), kinds = [1, 2, 3, 4].map((k) => [boulder(k * 31, 9), boulder(k * 31, 4)]), sort = new Map<string, Stone[]>(), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (const s of all) { const k = `${Math.floor(s.look * 4)},${s.size > 0.9 ? 0 : 1},${Math.floor(s.x / 60)},${Math.floor(s.z / 60)}`; if (!sort.has(k)) sort.set(k, []); sort.get(k)!.push(s); }
  for (const [key, list] of sort) {
    const [kind, small] = key.split(',').map(Number), mesh = new THREE.InstancedMesh(kinds[kind][small], m, list.length);
    list.forEach((s, i) => { const l = 0.85 + ((s.look * 17) % 1) * 0.35, w = (s.look * 29) % 1; mesh.setMatrixAt(i, M.compose(new THREE.Vector3(s.x, s.y, s.z), q.setFromEuler(e.set((w - 0.5) * 0.5, s.turn, (l - 1) * 0.9)), new THREE.Vector3(s.size, s.size * (0.62 + w * 0.3), s.size * (0.75 + l * 0.2)))); mesh.setColorAt(i, new THREE.Color(l * (1 + w * 0.12), l, l * (1 - w * 0.14))); });
    mesh.castShadow = mesh.receiveShadow = true; mesh.computeBoundingSphere(); group.add(mesh);
  }
  return group;
}
/** Raised rings of trampled earth with a clutch of eggs in each. The rings are drawn with the ground's own surface. */
export function nests(soil: THREE.Material) {
  const group = new THREE.Group(), pos: number[] = [], edge: number[] = [], cover: number[] = [], kind: number[] = [], index: number[] = [], at: THREE.Matrix4[] = [], tint: THREE.Color[] = [], r = random(511), ROUND = 40, RINGS = 13, OUT = 1.75;
  for (const [x, z, size] of NESTS) {
    const base = pos.length / 3, bump = (u: number, a: number) => { const w = 1 + (noise(Math.cos(a) * 1.6 + x, Math.sin(a) * 1.6 + z) - 0.5) * 0.35, t = u * OUT * w, lip = Math.exp(-(((t - 0.98) / 0.34) ** 2)) * (0.22 + 0.2 * noise(Math.cos(a) * 2 + z, Math.sin(a) * 2)); return (lip - 0.03 * smooth(0.8, 0.3, t) + (noise(x + u * 9 * Math.cos(a), z + u * 9 * Math.sin(a)) - 0.5) * 0.06 * smooth(1.7, 1.2, t)) * size - smooth(1.45, 1.75, t) * 0.12; };
    for (let j = 0; j <= RINGS; j++) for (let i = 0; i < ROUND; i++) { const u = j / RINGS, a = (i / ROUND) * Math.PI * 2, px = x + Math.cos(a) * u * OUT * size, pz = z + Math.sin(a) * u * OUT * size; pos.push(px, height(px, pz) + 0.03 + bump(u, a), pz); edge.push(30, 1); cover.push(u < 0.42 ? 0.95 : 0.2 + 0.75 * noise(px * 2.2, pz * 2.2), u > 0.6 ? 0.8 : 0, 0, 0); kind.push(0, 0, 0); if (j < RINGS) { const k = (i + 1) % ROUND, p = base + j * ROUND; index.push(p + i, p + k, p + ROUND + i, p + k, p + ROUND + k, p + ROUND + i); } }
    const n = 7 + Math.floor(r() * 7), M = new THREE.Matrix4();
    for (let i = 0; i < n; i++) { const d = Math.sqrt((i + 0.4) / n) * 0.55 * size, a = i * 2.4 + r() * 0.3, l = 0.145 + r() * 0.03; M.compose(new THREE.Vector3(x + Math.cos(a) * d, height(x, z) + 0.1, z + Math.sin(a) * d), new THREE.Quaternion().setFromEuler(new THREE.Euler(r() - 0.5, r() * 6, 0.35 + r() * 0.5)), new THREE.Vector3(l * 1.32, l, l)); at.push(M.clone()); const t = 0.9 + r() * 0.16; tint.push(new THREE.Color(t, t * 0.97, t * 0.92)); }
  }
  const g = new THREE.BufferGeometry(), f = (n: string, a: number[], k: number) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); f('position', pos, 3); f('shore', edge, 2); f('cover', cover, 4); f('kind', kind, 3); g.setIndex(index); g.computeVertexNormals(); const rings = new THREE.Mesh(g, soil); rings.receiveShadow = rings.castShadow = true; group.add(rings);
  const shell = new THREE.SphereGeometry(1, 18, 14), p = shell.getAttribute('position'), c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const k = noise(p.getX(i) * 7 + 20, p.getY(i) * 7 + p.getZ(i) * 5) > 0.66 ? 0.62 : 1; c.set([0.42 * k, 0.36 * lerp(1, k, 1.1), 0.26 * lerp(1, k, 1.2)], i * 3); } shell.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const eggs = new THREE.InstancedMesh(shell, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), at.length); at.forEach((m, i) => { eggs.setMatrixAt(i, m); eggs.setColorAt(i, tint[i]); }); eggs.castShadow = eggs.receiveShadow = true; eggs.computeBoundingSphere(); group.add(eggs); return group;
}
