// Test page for the walking animals (art/valley/viewer/index.html, ?animal=triceratops). Not part of the app: nothing in src/ imports it.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { aim, copy, KINDS, load, painter, pose, save, type Body, type View } from './animals';
import type { Act, Command } from './motion';

const kind = new URLSearchParams(location.search).get('animal') ?? 'baryonyx', K = KINDS[kind] ?? KINDS.baryonyx, VIEWS = K.views, MOVES = K.moves, CASES = K.cases;
document.title = `${K.title} walking`;

const V3 = THREE.Vector3, UP = new V3(0, 1, 0), PAPER = '#a9a59d';
const $ = (id: string) => document.getElementById(id)!;

const renderer = painter(document.title);
const scene = new THREE.Scene(); scene.background = new THREE.Color(PAPER); scene.fog = new THREE.Fog(PAPER, 22, 75);
{ const p = new THREE.PMREMGenerator(renderer); scene.environment = p.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.32; p.dispose(); }
const sun = new THREE.DirectionalLight(0xfff1dc, 3.4); sun.castShadow = true; sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3; scene.add(sun, sun.target);
const spread = (r: number, px: number) => { const c = sun.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = 80; c.updateProjectionMatrix(); sun.shadow.mapSize.set(px, px); sun.shadow.map?.dispose(); sun.shadow.map = null; };
spread(6.5, 2048);

// ground: plain, with faint lines every metre so a sliding foot would show
const lines = document.createElement('canvas'); lines.width = lines.height = 512;
{ const g = lines.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 512); g.fillStyle = '#d6d4cf'; g.fillRect(0, 0, 512, 5); g.fillRect(0, 0, 5, 512); }
const grid = new THREE.CanvasTexture(lines); grid.wrapS = grid.wrapT = THREE.RepeatWrapping; grid.repeat.set(200, 200); grid.anisotropy = 16; grid.colorSpace = THREE.SRGBColorSpace;
const soil = new THREE.MeshStandardMaterial({ color: '#8f8a80', roughness: 1, map: grid }), ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), soil);
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

interface Animal extends Body { look: { yaw: number; pitch: number; jaw: number; next: number } }
let model: Awaited<ReturnType<typeof load>>, animals: Animal[] = [];
function make(seed: number): Animal { const a = copy(model, seed); scene.add(a.root); return { ...a, look: { yaw: 0, pitch: 0, jaw: 0, next: 3 } }; }

const ready = load(K).then((m) => {
  model = m;
  herd(1); for (let i = 0; i < 240; i++) animals[0].walker.step(1 / 60, MOVES.Walk ?? MOVES.Stop); // already walking when the page opens
  jump(VIEWS.rq); renderer.setAnimationLoop(frame);
});

const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 160), orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true; orbit.minDistance = 2; orbit.maxDistance = 80; orbit.maxPolarAngle = Math.PI * 0.495; orbit.enablePan = false;
let from = { x: 0, z: 0, h: 0 }; // where the animal was when the camera last moved with it
let ride = false; // a chosen view also turns with the animal
function jump(v: View) { aim(camera, v, animals[0].walker, orbit.target); from = { ...animals[0].walker }; ride = true; }
function follow() {
  const w = animals[0].walker, d = new V3(w.x - from.x, 0, w.z - from.z); camera.position.add(d); orbit.target.add(d);
  if (ride) { const o = new V3(w.x, 0, w.z); for (const p of [camera.position, orbit.target]) p.sub(o).applyAxisAngle(UP, w.h - from.h).add(o); }
  from = { x: w.x, z: w.z, h: w.h }; orbit.update();
}
function light(x: number, z: number) { sun.target.position.set(x, 0.8, z); sun.position.set(x - 9, 18, z + 11); ground.position.set(Math.round(x), 0, Math.round(z)); }


let move = MOVES.Walk ? 'Walk' : 'Stop', time = 1; // the Tanystropheus only stands
function command(a: Animal): Command {
  const c = { ...MOVES[move] }, l = a.look, t = a.walker.time, still = c.speed === 0;
  if (t > l.next) { l.yaw = (Math.random() * 2 - 1) * (still ? 1 : 1 / 3) * K.look.yaw; l.pitch = (Math.random() * 2 - 1) * (still ? 1 : 0.3) * K.look.pitch; l.jaw = still && Math.random() < 0.35 ? K.look.jaw : 0; l.next = t + (l.jaw ? 1.3 : 3.5 + Math.random() * 4); }
  if (move === 'Walk' && t > 22 && animals.length === 1) c.turn = K.circle; // a wide circle, so it never leaves
  return { ...c, lookYaw: l.yaw, lookPitch: l.pitch, jaw: l.jaw };
}
function herd(n: number) {
  while (animals.length > n) scene.remove(animals.pop()!.root);
  while (animals.length < n) {
    const i = animals.length, a = make(i + 1), lead = animals[0]?.walker, warm = Math.random() * 240 + 60; // out of step with each other
    if (lead) { const s = i + (i > 11 ? 1 : 0) - 1, h = lead.h; const k = s >= 12 ? s - 1 : s, x = ((k % 5) - 2) * K.gap[0] - (warm / 60 - 0.9) * MOVES[move].speed, z = (Math.floor(k / 5) - 2) * K.gap[1]; a.walker.place(lead.x + x * Math.cos(h) + z * Math.sin(h), lead.z - x * Math.sin(h) + z * Math.cos(h), h); for (let q = warm; q > 0; q--) a.walker.step(1 / 60, MOVES[move]); }
    animals.push(a);
  }
  spread(n > 1 ? 30 : 6.5, n > 1 ? 4096 : 2048);
}

const times: number[] = []; let last = 0, shown = 0; const ball = new THREE.Sphere(new V3(), K.radius), cone = new THREE.Frustum();
function advance(dt: number) {
  cone.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  for (const a of animals) { if (dt > 0) a.walker.step(dt, command(a)); ball.center.set(a.walker.x, 1.2, a.walker.z); a.root.visible = cone.intersectsSphere(ball); if (a.root.visible) pose(a); }
}
function frame(now: number) {
  const ms = Math.min(250, now - last); last = now; advance((ms / 1000) * time); follow(); light(animals[0].walker.x, animals[0].walker.z); renderer.render(scene, camera);
  times.push(ms); if (times.length > 120) times.shift();
  if (now - shown > 400) { shown = now; const avg = times.reduce((a, b) => a + b, 0) / times.length; $('stats').textContent = `${Math.round(1000 / avg)} frames a second · average ${avg.toFixed(1)} ms, worst ${Math.max(...times).toFixed(1)} ms · ${(renderer.info.render.triangles / 1000).toFixed(0)}k triangles drawn`; }
}
function size() { renderer.setPixelRatio(Math.min(2, devicePixelRatio)); const h = innerHeight - $('panel').offsetHeight; renderer.setSize(innerWidth, h); camera.aspect = innerWidth / h; camera.updateProjectionMatrix(); }
addEventListener('resize', size); size();

function row(id: string, names: string[], on: string, pick: (n: string) => void) {
  const press = (n: string) => $(id).querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.textContent === n)));
  for (const n of names) { const b = document.createElement('button'); b.type = 'button'; b.textContent = n; b.onclick = () => { press(n); pick(n); }; $(id).append(b); } press(on); return press;
}
row('kind', Object.values(KINDS).map((k) => k.title), K.title, (n) => { location.search = `?animal=${n.toLowerCase()}`; });
row('move', Object.keys(MOVES), 'Walk', (n) => { move = n; for (const a of animals) a.look.next = 0; });
const CAMS: Record<string, View> = { Behind: VIEWS.rear, Hips: VIEWS.hips, Side: VIEWS.side, Front: VIEWS.front, Above: VIEWS.top, Head: VIEWS.head, ...(VIEWS.shoulders && { Shoulders: VIEWS.shoulders }) };
const pressCam = row('camera', Object.keys(CAMS), '', (n) => jump(CAMS[n])); orbit.addEventListener('start', () => { ride = false; pressCam(''); });
row('time', ['1x', '0.25x', 'Pause'], '1x', (n) => { time = n === '1x' ? 1 : n === 'Pause' ? 0 : 0.25; });
row('animals', ['1', '25'], '1', (n) => { herd(+n); if (n === '25') { ride = false; pressCam(''); camera.position.sub(orbit.target).setLength(32).setY(9).add(orbit.target); } });
row('options', ['On', 'Off'], 'On', (n) => { soil.map = n === 'On' ? grid : null; soil.needsUpdate = true; });
size(); // the controls are in place now, and the picture sits above them
ready.catch((e: unknown) => { $('stats').textContent = `Could not load the model: ${String(e)}`; });

// ---- repeatable pictures: the same run every time, at exactly 60 steps a second
/** What the pictured animal does besides standing or walking, by the second. */
let doing: ((t: number) => Act) | undefined;
async function run(name: string, start: number, every: number, count: number, px: number, each: (a: Animal, i: number, shoot: (v: string) => HTMLCanvasElement) => void | Promise<void>) {
  await ready; renderer.setAnimationLoop(null); for (const a of animals) a.root.visible = false; if (animals.length > 1) spread(6.5, 2048);
  const a = make(1), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 160); renderer.setPixelRatio(1); renderer.setSize(px, px, false); let n = 0;
  const shoot = (v: string) => { aim(cam, VIEWS[v], a.walker); if (v === 'top') { cam.up.set(0, 0, -1).applyAxisAngle(UP, a.walker.h); aim(cam, VIEWS[v], a.walker); cam.up.copy(UP); } light(a.walker.x, a.walker.z); renderer.render(scene, cam); return renderer.domElement; };
  for (let i = 0; i < count; i++) { for (const to = Math.round((start + i * every) * 60); n < to; n++) a.walker.step(1 / 60, { ...CASES[name](n / 60), act: doing?.(n / 60) }); if (name !== 'bind') pose(a); await each(a, i, shoot); }
  scene.remove(a.root); size(); if (animals.length > 1) spread(30, 4096); last = performance.now(); renderer.setAnimationLoop(frame);
}
const valley = {
  ready, save, do(f?: (t: number) => Act) { doing = f; },
  async strip(o: { name: string; views: string[]; from: number; step: number; count: number; size: number }) {
    const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = o.count * o.size; c.height = o.views.length * o.size;
    await run(o.name, o.from, o.step, o.count, o.size, (_, i, shoot) => o.views.forEach((v, r) => g.drawImage(shoot(v), i * o.size, r * o.size))); return c;
  },
  async frames(o: { name: string; views: string[]; from: number; seconds: number; fps: number; size: number; folder: string }) {
    const c = document.createElement('canvas'), g = c.getContext('2d')!, cols = o.views.length > 2 ? 2 : o.views.length; c.width = cols * o.size; c.height = Math.ceil(o.views.length / cols) * o.size;
    await run(o.name, o.from, 1 / o.fps, Math.round(o.seconds * o.fps), o.size, async (_, i, shoot) => { o.views.forEach((v, k) => g.drawImage(shoot(v), (k % cols) * o.size, Math.floor(k / cols) * o.size)); await save(c, `${o.folder}/${String(i).padStart(4, '0')}.jpg`); });
  },
  /** The small picture the app shows of this animal (src/valley/stills): three-quarter view on plain warm grey, filling the frame. */
  async still(o: { name?: string; t?: number; dir?: [number, number, number]; w?: number; h?: number; path: string }) {
    await ready; renderer.setAnimationLoop(null); for (const a of animals) a.root.visible = false; const w = o.w ?? 600, h = o.h ?? 400, a = make(1), cam = new THREE.PerspectiveCamera(24, w / h, 0.1, 160), back = '#d8d2c5';
    for (let n = 0; n < (o.t ?? 6) * 60; n++) a.walker.step(1 / 60, CASES[o.name ?? 'walk'](n / 60)); pose(a); a.root.updateMatrixWorld(true);
    scene.background = new THREE.Color(back); const fog = scene.fog; scene.fog = null; const air = K.sea || kind === 'pteranodon' || kind === 'rhamphorhynchus', shade = new THREE.ShadowMaterial({ opacity: 0.28 }); ground.material = shade as unknown as typeof soil; ground.visible = !air; light(a.walker.x, a.walker.z);
    const spots: THREE.Vector3[] = []; a.root.traverse((m) => { const s = m as THREE.SkinnedMesh; if (s.isSkinnedMesh) for (let i = 0; i < s.geometry.attributes.position.count; i += 7) spots.push(s.getVertexPosition(i, new V3()).applyMatrix4(s.matrixWorld)); });
    const dir = new V3(...(o.dir ?? [0.75, 0.22, 1])).normalize().applyAxisAngle(UP, a.walker.h), mid = new THREE.Box3().setFromPoints(spots).getCenter(new V3());
    for (let k = 0, far = 30; k < 12; k++) { cam.position.copy(mid).addScaledVector(dir, far); cam.lookAt(mid); cam.updateMatrixWorld(); const b = new THREE.Box2(); for (const p of spots) { const q = p.clone().project(cam); b.expandByPoint(new THREE.Vector2(q.x, q.y)); } const c = b.getCenter(new THREE.Vector2()), size = b.getSize(new THREE.Vector2()), half = Math.tan((12 * Math.PI) / 180) * far; mid.addScaledVector(new V3(1, 0, 0).applyQuaternion(cam.quaternion), c.x * half * cam.aspect).addScaledVector(new V3(0, 1, 0).applyQuaternion(cam.quaternion), c.y * half); far *= Math.max(size.x, size.y) / 1.76; }
    const reach = cam.position.distanceTo(mid); cam.position.copy(mid).addScaledVector(dir, reach); renderer.setPixelRatio(2); renderer.setSize(w, h, false); renderer.render(scene, cam);
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(renderer.domElement, 0, 0, w, h);
    ground.material = soil; ground.visible = true; scene.fog = fog; scene.background = new THREE.Color(PAPER); scene.remove(a.root); size(); renderer.setAnimationLoop(frame);
    await new Promise<void>((ok, no) => c.toBlob((b) => fetch(`http://127.0.0.1:5198/${o.path}`, { method: 'POST', body: b!.slice(0, b!.size, 'text/plain') }).then(() => ok(), no), 'image/webp', 0.86));
  },
  /** Time whole frames, waiting for the graphics chip to finish each one. */
  async perf(n: number, seconds = 3) {
    await ready; renderer.setAnimationLoop(null); herd(n); if (n > 1) for (let d = 30; d < 80; d += 2) { ride = false; camera.position.sub(orbit.target).setLength(d).setY(d * 0.3).add(orbit.target); camera.lookAt(orbit.target); camera.updateMatrixWorld(); advance(0); if (animals.every((a) => a.root.visible)) break; } // back off until every animal is in view
    const gl = renderer.getContext(), px = new Uint8Array(4), all: number[] = [], cpu: number[] = [], end = performance.now() + seconds * 1000;
    while (performance.now() < end) { const t = performance.now(); advance(1 / 60); follow(); light(animals[0].walker.x, animals[0].walker.z); renderer.render(scene, camera); cpu.push(performance.now() - t); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); all.push(performance.now() - t); if (all.length % 10 === 0) await new Promise((r) => setTimeout(r)); }
    last = performance.now(); renderer.setAnimationLoop(frame); all.splice(0, 5); all.sort((a, b) => a - b); const mean = (a: number[]) => +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2);
    return { animals: n, seen: animals.filter((a) => a.root.visible).length, avgMs: mean(all), p95Ms: +all[Math.floor(all.length * 0.95)].toFixed(2), cpuMs: mean(cpu), triangles: renderer.info.render.triangles, calls: renderer.info.render.calls, size: `${renderer.domElement.width}x${renderer.domElement.height}` };
  },
};
declare global { interface Window { valley: typeof valley } }
window.valley = valley;
