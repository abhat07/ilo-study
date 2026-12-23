// Test page: the whole valley, with the finished animals and grey stand-ins for the rest (art/valley/scene/index.html). Not part of the app: nothing in src/ imports it.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { V } from './motion';
import { standin } from './standins';
import { copy, KINDS, load, painter, pose, save, skins, type Body, type Model } from './animals';
import { Falls } from './falls';
import { Fireflies } from './fireflies';
import { Gaze } from './gaze';
import { Glider, Herd, type Member } from './herd';
import { Flora, leafy, parting, wind } from './flora';
import { Contact, ground, groundMaterial, River } from './land';
import * as bend from './river';
import { FINISHED, PLACES, plants, STANDINS, STOPS } from './world';
import { Sky } from './sky';
import { boulders, nests, rockMaterial } from './stones';

const V3 = THREE.Vector3, ask = new URLSearchParams(location.search), GREY = ask.has('grey');
const $ = (id: string) => document.getElementById(id)!;
const renderer = painter('River bend'), scene = new THREE.Scene(), sky = new Sky(renderer, scene), sun = sky.light;
const loaded = new Promise<void>((done) => { THREE.DefaultLoadingManager.onLoad = done; });
const pic = (name: string, colour = true) => { const t = new THREE.TextureLoader().load(new URL(`../../art/valley/scene/${name}.webp`, import.meta.url).href); t.anisotropy = 8; if (colour) t.colorSpace = THREE.SRGBColorSpace; return t; };
const grey = new THREE.MeshStandardMaterial({ color: '#8f8a80', roughness: 1 }), land = new THREE.Group(), soil = GREY ? grey : groundMaterial(pic); const opened = performance.now();
for (const g of ground()) { const m = new THREE.Mesh(g, soil); m.receiveShadow = true; m.renderOrder = 1; /* after plants and animals: ground they hide costs nothing */ land.add(m); } scene.add(land);
const laid = performance.now();
const river = new River(pic, sky), rocks = GREY ? grey : rockMaterial(pic); scene.add(river.mesh, boulders(rocks), nests(soil));
const bark = pic('bark-colour'), grain = pic('bark-normal', false); for (const t of [bark, grain]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
const leafC = pic('leaf-colour'), leafN = pic('leaf-normal', false);
const part = (m: THREE.MeshStandardMaterial, tall: boolean) => (tall ? parting(m) : m);
const flora = new Flora((relief, tall) => ({
  leaf: part(leafy(new THREE.MeshStandardMaterial({ color: new THREE.Color(1.3, 1.42, 1.0), map: leafC, normalMap: relief ? leafN : null, vertexColors: true, roughness: 0.72, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide }), 0.5), tall),
  wood: part(new THREE.MeshStandardMaterial({ color: new THREE.Color(0.72, 0.66, 0.6), map: bark, normalMap: relief ? grain : null, normalScale: new THREE.Vector2(1.3, 1.3), vertexColors: true, roughness: 0.92 }), tall),
}));
const planted = performance.now(), flies = new Fireflies(), falls = new Falls(), contact = new Contact(400);
scene.add(falls.group, flora.group, flies.points, contact.mesh);

type Animal = Member & { body: Body; full: THREE.SkinnedMesh[]; light: THREE.SkinnedMesh[] };
const FAR_FILES: Record<string, string> = { baryonyx: new URL('../../art/valley/scene/baryonyx-far.glb', import.meta.url).href, triceratops: new URL('../../art/valley/scene/triceratops-far.glb', import.meta.url).href, stegosaurus: new URL('../../art/valley/scene/stegosaurus-far.glb', import.meta.url).href, diplodocus: new URL('../../art/valley/scene/diplodocus-far.glb', import.meta.url).href, parasaurolophus: new URL('../../art/valley/scene/parasaurolophus-far.glb', import.meta.url).href };
const SWAP = 34; // metres from the camera to the nearest part of an animal where it changes to its light copy
let lights: Record<string, THREE.BufferGeometry[]> = {};
const HIDE = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); // draws nothing but still casts a shadow
let models: Record<string, Model>, herd: Herd, animals: Animal[] = [];
const BEND = ask.has('bend'); // ?bend: only the approved animals, for the approved pictures and speed readings
function fill(count: number) {
  for (const a of animals) scene.remove(a.body.root); const made: Body[] = [];
  herd = new Herd(count, (kind, seed) => { const b: Body = STANDINS[kind] && !FINISHED[kind] ? { root: standin(kind), bones: [], walker: new Glider() } : copy(models[kind], seed); made.push(b); scene.add(b.root); return b.walker; }, BEND ? bend.PLACES : PLACES); animals = herd.members.map((m, i) => {
    const full = skins(made[i].root), light = full.map((f, k) => { const l = new THREE.SkinnedMesh(lights[m.kind][k], f.material); l.bind(f.skeleton, f.bindMatrix); l.frustumCulled = false; l.receiveShadow = l.castShadow = true; f.castShadow = false; f.parent!.add(l); return l; }); // the light copy also casts the full one's shadow
    return Object.assign(m, { body: made[i], full, light });
  });
  if (GREY) for (const a of animals) for (const s of skins(a.body.root)) s.material = grey;
}
async function farShapes(url: string) { const r: THREE.BufferGeometry[] = []; (await new GLTFLoader().loadAsync(url)).scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) r.push((o as THREE.Mesh).geometry); }); return r; }
const gaze = new Gaze(renderer.domElement, () => animals), camera = gaze.camera;

function light() { // the shadow picture covers what the camera sees near the ground, and moves in whole steps so edges don't crawl
  const reach = gaze.target ? 26 : Math.min(75, 18 + camera.position.y * 1.25), dir = new V3(); camera.getWorldDirection(dir); const t = Math.min(reach * 1.4, camera.position.y / Math.max(0.12, -dir.y)), c = camera.position.clone().addScaledVector(dir, t); c.y = 0;
  const cam = sun.shadow.camera, r = Math.round(reach / 4) * 4; if (cam.right !== r) { cam.left = cam.bottom = -r; cam.right = cam.top = r; cam.near = 1; cam.far = 240; cam.updateProjectionMatrix(); }
  sun.target.position.copy(c); sun.position.copy(sky.towards).multiplyScalar(110).add(c); const look = new THREE.Matrix4().lookAt(sun.position, c, sun.up), back = look.clone().invert(), p = c.applyMatrix4(back), texel = (2 * r) / 4096; p.x = Math.round(p.x / texel) * texel; p.y = Math.round(p.y / texel) * texel; p.applyMatrix4(look); sun.target.position.copy(p); sun.position.copy(sky.towards).multiplyScalar(110).add(p);
}
const ball = new THREE.Sphere(new V3(), 9), cone = new THREE.Frustum(); // 9 m: a shadow falls into the picture before its animal does
function advance(dt: number) {
  if (dt > 0) herd.step(dt); gaze.step(dt); cone.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  for (const a of animals) { const s = STANDINS[a.kind]; ball.radius = s ? Math.max(9, s.front, s.back) : 9; ball.center.set(a.walker.x, 1.2 + a.y, a.walker.z); a.body.root.visible = cone.intersectsSphere(ball); if (!a.body.root.visible) continue; pose(a.body); a.body.root.position.y = a.y; }
  contact.start(); for (const a of animals) if (a.body.root.visible) {
    if (a.y) continue; const w = a.walker, own = STANDINS[a.kind]; if (own && !FINISHED[a.kind]) { contact.put(w.x + Math.cos(w.h) * own.front * 0.15, w.z - Math.sin(w.h) * own.front * 0.15, w.h, (own.front + own.back) * 0.4, own.wide * 3, 0.4); continue; } const [f, long, wide, sole, across] = KINDS[a.kind].shade; contact.put(w.x + Math.cos(w.h) * f, w.z - Math.sin(w.h) * f, w.h, long, wide, 0.42);
    for (const t of (w as unknown as { feet: { ball: V; yaw: number; swing: boolean; u: number; age: number }[] }).feet) { const up = t.swing ? 1 - t.u * 6 : Math.min(1, t.age * 9); if (up > 0) contact.put(t.ball[0], t.ball[2], t.yaw, sole, across, 0.62 * up); }
  } contact.done(); flora.update(camera.position, gaze.aim); flies.step(dt, sky.night, renderer.domElement.height); falls.step(dt, sky.night, renderer.domElement.height); wind.value += dt; sky.step(dt, camera.position); river.night.value = sky.night; light();
}
/** One finished picture. The river's mirror and the shadows take turns, one a frame: at walking pace a shadow is then 1 or 2 cm late, and every frame is about 2 ms cheaper. A still picture gets both. */
const only = (mirror: boolean) => { flora.show(mirror); contact.mesh.visible = !mirror; if (mirror) for (const a of animals) for (const f of a.full) if (f.visible) { f.visible = false; a.light[a.full.indexOf(f)].material = f.material; } if (!mirror) dress(); };
function dress() { for (const a of animals) { const w = a.walker, s = STANDINS[a.kind], c = camera.position, t = s ? Math.max(-s.back, Math.min(s.front, (c.x - w.x) * Math.cos(w.h) - (c.z - w.z) * Math.sin(w.h))) : 0, near = c.distanceTo(ball.center.set(w.x + Math.cos(w.h) * t, 1.2, w.z - Math.sin(w.h) * t)) < SWAP; for (const [i, f] of a.full.entries()) { f.visible = near; a.light[i].material = near ? HIDE : f.material; } } }
renderer.shadowMap.autoUpdate = false; let mirrorsTurn = false;
function paint(dt: number) { mirrorsTurn = !mirrorsTurn; river.time.value += dt; if ((mirrorsTurn || !dt) && river.seen(cone)) river.reflect(renderer, scene, camera, only); else dress(); renderer.shadowMap.needsUpdate = !mirrorsTurn || !dt; renderer.render(scene, camera); }
let last = 0, shown = 0, sharp = Math.min(2, devicePixelRatio); const times: number[] = [];
function frame(now: number) {
  const was = last, ms = Math.min(100, now - last); last = now; advance(ms / 1000); paint(ms / 1000); if (now - was < 400) times.push(ms); /* longer means the page was hidden, not that the Mac is slow */ if (times.length > 120) times.shift();
  // a Mac without a fan slows down when hot: if more than 10 frames in 120 are late, draw a little less finely, down to 1.5 pixels a point, until the page is opened again
  if (times.length === 120 && sharp > 1.5 && times.filter((t) => t > 25).length > 10) { sharp -= 0.25; times.length = 0; size(); }
  if (now - shown > 500) { shown = now; $('stats').textContent = `${Math.round((1000 * times.length) / times.reduce((a, b) => a + b, 0))} frames a second`; }
}
function size(w = innerWidth, h = innerHeight, ratio = sharp, style = true) { renderer.setPixelRatio(ratio); renderer.setSize(w, h, style); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', () => size()); size();
const press = (night: boolean) => { sky.go(night ? 1 : 0); for (const b of $('light').querySelectorAll('button')) b.setAttribute('aria-pressed', String((b.textContent === 'Moonlight') === night)); };
for (const n of ['Day', 'Moonlight']) { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.onclick = () => press(n === 'Moonlight'); $('light').append(b); }
press(false);
STOPS.forEach((s, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = s.name; b.title = `Go there (${i + 1})`; b.onclick = () => gaze.go(i); $('places').append(b); });
$('back').onclick = () => gaze.look(); gaze.onTarget = (t) => { $('back').hidden = !t; };

const ready = Promise.all(Object.entries(KINDS).map(async ([k, v]) => [k, await load(v)] as const)).then(async (m) => { models = Object.fromEntries(m); for (const k of Object.keys(FAR_FILES)) lights[k] = await farShapes(FAR_FILES[k]); fill(+(ask.get('herd') ?? (BEND ? 10 : 25))); await loaded;
  for (const s of STOPS) { gaze.set(s); advance(0); paint(0); } gaze.set({}); // draw each place once now, or the first visit freezes for most of a second while its plants are sent to the graphics chip
  last = performance.now(); renderer.setAnimationLoop(frame); });
ready.catch((e: unknown) => { $('stats').textContent = `Could not load the animals: ${String(e)}`; });

// ---- pictures and timing
interface Shot { x?: number; z?: number; far?: number; animal?: number; turn?: number; close?: number; w?: number; h?: number; t?: number; night?: boolean; ratio?: number }
const valley = {
  ready, save, plants, opening: { ground: laid - opened, plants: planted - laid },  get sharp() { return sharp; }, get animals() { return animals; }, gaze, renderer, scene, land, river, flora, contact, sky,
  /** The herd restarts and runs `t` seconds first, so the same call always gives the same picture. */
  async shot(o: Shot) {
    await ready; renderer.setAnimationLoop(null); fill(animals.length); for (let i = 0; i < (o.t ?? 4) * 60; i++) herd.step(1 / 60);
    size(o.w ?? 1440, o.h ?? 900, 1, false); gaze.set(o.animal !== undefined ? { target: animals[o.animal], turn: o.turn, close: o.close } : o); sky.set(o.night ? 1 : 0); advance(0); paint(0); paint(0);
    const c = document.createElement('canvas'); c.width = renderer.domElement.width; c.height = renderer.domElement.height; c.getContext('2d')!.drawImage(renderer.domElement, 0, 0); size(); last = performance.now(); renderer.setAnimationLoop(frame); return c;
  },
  /** Several shots on one sheet, two across. */
  async sheet(shots: Shot[], path: string) { const w = 960, h = 600, c = document.createElement('canvas'); c.width = w * 2; c.height = h * Math.ceil(shots.length / 2); for (const [i, o] of shots.entries()) c.getContext('2d')!.drawImage(await valley.shot({ w, h, ...o }), (i % 2) * w, Math.floor(i / 2) * h); await save(c, path); },
  /** Pictures for a clip, 12 a second, 25 to a sheet. `cue(second)` is called before each one and may move the camera or change the light. */
  async film(seconds: number, cue: (at: number) => void, path: string) {
    await ready; renderer.setAnimationLoop(null); fill(animals.length); for (let i = 0; i < 240; i++) herd.step(1 / 60); const w = 720, h = 450, c = document.createElement('canvas'), g = c.getContext('2d')!; size(w, h, 2, false); gaze.set({}); sky.set(0);
    for (let n = 0; n < seconds * 12; n++) { const k = n % 25; if (!k) { c.width = w * 5; c.height = h * 5; } cue(n / 12); for (let i = 0; i < 5; i++) advance(1 / 60); river.time.value += 5 / 60; paint(0); g.drawImage(renderer.domElement, (k % 5) * w, Math.floor(k / 5) * h, w, h); if (k === 24 || n + 1 >= seconds * 12) await save(c, `${path}-${String(Math.floor(n / 25)).padStart(2, '0')}.jpg`); }
    size(); last = performance.now(); renderer.setAnimationLoop(frame);
  },
  /** At 2880 x 1800. `cost`: milliseconds a frame when the graphics chip is kept busy (waiting after every frame lets it slow its clock, and the numbers wander). `gap`: real time between frames on screen, what the eye sees. */
  async perf(count: number, o: Shot = {}, seconds = 6) {
    await ready; renderer.setAnimationLoop(null); if (animals.length !== count) fill(count); size(1440, 900, o.ratio ?? 2, false); gaze.set(o.animal !== undefined ? { target: animals[o.animal], close: o.close } : o); sky.set(o.night ? 1 : 0);
    const gl = renderer.getContext(), px = new Uint8Array(4), cost: number[] = [], cpu: number[] = [], gaps: number[] = [], draw = () => { const t = performance.now(); advance(1 / 60); paint(1 / 60); cpu.push(performance.now() - t); }, wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), end = performance.now() + seconds * 500;
    for (let i = 0; i < 10; i++) draw(); wait(); while (performance.now() < end) { const t = performance.now(); for (let i = 0; i < 12; i++) draw(); wait(); cost.push((performance.now() - t) / 12); await new Promise((r) => setTimeout(r)); }
    await new Promise<void>((done) => { setTimeout(done, seconds * 500 + 1500); let was = 0, n = 0; const stop = performance.now() + seconds * 500; renderer.setAnimationLoop((now) => { draw(); if (n++ > 10) gaps.push(now - was); was = now; if (performance.now() > stop) done(); }); }); renderer.setAnimationLoop(null);
    const made = `${renderer.domElement.width}x${renderer.domElement.height}`, i = renderer.info.render, out = { triangles: i.triangles, calls: i.calls, size: made }, mean = (a: number[]) => +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(1), p95 = (a: number[]) => +([...a].sort((x, y) => x - y)[Math.floor(a.length * 0.95)] ?? NaN).toFixed(1);
    size(); last = performance.now(); renderer.setAnimationLoop(frame); return { count, seen: animals.filter((a) => a.body.root.visible).length, cost: mean(cost), cost95: p95(cost), gap: gaps.length > 60 ? mean(gaps) : 'page not on screen', gap95: gaps.length > 60 ? p95(gaps) : null, cpu: mean(cpu), ...out };
  },
};
Object.assign(window, { valley });
