// One animal on a plain background, walking on the spot, to turn and look at. Opened by its fact file (ui/DinoFile.tsx), and closed again completely through `signal`.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { copy, KINDS, load, painter, pose, skins } from './animals';
import { worn } from './pictures';

const V3 = THREE.Vector3, UP = new V3(0, 1, 0), PAPER = '#d8d2c5', FOV = 24; // the paper and view of the small pictures, so the model takes over from one without a jump

export async function openLook(host: HTMLElement, id: string, { signal, still = false, onLost }: { signal: AbortSignal; still?: boolean; onLost?: () => void }) {
  signal.throwIfAborted();
  const K = KINDS[id], model = await load({ ...K, sea: false }); // its own colours, without the sea's
  const mats = skins(model.scene).map((m) => m.material as THREE.MeshStandardMaterial), pictures = [...new Set(mats.flatMap(worn))];
  const letGo = () => { for (const m of skins(model.scene)) m.geometry.dispose(); for (const t of pictures) { t.dispose(); (t.image as Partial<ImageBitmap>).close?.(); } for (const m of mats) m.dispose(); };
  if (signal.aborted) { letGo(); signal.throwIfAborted(); }

  const renderer = painter(`${K.title} in 3D. Drag or use the arrow keys to turn it, scroll to zoom.`, host), el = renderer.domElement, scene = new THREE.Scene();
  el.tabIndex = 0; el.setAttribute('role', 'img');
  scene.background = new THREE.Color(PAPER);
  const maker = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment(), air = maker.fromScene(room, 0.04); maker.dispose(); room.dispose();
  scene.environment = air.texture; scene.environmentIntensity = 0.32;
  const sun = new THREE.DirectionalLight(0xfff1dc, 3.4); sun.castShadow = true; sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3; sun.shadow.mapSize.set(2048, 2048); scene.add(sun, sun.target);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ opacity: 0.28 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;

  const a = copy(model, 1), move = K.moves.Walk ?? K.moves.Stop, onTheSpot = () => { pose(a); a.root.position.set(0, 0, 0); a.root.rotation.y = 0; };
  for (let i = 0; i < 360; i++) a.walker.step(1 / 60, move); // the same moment as its small picture
  onTheSpot(); scene.add(a.root); a.root.updateMatrixWorld(true);

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 300), orbit = new OrbitControls(camera, el), box = new THREE.Box3(), spot = new V3();
  for (const m of skins(a.root)) for (let i = 0; i < m.geometry.attributes.position.count; i += 7) box.expandByPoint(m.getVertexPosition(i, spot).applyMatrix4(m.matrixWorld));
  const mid = box.getCenter(new V3()), size = box.getSize(new V3()), across = Math.hypot(size.x, size.z) / 2, reach = Math.max(across, size.y);
  if (!K.sea && id !== 'pteranodon' && id !== 'rhamphorhynchus') scene.add(ground); // swimmers and flyers have none
  sun.target.position.copy(mid); sun.position.copy(mid).add(new V3(-0.45, 0.9, 0.55).multiplyScalar(reach * 4));
  { const c = sun.shadow.camera; c.left = c.bottom = -reach * 1.5; c.right = c.top = reach * 1.5; c.near = 0.1; c.far = reach * 9; c.updateProjectionMatrix(); }
  orbit.target.copy(mid); orbit.enablePan = false; orbit.enableDamping = !still; orbit.maxPolarAngle = Math.PI * 0.56;

  const draw = () => renderer.render(scene, camera);
  let placed = false;
  const fit = () => {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
    renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
    const tall = Math.tan((FOV * Math.PI) / 360), far = Math.max(across / (tall * camera.aspect), (size.y / 2 / tall) * 1.12) * 1.02 + across * 0.15; // room for it side on, and for its near end when it faces you
    orbit.minDistance = far * 0.3; orbit.maxDistance = far * 1.6;
    if (!placed) { camera.position.set(0.75, 0.22, 1).normalize().multiplyScalar(far).add(mid); placed = true; }
    orbit.update(); draw();
  };
  el.addEventListener('keydown', (e) => {
    const turn = { ArrowLeft: -0.2, ArrowRight: 0.2 }[e.key]; if (!turn) return;
    e.preventDefault(); camera.position.sub(orbit.target).applyAxisAngle(UP, turn).add(orbit.target); orbit.update(); draw();
  });
  el.addEventListener('webglcontextlost', () => { if (!signal.aborted) onLost?.(); });
  const watch = new ResizeObserver(fit); watch.observe(host);
  signal.addEventListener('abort', () => {
    renderer.setAnimationLoop(null); watch.disconnect(); orbit.dispose(); skins(a.root)[0].skeleton.dispose(); letGo(); air.dispose(); sun.dispose(); ground.geometry.dispose(); ground.material.dispose();
    renderer.dispose(); renderer.forceContextLoss(); el.remove();
  }, { once: true });

  fit();
  if (still) { orbit.addEventListener('change', draw); return; }
  let last = performance.now();
  renderer.setAnimationLoop((now) => { const dt = Math.min(0.05, (now - last) / 1000); last = now; if (dt > 0) a.walker.step(dt, move); /* a step of nothing breaks the walkers, and the first frame can be one */ onTheSpot(); orbit.update(); draw(); });
}
