// Stage 3C test page: one bend of a river with both animals (art/valley/scene/index.html). Not part of the app: nothing in src/ imports it.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { copy, KINDS, load, painter, pose, save, skins, type Body, type Model } from './animals';
import { Gaze } from './gaze';
import { Herd, type Member } from './herd';
import { Flora, leafy, wind } from './flora';
import { ground, water } from './land';
import { plants } from './river';

const V3 = THREE.Vector3, ask = new URLSearchParams(location.search), GREY = ask.has('grey');
const $ = (id: string) => document.getElementById(id)!;
const renderer = painter('River bend'), scene = new THREE.Scene(); scene.background = new THREE.Color('#a9a59d');
const sun = new THREE.DirectionalLight(0xfff1dc, 3.4); sun.castShadow = true; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 2; sun.shadow.mapSize.set(4096, 4096); scene.add(sun, sun.target);
scene.add(new THREE.HemisphereLight('#cfd6dc', '#8a8072', 1.1));

const grey = new THREE.MeshStandardMaterial({ color: '#8f8a80', roughness: 1 }), land = new THREE.Mesh(ground(), grey); land.receiveShadow = true; scene.add(land);
const river = new THREE.Mesh(water(), new THREE.MeshStandardMaterial({ color: '#5d666a', roughness: 0.3 })); river.receiveShadow = true; scene.add(river);
const pic = (name: string, colour = true) => { const t = new THREE.TextureLoader().load(new URL(`../../art/valley/scene/${name}.webp`, import.meta.url).href); t.anisotropy = 8; if (colour) t.colorSpace = THREE.SRGBColorSpace; return t; };
const flora = new Flora(leafy(new THREE.MeshStandardMaterial({ map: pic('leaf-colour'), normalMap: pic('leaf-normal', false), vertexColors: true, roughness: 0.62, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide }), 0.5), new THREE.MeshStandardMaterial({ color: '#8a7663', vertexColors: true, roughness: 0.95 }));
scene.add(flora.group);

type Animal = Member & { body: Body; full: THREE.SkinnedMesh[]; light: THREE.SkinnedMesh[] };
const FAR_FILES: Record<string, string> = { baryonyx: new URL('../../art/valley/scene/baryonyx-far.glb', import.meta.url).href, triceratops: new URL('../../art/valley/scene/triceratops-far.glb', import.meta.url).href };
const SWAP = 34; // metres from the camera where an animal changes to its light copy
let lights: Record<string, THREE.BufferGeometry[]> = {};
const HIDE = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); // draws nothing but still casts a shadow
let models: Record<string, Model>, herd: Herd, animals: Animal[] = [];
function fill(count: number) {
  for (const a of animals) scene.remove(a.body.root); const made: Body[] = [];
  herd = new Herd(count, (kind, seed) => { const b = copy(models[kind], seed); made.push(b); scene.add(b.root); return b.walker; }); animals = herd.members.map((m, i) => {
    const full = skins(made[i].root), light = full.map((f, k) => { const l = new THREE.SkinnedMesh(lights[m.kind][k], f.material); l.bind(f.skeleton, f.bindMatrix); l.frustumCulled = false; l.receiveShadow = l.castShadow = true; f.castShadow = false; f.parent!.add(l); return l; }); // the light copy also casts the full one's shadow
    return Object.assign(m, { body: made[i], full, light });
  });
  if (GREY) for (const a of animals) for (const s of skins(a.body.root)) s.material = grey;
}
async function farShapes(url: string) { const r: THREE.BufferGeometry[] = []; (await new GLTFLoader().loadAsync(url)).scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) r.push((o as THREE.Mesh).geometry); }); return r; }
const gaze = new Gaze(renderer.domElement, () => animals), camera = gaze.camera;

const SUN = new V3(-9, 17.2, 11).normalize();
function light() { // the shadow picture covers what the camera sees near the ground, and moves in whole steps so edges don't crawl
  const reach = gaze.target ? 26 : Math.min(75, 18 + camera.position.y * 1.25), dir = new V3(); camera.getWorldDirection(dir); const t = Math.min(reach * 1.4, camera.position.y / Math.max(0.12, -dir.y)), c = camera.position.clone().addScaledVector(dir, t); c.y = 0;
  const cam = sun.shadow.camera, r = Math.round(reach / 4) * 4; if (cam.right !== r) { cam.left = cam.bottom = -r; cam.right = cam.top = r; cam.near = 1; cam.far = 220; cam.updateProjectionMatrix(); }
  sun.target.position.copy(c); sun.position.copy(SUN).multiplyScalar(110).add(c); const look = new THREE.Matrix4().lookAt(sun.position, c, sun.up), back = look.clone().invert(), p = c.applyMatrix4(back), texel = (2 * r) / 4096; p.x = Math.round(p.x / texel) * texel; p.y = Math.round(p.y / texel) * texel; p.applyMatrix4(look); sun.target.position.copy(p); sun.position.copy(SUN).multiplyScalar(110).add(p);
}
const ball = new THREE.Sphere(new V3(), 9), cone = new THREE.Frustum(); // 9 m: a shadow falls into the picture before its animal does
function advance(dt: number) {
  if (dt > 0) herd.step(dt); gaze.step(dt); cone.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  for (const a of animals) { ball.center.set(a.walker.x, 1.2, a.walker.z); a.body.root.visible = cone.intersectsSphere(ball); if (!a.body.root.visible) continue; pose(a.body);
    const near = camera.position.distanceTo(ball.center) < SWAP; for (const f of a.full) f.visible = near; for (const l of a.light) l.material = near ? HIDE : a.full[a.light.indexOf(l)].material; }
  flora.update(camera.position); wind.value += dt; light();
}
let last = 0, shown = 0; const times: number[] = [];
function frame(now: number) {
  const ms = Math.min(100, now - last); last = now; advance(ms / 1000); renderer.render(scene, camera); times.push(ms); if (times.length > 120) times.shift();
  if (now - shown > 500) { shown = now; $('stats').textContent = `${Math.round((1000 * times.length) / times.reduce((a, b) => a + b, 0))} frames a second`; }
}
function size(w = innerWidth, h = innerHeight, ratio = Math.min(2, devicePixelRatio), style = true) { renderer.setPixelRatio(ratio); renderer.setSize(w, h, style); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', () => size()); size();
$('back').onclick = () => gaze.look(); gaze.onTarget = (t) => { $('back').hidden = !t; };

const ready = Promise.all(Object.entries(KINDS).map(async ([k, v]) => [k, await load(v)] as const)).then(async (m) => { models = Object.fromEntries(m); for (const k of Object.keys(FAR_FILES)) lights[k] = await farShapes(FAR_FILES[k]); fill(+(ask.get('herd') ?? 10)); renderer.setAnimationLoop(frame); });
ready.catch((e: unknown) => { $('stats').textContent = `Could not load the animals: ${String(e)}`; });

// ---- pictures and timing
interface Shot { x?: number; z?: number; far?: number; animal?: number; turn?: number; close?: number; w?: number; h?: number; t?: number }
const valley = {
  ready, save, plants, get animals() { return animals; }, gaze, renderer, scene,
  /** The herd restarts and runs `t` seconds first, so the same call always gives the same picture. */
  async shot(o: Shot) {
    await ready; renderer.setAnimationLoop(null); fill(animals.length); for (let i = 0; i < (o.t ?? 4) * 60; i++) herd.step(1 / 60);
    size(o.w ?? 1440, o.h ?? 900, 1, false); gaze.set(o.animal !== undefined ? { target: animals[o.animal], turn: o.turn, close: o.close } : o); advance(0); renderer.render(scene, camera);
    const c = document.createElement('canvas'); c.width = renderer.domElement.width; c.height = renderer.domElement.height; c.getContext('2d')!.drawImage(renderer.domElement, 0, 0); size(); last = performance.now(); renderer.setAnimationLoop(frame); return c;
  },
  /** At 2880 x 1800. `cost`: milliseconds a frame when the graphics chip is kept busy (waiting after every frame lets it slow its clock, and the numbers wander). `gap`: real time between frames on screen, what the eye sees. */
  async perf(count: number, o: Shot = {}, seconds = 6) {
    await ready; renderer.setAnimationLoop(null); if (animals.length !== count) fill(count); size(1440, 900, 2, false); gaze.set(o.animal !== undefined ? { target: animals[o.animal], close: o.close } : o);
    const gl = renderer.getContext(), px = new Uint8Array(4), cost: number[] = [], cpu: number[] = [], gaps: number[] = [], draw = () => { const t = performance.now(); advance(1 / 60); renderer.render(scene, camera); cpu.push(performance.now() - t); }, wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), end = performance.now() + seconds * 500;
    for (let i = 0; i < 10; i++) draw(); wait(); while (performance.now() < end) { const t = performance.now(); for (let i = 0; i < 12; i++) draw(); wait(); cost.push((performance.now() - t) / 12); await new Promise((r) => setTimeout(r)); }
    await new Promise<void>((done) => { setTimeout(done, seconds * 500 + 1500); let was = 0, n = 0; const stop = performance.now() + seconds * 500; renderer.setAnimationLoop((now) => { draw(); if (n++ > 10) gaps.push(now - was); was = now; if (performance.now() > stop) done(); }); }); renderer.setAnimationLoop(null);
    const made = `${renderer.domElement.width}x${renderer.domElement.height}`, i = renderer.info.render, out = { triangles: i.triangles, calls: i.calls, size: made }, mean = (a: number[]) => +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(1), p95 = (a: number[]) => +([...a].sort((x, y) => x - y)[Math.floor(a.length * 0.95)] ?? NaN).toFixed(1);
    size(); last = performance.now(); renderer.setAnimationLoop(frame); return { count, seen: animals.filter((a) => a.body.root.visible).length, cost: mean(cost), cost95: p95(cost), gap: gaps.length > 60 ? mean(gaps) : 'page not on screen', gap95: gaps.length > 60 ? p95(gaps) : null, cpu: mean(cpu), ...out };
  },
};
Object.assign(window, { valley });
