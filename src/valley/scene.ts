// The whole valley with the animals it is given. Opened by the app (ui/ValleyPage.tsx) and by the test page (bench.ts), and closed again completely through `signal`.
import * as THREE from 'three';
import { flatOn, type Mover, type V } from './motion';
import { copy, KINDS, load, open, painter, pose, skins, type Body, type Model } from './animals';
import { CloudBanks } from './banks';
import { Falls } from './falls';
import { Fireflies } from './fireflies';
import { Shoals } from './shoals';
import { Small } from './small';
import { Gaze, type Seen } from './gaze';
import { Herd, type Home, type Member } from './herd';
import { Flyer } from './fly';
import { Flora, giving, leafy, parting, sight, wind } from './flora';
import { Contact, ground, groundMaterial, River } from './land';
import { Litter } from './litter';
import { Low, shared } from './low';
import { drawn, landNumbers, packPlants, unpackPlants, type Land } from './layout';
import { LANDMARKS, plants, fallen, reefStones, STANDINS, STOPS, usePlants } from './world';
export { homesFor } from './herd';
export { strolled } from './world';
import { hold, shrink, steps, SWAP, worn } from './pictures';
import { Sky } from './sky';
import { Splashes } from './splash';
import { Stander } from './stand';
import { boulders, nests, rockMaterial } from './stones';
import { forest } from './woods';
import { Walker4 } from './walk4';
import { Falling } from './weather';

const V3 = THREE.Vector3;
const farFile = (kind: string) => new URL(`../../art/valley/pack/${kind}-far.glb`, import.meta.url).href;
/** One part of the layout from a worker; worked out here instead if the browser can't start one. */
function layoutPart(job: 'land', signal: AbortSignal): Promise<Land>; function layoutPart(job: 'plants', signal: AbortSignal): Promise<Float64Array>;
async function layoutPart(job: 'land' | 'plants', signal: AbortSignal): Promise<Land | Float64Array> {
  try {
    return await new Promise((done, no) => {
      const w = new Worker(new URL('./layout.worker.ts', import.meta.url), { type: 'module' }); w.postMessage(job);
      w.onmessage = (e) => done(e.data); w.onerror = (e) => { w.terminate(); no(new Error(e.message || 'The layout worker did not start')); };
      signal.addEventListener('abort', () => { w.terminate(); no(signal.reason); }, { once: true });
    });
  } catch (e) { signal.throwIfAborted(); console.warn(e); return job === 'land' ? landNumbers() : packPlants(); }
}
export type Animal = Member & { body: Body; full: THREE.SkinnedMesh[]; light: THREE.SkinnedMesh[]; small: THREE.Material[] };
export interface Options {
  /** Closes the valley: stops drawing, takes every listener off and gives the graphics memory back. Works while it is still opening too. */
  signal: AbortSignal;
  night?: boolean;
  /** 0 clear, 1 cloud, 2 rain, 3 ash. */
  weather?: number;
  aurora?: boolean; meteors?: boolean;
  /** No movement: the animals stand and the camera jumps instead of gliding. */
  still?: boolean;
  onTarget?: (t?: Seen) => void;
  /** The browser took the graphics chip away. */
  onLost?: () => void;
}
export type Valley = Awaited<ReturnType<typeof openValley>>;

/** `homes`: who lives here, from `homesFor` in herd.ts. */
export async function openValley(host: HTMLElement, homes: Home[], { signal, night = false, weather = 0, aurora = false, meteors = false, still = false, onTarget, onLost }: Options) {
  /** Lets the page draw and answer clicks between heavy steps, and stops here if the valley has been closed meanwhile. */
  const breath = async () => { await new Promise((r) => setTimeout(r)); signal.throwIfAborted(); };
  signal.throwIfAborted();
  const renderer = painter('The valley. Move the mouse to look round. W, A, S and D move, scroll goes nearer, and a click on an animal follows it.', host), scene = new THREE.Scene(), el = renderer.domElement;
  const HIDE = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); // draws nothing but still casts a shadow. One per opening: a material keeps hold of every renderer that drew it, so a shared one kept each closed valley in memory
  const models: Record<string, Model> = {}, lights: Record<string, THREE.BufferGeometry[]> = {}, /** Per kind: the light copies' materials, the full pictures, and the steps that send those. */ smalls: Record<string, THREE.Material[]> = {}, fulls: Record<string, THREE.Texture[]> = {}, sends: Record<string, (() => void)[]> = {}, coming = new Map<string, Promise<void>>();
  /** On closing: a kind's decoded pictures, over 2 GB of ordinary memory for all of them, which the browser is slow to take back by itself. */
  const letGo = (kind: string) => { for (const t of [...fulls[kind], ...smalls[kind].flatMap(worn)]) (t.image as Partial<ImageBitmap>).close?.(); };
  signal.addEventListener('abort', () => {
    renderer.setAnimationLoop(null); scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); for (const x of m.material ? [m.material, m.userData.plain ?? [], m.userData.soft ?? []].flat() as THREE.Material[] : []) { /* a plant's other material too, worn or not */ for (const t of Object.values(x)) if (t instanceof THREE.Texture) t.dispose(); x.dispose(); } });
    for (const m of Object.values(smalls).flat()) { for (const t of worn(m)) t.dispose(); m.dispose(); } // those whose light copy wears HIDE aren't in the scene
    renderer.dispose(); renderer.forceContextLoss(); el.remove();
    for (const k of Object.keys(fulls)) letGo(k);
  }, { once: true });
  el.addEventListener('webglcontextlost', () => { if (!signal.aborted) onLost?.(); });
  const opening = performance.now(), landed = layoutPart('land', signal), grown = layoutPart('plants', signal); landed.catch(() => {}); grown.catch(() => {}); // both awaited below
  /** Loads a kind once. One that can't be fetched (offline, never seen here before) is left out and tried again next time, so the others still come. */
  const fetchKind = (kind: string) => {
    if (!coming.has(kind)) coming.set(kind, Promise.all([load(KINDS[kind]).then(async (m) => { const skin = skins(m.scene).map((p) => p.material as THREE.MeshStandardMaterial); return { m, small: await shrink(skin), full: skin.flatMap(worn) }; }), open(farFile(kind))]).then(([{ m, small, full }, far]) => { lights[kind] = []; far.traverse((o) => { if ((o as THREE.Mesh).isMesh) lights[kind].push((o as THREE.Mesh).geometry); }); smalls[kind] = small; fulls[kind] = full; sends[kind] = full.flatMap((t) => steps(renderer, t)); models[kind] = m; if (signal.aborted) letGo(kind); }, (e: unknown) => { coming.delete(kind); console.warn(e); }));
    return coming.get(kind)!;
  };
  for (const h of homes) void fetchKind(h.kind);
  const sky = new Sky(renderer, scene), sun = sky.light;
  const manager = new THREE.LoadingManager(), pictures = new Promise<void>((done, no) => { manager.onLoad = done; manager.onError = (url) => no(new Error(`Could not load ${url}`)); }); pictures.catch(() => {}); // awaited below
  const pic = (name: string, colour = true, done?: () => void) => { const t = new THREE.TextureLoader(manager).load(new URL(`../../art/valley/scene/${name}.webp`, import.meta.url).href, done); t.anisotropy = 8; if (colour) t.colorSpace = THREE.SRGBColorSpace; return t; };
  const land = new THREE.Group(), soil = groundMaterial(pic);
  const numbers = await landed; signal.throwIfAborted(); for (const g of ground(numbers)) { const m = new THREE.Mesh(g, soil(g.userData.sort)); m.receiveShadow = true; m.renderOrder = 1; /* after plants and animals: ground they hide costs nothing */ land.add(m); } scene.add(land);
  const laid = performance.now(); await breath();
  const river = new River(pic, sky, numbers), rocks = rockMaterial(pic); const reef = boulders(rocks, reefStones()), shoals = new Shoals(); scene.add(river.mesh, boulders(rocks), boulders(rocks, fallen()), reef, shoals.group, nests(soil())); await breath();
  const bark = pic('bark-colour'), grain = pic('bark-normal', false); for (const t of [bark, grain]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  let leafC!: THREE.Texture; const leaves = new Promise<void>((done) => { leafC = pic('leaf-colour', true, done); }), leafN = pic('leaf-normal', false);
  usePlants(unpackPlants(await grown)); signal.throwIfAborted(); await breath();
  const dressed = (relief: boolean, soft: boolean, gives = false) => { const part = (m: THREE.MeshStandardMaterial) => (soft ? parting(m, relief) : m); return {
    leaf: part(leafy(new THREE.MeshStandardMaterial({ color: new THREE.Color(1.3, 1.42, 1.0), map: leafC, normalMap: relief ? leafN : null, vertexColors: true, roughness: 0.72, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide }), 0.5, gives ? { press: shared.press, pressAt: shared.pressAt } : undefined)),
    wood: part(new THREE.MeshStandardMaterial({ color: new THREE.Color(0.72, 0.66, 0.6), map: bark, normalMap: relief ? grain : null, normalScale: new THREE.Vector2(1.3, 1.3), vertexColors: true, roughness: 0.92 })),
  }; }, surface = drawn(numbers.pos), flora = new Flora(dressed, surface), woods = forest(numbers.woods, dressed(false, false)); scene.add(woods);
  const litter = new Litter(new THREE.MeshStandardMaterial({ map: leafC, normalMap: leafN, vertexColors: true, roughness: 0.9, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide }), new THREE.MeshStandardMaterial({ color: new THREE.Color(0.72, 0.66, 0.6), map: bark, normalMap: grain, vertexColors: true, roughness: 0.95 }));
  const stone = pic('rock-colour'); stone.wrapS = stone.wrapT = THREE.RepeatWrapping; await Promise.race([leaves, pictures.then(() => leaves)]); signal.throwIfAborted(); const low = new Low(numbers.bed, surface, leafC, stone, renderer); signal.addEventListener('abort', () => low.dispose(), { once: true });
  const planted = performance.now(), flies = new Fireflies(), falls = new Falls(), banks = new CloudBanks(), contact = new Contact(400), splashes = new Splashes(), falling = new Falling(), small = new Small(), ahead = new V3();
  scene.add(falls.group, banks.mesh, flora.group, litter.group, low.group, flies.points, contact.mesh, splashes.group, falling.mesh, small.group); await breath();

  let herd = new Herd(0, () => { throw new Error('nobody'); }, []), animals: Animal[] = [];
  /** Puts these animals in the valley, each at the start of its route; whoever was there leaves. */
  async function show(next: Home[]) {
    homes = next; low.press.clear(); await Promise.all(next.map((p) => fetchKind(p.kind))); signal.throwIfAborted(); if (homes === next) settle();
  }
  function settle() {
    const here = homes.filter((h) => models[h.kind]); gaze.look(); for (const a of animals) { scene.remove(a.body.root); a.full[0].skeleton.dispose(); } const made: Body[] = [];
    herd = new Herd(here.length, (kind, seed) => { const b = copy(models[kind], seed); made.push(b); scene.add(b.root); return b.walker; }, here); herd.green = plants(); animals = herd.members.map((m, i) => {
      const full = skins(made[i].root), light = full.map((f, k) => { const l = new THREE.SkinnedMesh(lights[m.kind][k], smalls[m.kind][k]); l.bind(f.skeleton, f.bindMatrix); l.frustumCulled = false; l.receiveShadow = l.castShadow = true; f.castShadow = false; f.parent!.add(l); return l; }); // the light copy also casts the full one's shadow
      return Object.assign(m, { body: made[i], full, light, small: smalls[m.kind] });
    });
  }
  const gaze = new Gaze(el, () => animals, signal), camera = gaze.camera; gaze.onTarget = (t) => onTarget?.(t);

  function light() { // the shadow picture covers what the camera sees near the ground, and moves in whole steps so edges don't crawl
    const reach = gaze.target ? 26 : Math.min(75, 18 + camera.position.y * 1.25), dir = new V3(); camera.getWorldDirection(dir); const t = Math.min(reach * 1.4, camera.position.y / Math.max(0.12, -dir.y)), c = camera.position.clone().addScaledVector(dir, t); c.y = 0;
    const cam = sun.shadow.camera, r = Math.round(reach / 4) * 4; if (cam.right !== r) { cam.left = cam.bottom = -r; cam.right = cam.top = r; cam.near = 1; cam.far = 240; cam.updateProjectionMatrix(); }
    sun.target.position.copy(c); sun.position.copy(sky.towards).multiplyScalar(110).add(c); const look = new THREE.Matrix4().lookAt(sun.position, c, sun.up), back = look.clone().invert(), p = c.applyMatrix4(back), texel = (2 * r) / 4096; p.x = Math.round(p.x / texel) * texel; p.y = Math.round(p.y / texel) * texel; p.applyMatrix4(look); sun.target.position.copy(p); sun.position.copy(sky.towards).multiplyScalar(110).add(p);
  }
  const beasts = () => animals.map((a) => ({ kind: a.kind, y: a.y, shade: KINDS[a.kind].shade, walker: a.walker }));
  const ball = new THREE.Sphere(new V3(), 9), cone = new THREE.Frustum(); // 9 m: a shadow falls into the picture before its animal does
  /** How the shade under an animal on a slope lies; on flat ground nothing changes. `f`: metres ahead of the hips. */
  const lie = (w: Mover, f: number, at?: V) => (w.base ? { y: w.base + 2 * w.bed[2] * f, q: w.bed } : w instanceof Stander || w instanceof Flyer ? w.lie(f, at) : undefined);
  function advance(dt: number) {
    if (still) { gaze.step(10, dt); sky.step(10, camera.position); dt = 0; } else gaze.step(dt); // ten seconds: every glide is over at once
    herd.watch(gaze.target as Animal | undefined); herd.night = sky.night; herd.drama.place = gaze.target ? (gaze.target as Animal).walker : gaze.aim; if (dt > 0) herd.step(dt); cone.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const a of animals) { const s = STANDINS[a.kind]; ball.radius = s ? Math.max(9, s.front, s.back) : 9; ball.center.set(a.walker.x, 1.2 + a.y + a.walker.base + a.walker.air, a.walker.z); a.body.root.visible = cone.intersectsSphere(ball); if (!a.body.root.visible) continue; pose(a.body); a.body.root.position.y = a.y + a.walker.base + a.walker.air; splashes.watch(a, dt); }
    low.press.step(dt, beasts(), camera.position, camera.getWorldDirection(ahead)); contact.start(); for (const a of animals) if (a.body.root.visible) {
      const w = a.walker; if (a.y && !(w instanceof Flyer && w.fold === 1) || w.act.float > 0.5) continue; const [f, long, wide, sole, across] = KINDS[a.kind].shade, rest = a.y || w.air > 0.1 ? 1 : 1 - low.press.share(w.x, w.z); /* at River bend the ground wears this shade itself */ if (rest < 0.01) continue; contact.put(w.x + Math.cos(w.h) * f, w.z - Math.sin(w.h) * f, w.h, long, wide, 0.42 * rest, lie(w, f));
      for (const [i, t] of (w as unknown as { feet: { ball: V; y?: number; gx?: number; gz?: number; yaw: number; swing: boolean; u: number; age: number }[] }).feet.entries()) { const up = w.air > 0.03 || (i % 2 && w instanceof Walker4 && w.reared > 0.5) ? 0 : t.swing ? 1 - t.u * 6 : Math.min(1, t.age * 9); if (up > 0) contact.put(t.ball[0], t.ball[2], t.yaw, sole, across, 0.62 * rest * up, w.land && t.y !== undefined && w.base ? { y: t.y, q: flatOn(t.gx ?? 0, t.gz ?? 0, t.yaw) } : lie(w, 0, t.ball)); }
    } contact.done(); sight.value.copy(gaze.sight); giving.value = gaze.giving; flora.update(camera.position, dt); litter.update(camera.position); low.update(camera.position, camera.getWorldDirection(ahead), cone, !dt); flies.step(dt, sky.night, el.height); falls.step(dt, sky.night, el.height); banks.step(dt); shoals.step(dt); small.step(dt, sky.night, el.height, herd.drama.place, splashes); splashes.step(dt, sky.night, el.height); wind.value += dt; sky.step(dt, camera.position); falling.step(dt, sky.weather, sky.night, el.height, camera.position, camera.getWorldDirection(ahead)); river.night.value = sky.night; light();
  }
  /** One finished picture. The river's mirror and the shadows take turns, one a frame: at walking pace a shadow is then 1 or 2 cm late, and every frame is about 2 ms cheaper. A still picture gets both. */
  const only = (mirror: boolean) => { flora.show(mirror); contact.mesh.visible = splashes.group.visible = small.group.visible = litter.group.visible = low.group.visible = woods.visible = reef.visible = shoals.group.visible = !mirror; if (mirror) falling.mesh.visible = false; else falling.mesh.visible = sky.weather > 1.2; if (mirror) for (const a of animals) for (const [i, f] of a.full.entries()) if (f.visible) { f.visible = false; a.light[i].material = a.small[i]; } if (!mirror) dress(); };
  function dress() { for (const a of animals) { const near = away(a) < SWAP && sent.get(a.kind) === sends[a.kind].length; for (const [i, f] of a.full.entries()) { f.visible = near; a.light[i].material = near ? HIDE : a.small[i]; } } }
  /** Metres from the camera to the nearest part of an animal. */
  const away = (a: Animal) => { const w = a.walker, s = STANDINS[a.kind], c = camera.position, t = s ? Math.max(-s.back, Math.min(s.front, (c.x - w.x) * Math.cos(w.h) - (c.z - w.z) * Math.sin(w.h))) : 0; return c.distanceTo(ball.center.set(w.x + Math.cos(w.h) * t, 1.2 + Math.max(0, a.y + w.base + w.air), w.z - Math.sin(w.h) * t)); };
  const sent = new Map<string, number>(); // how many steps of sending a kind's full pictures are done; the longest unused kind comes first
  /** Sends the full pictures of kinds that are near or were clicked, one step a frame because a whole set at once shows as a hitch, and lets go of those not used lately. A still picture gets all it needs at once. */
  function send(dt: number) {
    const near = new Map<string, number>(); for (const a of animals) near.set(a.kind, Math.min(near.get(a.kind) ?? Infinity, a === gaze.target ? 0 : away(a)));
    const { want, drop } = hold(near, [...sent.keys()]); for (const k of drop) { for (const t of fulls[k]) t.dispose(); sent.delete(k); }
    let left = dt ? 1 : Infinity;
    for (const k of want) { let n = sent.get(k) ?? 0; if (dt || near.get(k)! < SWAP) for (; left > 0 && n < sends[k].length; left--) sends[k][n++](); sent.delete(k); if (n) sent.set(k, n); }
  }
  renderer.shadowMap.autoUpdate = false; let mirrorsTurn = false;
  /** `turn`: the test page asks for a mirror frame or a shadow frame, to time each by itself. */
  function paint(dt: number, turn = !mirrorsTurn) { if (still) dt = 0; send(dt); mirrorsTurn = turn; river.time.value += dt; if (!mirrorsTurn || !dt) low.press.draw(renderer, beasts(), !dt); if ((mirrorsTurn || !dt) && river.seen(cone)) river.reflect(renderer, scene, camera, only); else dress(); renderer.shadowMap.needsUpdate = !mirrorsTurn || !dt; renderer.render(scene, camera); }
  let last = 0, begun = 0, sharp = Math.min(2, devicePixelRatio); const times: number[] = [];
  function frame(now: number) {
    const was = last, ms = Math.min(100, now - last); last = now; advance(ms / 1000); paint(ms / 1000); if (now - was < 400 && now - begun > 3000) times.push(ms); /* the first seconds are the page settling */ /* longer means the page was hidden, not that the Mac is slow */ if (times.length > 120) times.shift();
    // a Mac without a fan slows down when hot: if more than 10 frames in 120 are late, draw a little less finely, down to 1.5 pixels a point, until the page is opened again
    if (times.length === 120 && sharp > 1.5 && times.filter((t) => t > 25).length > 10) { sharp -= 0.25; times.length = 0; size(); }
  }
  function size(w = host.clientWidth, h = host.clientHeight, ratio = sharp, style = true) { if (!w || !h) return; renderer.setPixelRatio(ratio); renderer.setSize(w, h, style); camera.aspect = w / h; camera.updateProjectionMatrix(); }
  const run = (on = true) => { begun = last = performance.now(); renderer.setAnimationLoop(on && !signal.aborted ? frame : null); };

  await Promise.all([show(homes), pictures]); signal.throwIfAborted();
  size(); const box = new ResizeObserver(() => size()); box.observe(host); signal.addEventListener('abort', () => box.disconnect());
  sky.season(aurora, meteors); sky.set(night ? 1 : 0); sky.forecast(weather, true);
  // The graphics programs, for the mirror and then for the screen, are made side by side in the background: one at a time, as they are first drawn, froze the page for 4 seconds in a browser that had never opened the valley
  gaze.set(STOPS[0]); advance(0); for (const soft of [true, false]) { flora.wear(soft); renderer.setRenderTarget(river.mirror); renderer.compile(scene, camera); renderer.setRenderTarget(null); await renderer.compileAsync(scene, camera); signal.throwIfAborted(); }
  for (const s of STOPS) { gaze.set(s); advance(0); paint(0); await breath(); } gaze.set({}); // draw each place once now, or the first visit freezes for most of a second while its plants are sent to the graphics chip
  run();
  return {
    show, gaze, sky, renderer, scene, land, woods, river, flora, litter, low, contact, advance, paint, size, run, opening: { ground: laid - opening, plants: planted - laid, all: performance.now() - opening },
    get animals() { return animals; }, get herd() { return herd; }, get homes() { return homes; }, /** Kinds that couldn't be loaded. */ get missing() { return [...new Set(homes.map((h) => h.kind))].filter((k) => !models[k]); }, get sharp() { return sharp; }, get fps() { return times.length ? Math.round((1000 * times.length) / times.reduce((a, b) => a + b, 0)) : 0; },
    /** Stop or start all movement. */
    rest(on: boolean) { still = on; },
    /** Glide to a landmark; `id` as in ready.ts. */
    place(id: string) { const [x, z] = LANDMARKS[id.replace('-', ' ') as keyof typeof LANDMARKS]; gaze.travel(id === 'waterfall' ? { x: -380, z, far: 40 } : { x, z, far: 44 }); /* a dead tree hides the fall from straight on */ },
    /** Glide to one of this kind; asked again, to the next one. */
    visit(kind: string) { const all = animals.filter((a) => a.kind === kind); if (all.length) gaze.look(all[(all.indexOf(gaze.target as Animal) + 1) % all.length]); },
  };
}
