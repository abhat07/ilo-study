// Test page for the walking animals (art/valley/viewer/index.html, ?animal=triceratops). Not part of the app: nothing in src/ imports it.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import type { Command, Joint, Mover } from './motion';
import { Walker } from './walk';
import { Walker4 } from './walk4';

/** [look at (from the animal, facing +x), direction to the camera, distance, degrees of view] */
type View = [[number, number, number], [number, number, number], number, number];
/** Everything the page needs to know about one animal. */
interface Kind { title: string; file: string; make: (j: Joint[], seed: number) => Mover; views: Record<string, View>; moves: Record<string, Command>; cases: Record<string, (t: number) => Command>; look: { yaw: number; pitch: number; jaw: number }; circle: number; radius: number; gap: [number, number] }
const KINDS: Record<string, Kind> = {
  baryonyx: {
    title: 'Baryonyx', file: new URL('../../art/valley/baryonyx/baryonyx-walk.glb', import.meta.url).href, make: (j, seed) => new Walker(j, seed), look: { yaw: 0.75, pitch: 0.2, jaw: 0.3 }, circle: 0.1, radius: 5.5, gap: [12, 6],
    views: {
  rear: [[0, 1.25, 0], [-1, 0.06, 0], 9, 24], rq: [[-0.3, 1.25, 0], [-1, 0.2, 0.8], 13, 32], side: [[-0.65, 1.25, 0], [0, 0.04, 1], 17, 32], front: [[0.8, 1.3, 0], [1, 0.03, 0], 11, 24],
  fq: [[0.6, 1.3, 0], [1, 0.12, 0.8], 12, 26], top: [[-0.4, 1, 0], [0, 1, 0.001], 17, 33], head: [[2.95, 2.15, 0], [0.5, 0.05, 1], 4, 22], feet: [[0.1, 0.4, 0], [0.15, 0.12, 1], 6, 22], hips: [[-0.2, 1.2, 0], [-1, 0.04, 0.35], 6.5, 24],
    },
    moves: { Walk: { speed: 1.3, turn: 0 }, 'Slow walk': { speed: 0.6, turn: 0 }, 'Turn left': { speed: 1.1, turn: 0.35 }, 'Turn right': { speed: 1.1, turn: -0.35 }, Stop: { speed: 0, turn: 0 } },
    cases: {
  walk: () => MOVES.Walk, slow: () => MOVES['Slow walk'], turn: (t) => ({ speed: 1.1, turn: t < 6 ? 0.35 : -0.35 }), spot: () => ({ speed: 0, turn: 0.4 }), idle: () => MOVES.Stop, bind: () => MOVES.Stop,
  stop: (t) => ({ speed: t < 5 ? 1.3 : t < 9.5 ? 0 : 1.3, turn: 0 }), look: (t) => ({ speed: 0, turn: 0, lookYaw: Math.sin(t) * 0.8, lookPitch: Math.sin(t * 0.7) * 0.2, jaw: t % 4 > 3 ? 0.35 : 0 }),
    },
  },
  triceratops: {
    title: 'Triceratops', file: new URL('../../art/valley/triceratops/triceratops-walk.glb', import.meta.url).href, make: (j, seed) => new Walker4(j, seed), look: { yaw: 0.6, pitch: 0.24, jaw: 0.14 }, circle: 0.07, radius: 5.5, gap: [11, 6],
    views: {
      rear: [[0.2, 1.5, 0], [-1, 0.08, 0], 11, 24], rq: [[0.7, 1.4, 0], [-1, 0.2, 0.8], 14, 32], side: [[1.1, 1.5, 0], [0, 0.04, 1], 17, 30], front: [[2, 1.6, 0], [1, 0.04, 0], 12, 24],
      fq: [[1.6, 1.4, 0], [1, 0.12, 0.8], 14, 30], top: [[1.1, 1, 0], [0, 1, 0.001], 17, 33], high: [[1, 1.2, 0], [0.7, 0.75, 1], 18, 27], head: [[3.5, 1.95, 0], [0.6, 0.06, 1], 6, 26], feet: [[1.1, 0.45, 0], [0.15, 0.10, 1], 8, 24], hips: [[0, 1.4, 0], [-1, 0.04, 0.35], 7.5, 26], shoulders: [[1.9, 1.4, 0], [1, 0.03, 0.75], 8, 26],
      mouth: [[4.15, 1.55, 0], [0.55, 0.02, 1], 2.4, 24], eye: [[3.72, 2.05, 0.2], [0.45, 0.08, 1], 1.5, 22], hand: [[2, 0.4, 0.45], [0.7, 0.12, 1], 4.2, 24], foot: [[0.15, 0.4, 0.42], [0.6, 0.12, 1], 4.2, 24], chest: [[2.1, 1.3, 0], [1, 0.0, 0.12], 7, 26], rump: [[-0.2, 1.4, 0], [-1, 0.06, -0.1], 7, 26],
    },
    moves: { Walk: { speed: 1, turn: 0 }, 'Slow walk': { speed: 0.5, turn: 0 }, 'Turn left': { speed: 0.9, turn: 0.18 }, 'Turn right': { speed: 0.9, turn: -0.18 }, Stop: { speed: 0, turn: 0 } },
    cases: {
      walk: () => ({ speed: 1, turn: 0 }), slow: () => ({ speed: 0.5, turn: 0 }), turn: (t) => ({ speed: 0.9, turn: t < 8 ? 0.18 : -0.18 }), spot: (t) => ({ speed: 0, turn: t < 9 ? 0.2 : 0 }), idle: () => ({ speed: 0, turn: 0 }), bind: () => ({ speed: 0, turn: 0 }),
      stop: (t) => ({ speed: t < 5 ? 1 : t < 10.5 ? 0 : 1, turn: 0 }), look: (t) => ({ speed: 0, turn: 0, lookYaw: Math.sin(t) * 0.55, lookPitch: Math.sin(t * 0.7) * 0.25, jaw: t % 4 > 3 ? 0.18 : 0 }),
    },
  },
};
const kind = new URLSearchParams(location.search).get('animal') ?? 'baryonyx', K = KINDS[kind] ?? KINDS.baryonyx, VIEWS = K.views, MOVES = K.moves, CASES = K.cases;
document.title = `${K.title} walking`;

const V3 = THREE.Vector3, UP = new V3(0, 1, 0), PAPER = '#a9a59d';
const $ = (id: string) => document.getElementById(id)!;

// the approved pictures used Blender's "AgX, medium high contrast"; three.js only has plain AgX, so add the contrast after it
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',
  'vec3 CustomToneMapping( vec3 color ) { color = AgXToneMapping( color ); color = pow( max( color, 0. ), vec3( 1.32 ) ) * 1.18; return clamp( mix( vec3( dot( color, vec3( .2126, .7152, .0722 ) ) ), color, 1.12 ), 0., 1. ); }');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.toneMapping = THREE.CustomToneMapping; renderer.toneMappingExposure = 1.3; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.domElement.setAttribute('aria-label', document.title); document.body.prepend(renderer.domElement);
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

interface Animal { root: THREE.Object3D; bones: THREE.Bone[]; walker: Mover; look: { yaw: number; pitch: number; jaw: number; next: number } }
let model: THREE.Object3D, joints: Joint[] = [], animals: Animal[] = [];
const skins = (o: THREE.Object3D) => { const r: THREE.SkinnedMesh[] = []; o.traverse((m) => { if ((m as THREE.SkinnedMesh).isSkinnedMesh) r.push(m as THREE.SkinnedMesh); }); return r; };
function make(seed: number): Animal { const root = clone(model); scene.add(root); return { root, bones: skins(root)[0].skeleton.bones, walker: K.make(joints, seed), look: { yaw: 0, pitch: 0, jaw: 0, next: 3 } }; }
function pose(a: Animal) {
  const w = a.walker; a.bones.forEach((b, i) => { b.quaternion.fromArray(w.q[i]); b.position.fromArray(w.t[i]); b.scale.fromArray(w.s[i]); });
  a.root.position.set(w.x, 0, w.z); a.root.rotation.y = w.h;
}

const ready = new GLTFLoader().loadAsync(K.file).then((g) => {
  model = g.scene; model.updateMatrixWorld(true);
  const parts = skins(model), bones = parts[0].skeleton.bones;
  for (const m of parts) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; for (const t of Object.values(m.material)) if (t instanceof THREE.Texture) t.anisotropy = 8; }
  joints = bones.map((b) => ({ name: b.name, parent: bones.indexOf(b.parent as THREE.Bone), pos: b.getWorldPosition(new V3()).toArray() }));
  herd(1); for (let i = 0; i < 240; i++) animals[0].walker.step(1 / 60, MOVES.Walk); // already walking when the page opens
  jump(VIEWS.rq); renderer.setAnimationLoop(frame);
});

function aim(cam: THREE.PerspectiveCamera, [at, dir, far, fov]: View, w: Mover, target = new V3()) {
  target.fromArray(at).applyAxisAngle(UP, w.h).add(new V3(w.x, 0, w.z)); cam.position.fromArray(dir).normalize().multiplyScalar(far).applyAxisAngle(UP, w.h).add(target); cam.fov = fov; cam.updateProjectionMatrix(); cam.lookAt(target);
}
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


let move = 'Walk', time = 1;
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
async function run(name: string, start: number, every: number, count: number, px: number, each: (a: Animal, i: number, shoot: (v: string) => HTMLCanvasElement) => void | Promise<void>) {
  await ready; renderer.setAnimationLoop(null); for (const a of animals) a.root.visible = false; if (animals.length > 1) spread(6.5, 2048);
  const a = make(1), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 160); renderer.setPixelRatio(1); renderer.setSize(px, px, false); let n = 0;
  const shoot = (v: string) => { aim(cam, VIEWS[v], a.walker); if (v === 'top') { cam.up.set(0, 0, -1).applyAxisAngle(UP, a.walker.h); aim(cam, VIEWS[v], a.walker); cam.up.copy(UP); } light(a.walker.x, a.walker.z); renderer.render(scene, cam); return renderer.domElement; };
  for (let i = 0; i < count; i++) { for (const to = Math.round((start + i * every) * 60); n < to; n++) a.walker.step(1 / 60, CASES[name](n / 60)); if (name !== 'bind') pose(a); await each(a, i, shoot); }
  scene.remove(a.root); size(); if (animals.length > 1) spread(30, 4096); last = performance.now(); renderer.setAnimationLoop(frame);
}
const save = (c: HTMLCanvasElement, path: string) => new Promise<void>((ok, no) => c.toBlob((b) => fetch(`http://127.0.0.1:5198/${path}`, { method: 'POST', body: b!.slice(0, b!.size, 'text/plain') }).then(() => ok(), no), 'image/jpeg', 0.9));
const valley = {
  ready, save,
  async strip(o: { name: string; views: string[]; from: number; step: number; count: number; size: number }) {
    const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = o.count * o.size; c.height = o.views.length * o.size;
    await run(o.name, o.from, o.step, o.count, o.size, (_, i, shoot) => o.views.forEach((v, r) => g.drawImage(shoot(v), i * o.size, r * o.size))); return c;
  },
  async frames(o: { name: string; views: string[]; from: number; seconds: number; fps: number; size: number; folder: string }) {
    const c = document.createElement('canvas'), g = c.getContext('2d')!, cols = o.views.length > 2 ? 2 : o.views.length; c.width = cols * o.size; c.height = Math.ceil(o.views.length / cols) * o.size;
    await run(o.name, o.from, 1 / o.fps, Math.round(o.seconds * o.fps), o.size, async (_, i, shoot) => { o.views.forEach((v, k) => g.drawImage(shoot(v), (k % cols) * o.size, Math.floor(k / cols) * o.size)); await save(c, `${o.folder}/${String(i).padStart(4, '0')}.jpg`); });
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
