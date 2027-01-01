/** The one 3D view every lesson scene shares: light, camera, dragging, labels. Loaded only when a step has a scene. */
import * as T from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CATALOGUE } from './catalogue';
import { blood } from './blood';
import { capture } from './capture';
import { cas9 } from './cas9';
import { crop } from './crop';
import { develop } from './develop';
import { membrane } from './membrane';
import { ribosome } from './ribosome';
import { cell } from './cell';
import { chart } from './chart';
import { alleles, chromatin } from './chromatin';
import { construct } from './construct';
import { delivery } from './delivery';
import { embryo } from './embryo';
import { family } from './family';
import { gene } from './gene';
import { genome } from './genome';
import { lab } from './lab';
import { model } from './model';
import { mrna } from './mrna';
import { pcr } from './pcr';
import { plasmid } from './plasmid';
import { population } from './population';
import { splice } from './splice';
import { tissue } from './tissue';
import { tree } from './tree';
import { type Family, tint, V } from './kit';
import { photolyase } from './photolyase';
import { type Scene, stateAt } from './spec';

const FAMILIES: Record<Exclude<Scene['f'], 'dna' | 'polymerase'>, (names: Record<string, string>, kind: string) => Family | Promise<Family>> = { model, photolyase, gene, chart, cell, chromatin, alleles, plasmid, pcr, lab, family, mrna, population, tree, genome, embryo, delivery, tissue, construct, splice, blood, capture, cas9, crop, develop, membrane, ribosome };

/** seconds for a model to turn once: slow enough to ignore while reading */
const TURN = 30;

let shared: { R: T.WebGLRenderer; env: T.Texture } | null = null;
/** One WebGL context for the whole app: a lesson has 70 steps and browsers allow about 16. Throws if there is no WebGL. */
function renderer() {
  if (shared && !shared.R.getContext().isContextLost()) return shared;
  const R = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  R.setPixelRatio(Math.min(devicePixelRatio, 2)); R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap; R.toneMapping = T.NeutralToneMapping;
  return shared = { R, env: new T.PMREMGenerator(R).fromScene(new RoomEnvironment(), 0.04).texture };
}

export interface Player {
  /** draw stage n, `t` seconds in */
  draw: (n: number, t: number) => void;
  /** back to the starting view */
  home: () => void;
  close: () => void;
}

/** Put a scene in `box`. `onTurn` is told when the view has been turned by hand. */
export async function play(box: HTMLElement, scene: Scene, dark: boolean, onTurn: (turned: boolean) => void): Promise<Player> {
  const { R, env } = renderer();
  const fam = await FAMILIES[scene.f as keyof typeof FAMILIES](scene.names ?? {}, String(scene.start?.kind));
  const spin = scene.spin && !matchMedia('(prefers-reduced-motion: reduce)').matches; let began = performance.now();
  const S = new T.Scene(); S.environment = env; S.environmentIntensity = 0.42; S.add(fam.G);
  const key = new T.DirectionalLight('#fff6ea', 2.5), fill = new T.DirectionalLight('#cfe0ff', 0.5);
  key.position.set(-60, 95, 120); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -85, right: 85, top: 85, bottom: -85, near: 20, far: 330 }); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.5; key.shadow.radius = 5;
  fill.position.set(90, -20, 60); S.add(key, fill); tint(dark);
  const cam = new T.PerspectiveCamera(22, 1, 10, 1200), el = R.domElement; el.style.cssText = 'display:block;width:100%;height:100%;touch-action:pan-y'; box.prepend(el);
  const ctl = new OrbitControls(cam, el); ctl.enablePan = ctl.enableZoom = false; ctl.enabled = !!CATALOGUE[scene.f].turn; el.style.touchAction = ctl.enabled ? 'pan-y' : 'auto'; /* OrbitControls sets 'none', which would stop a finger scrolling the page */ ctl.rotateSpeed = 0.8;
  let turned = false; ctl.addEventListener('start', () => { turned = true; onTurn(true); });
  // DNA is rolled by moving the camera and lights round its length, so the labels still find their parts
  const X = V(1, 0, 0), round = new T.Quaternion(), lamps = [key, fill].map((l) => [l, l.position.clone()] as const); let roll = 0, held: [number, number] | null = null;
  if (fam.roll && ctl.enabled) {
    ctl.enabled = false;
    el.onpointerdown = (e) => { held = [e.clientX, e.clientY]; el.setPointerCapture(e.pointerId); turned = true; onTurn(true); };
    el.onpointermove = (e) => { if (!held) return; roll += (e.clientY - held[1] - (e.clientX - held[0])) * 0.012; held = [e.clientX, e.clientY]; }; // the turns follow the pointer, up and down or along
    el.onpointerup = el.onpointercancel = () => { held = null; };
  }
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'scene-lines'); box.append(svg);
  const tags = new Map<string, { div: HTMLElement; line: SVGLineElement; dot: SVGCircleElement }>();
  const tag = (id: string) => {
    let g = tags.get(id); if (g) return g;
    const div = document.createElement('div'); div.className = `scene-tag${fam.bad?.(id) ? ' bad' : ''}`; div.textContent = scene.names?.[id] ?? CATALOGUE[scene.f].labels[id]; box.append(div);
    const line = document.createElementNS(svg.namespaceURI, 'line') as SVGLineElement, dot = document.createElementNS(svg.namespaceURI, 'circle') as SVGCircleElement; dot.setAttribute('r', '2'); if (fam.bad?.(id)) { line.classList.add('bad'); dot.classList.add('bad'); } svg.append(line, dot);
    tags.set(id, g = { div, line, dot }); return g;
  };
  const want = V(0), look = V(0); let near = 1;
  const camera = (v: Record<string, number>, w: number, h: number) => {
    const f = fam.view?.(v) ?? { at: V(0), near: 1, from: V(0, 0, 1) }, half = Math.tan(cam.fov * Math.PI / 360);
    cam.aspect = w / h; cam.updateProjectionMatrix(); want.copy(f.at); near = f.near;
    const d = Math.max(fam.fit[1] / half, fam.fit[0] / (half * cam.aspect)) * near;
    const o = turned && !fam.roll ? cam.position.clone().sub(look).normalize() : f.from.clone().normalize();
    if (fam.roll) { round.setFromAxisAngle(X, -roll); o.applyQuaternion(round); cam.up.set(0, 1, 0).applyQuaternion(round); for (const [l, p] of lamps) l.position.copy(p).applyQuaternion(round); } look.copy(want); ctl.target.copy(look); cam.position.copy(look).addScaledVector(o, d); cam.lookAt(look); cam.updateMatrixWorld();
  };
  /** Labels sit in the clear margin above and below the parts, spread out so none overlap. */
  function labels(show: string[], w: number, h: number) {
    const put = show.map((id) => ({ id, p: fam.anchor(id) })).filter((x): x is { id: string; p: T.Vector3 } => !!x.p).map(({ id, p }) => { const q = p.clone().project(cam); return { id, x: (q.x + 1) / 2 * w, y: (1 - q.y) / 2 * h, g: tag(id) }; });
    for (const [id, g] of tags) { const on = put.some((x) => x.id === id); g.div.style.opacity = on ? '1' : '0'; g.line.style.opacity = g.dot.style.opacity = on ? '1' : '0'; }
    for (const row of [put.filter((x) => x.y <= h * 0.52), put.filter((x) => x.y > h * 0.52)]) {
      row.sort((a, b) => a.x - b.x); const up = row[0]?.y <= h * 0.52; const from = [6, 6];
      const wide = row.map((x) => x.g.div.offsetWidth), total = wide.reduce((a, b) => a + b + 14, 0);
      row.forEach((x, i) => {
        // too many for one line: every other label goes on a second line, and each line is spread on its own
        const two = total > w, tier = two ? i % 2 : 0, rest = wide.reduce((a, b, j) => (j >= i && (!two || j % 2 === tier) ? a + b + 14 : a), 0), left = Math.max(from[tier], Math.min(x.x - wide[i] / 2, w - rest + 8)); from[tier] = left + wide[i] + 14;
        const lift = tier * 22, top = up ? 6 + lift : h - 26 - lift, mid = Math.max(left + 6, Math.min(left + wide[i] - 6, x.x));
        x.g.div.style.transform = `translate(${left.toFixed(1)}px,${top}px)`;
        const y1 = up ? top + 20 : top - 2, set = (e: Element, o: Record<string, number>) => { for (const [k, v] of Object.entries(o)) e.setAttribute(k, v.toFixed(1)); };
        set(x.g.line, { x1: mid, y1, x2: x.x, y2: x.y }); set(x.g.dot, { cx: x.x, cy: x.y });
      });
    }
  }
  return {
    draw(n, t) {
      const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
      const v = stateAt(scene, n, t), size = R.getSize(new T.Vector2()); if (size.x !== w || size.y !== h) R.setSize(w, h, false);
      fam.draw(v, t); if (spin && !turned) { const a = (performance.now() - began) / 1000 * 2 * Math.PI / TURN; if (fam.roll) roll = a; else fam.G.rotation.y = a; } S.updateMatrixWorld(true); camera(v, w, h); R.render(S, cam); labels(scene.stages[n].show ?? [], w, h);
    },
    home() { turned = false; roll = 0; began = performance.now(); onTurn(false); },
    close() {
      ctl.dispose(); el.remove(); svg.remove(); for (const g of tags.values()) g.div.remove(); key.shadow.map?.dispose(); fam.dispose?.();
      fam.G.traverse((o) => { const m = o as T.Mesh; if (m.isMesh && !m.geometry.userData.keep) m.geometry.dispose(); });
    },
  };
}
