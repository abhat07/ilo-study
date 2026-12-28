// The camera, as in most games: the mouse or trackpad looks round, W, A, S and D move, and a close look glides down to one animal and circles it.
import * as THREE from 'three';
import { clamp, lerp, smooth, type Mover } from './motion';
import { bodyOf, height, limits, plants, STANDINS, STOPS, thinning, WATER, type P, type Plant } from './world';

const V3 = THREE.Vector3, D = Math.PI / 180;
export interface Seen { kind: string; walker: Mover; y?: number }
const TALL: Partial<Record<string, number>> = { conifer: 1.2, treefern: 1.6, cycad: 1.5, snag: 1.2 }; // what can hide an animal, and how wide it is
let tall: Map<string, Plant[]> | undefined; const BIN = 24;
/** Tall plants within about 24 m or more: the whole valley has too many to go through each time. */
function near(x: number, z: number) { if (!tall) { tall = new Map(); for (const p of plants()) if (TALL[p.kind]) { const k = `${Math.floor(p.x / BIN)},${Math.floor(p.z / BIN)}`; if (!tall.has(k)) tall.set(k, []); tall.get(k)!.push(p); } } const out: Plant[] = [], i = Math.floor(x / BIN), j = Math.floor(z / BIN); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) out.push(...(tall.get(`${i + a},${j + b}`) ?? [])); return out; }
/** How near the camera comes to the middle of a trunk, from `y` metres up: its thickness there (`shapes` in flora.ts) and room for the picture's nearest corners. */
export function berth(p: Plant, y: number) { const h = Math.max(0, y - p.y) / p.size, [foot, stem, tall] = p.kind === 'conifer' ? [1.05, 0.55, 22] : p.kind === 'treefern' ? [0.28, 0.22, 2.6] : p.kind === 'snag' ? [1.1, 0.55, 9] : [0, 0, 0]; return h > tall ? 0 : (h < 1.5 ? lerp(foot, stem, h / 1.5) : lerp(stem, 0.05, (h - 1.5) / (tall - 1.5))) * p.size + 0.5; }
const stuck = (x: number, z: number, y: number) => near(x, z).some((t) => Math.hypot(x - t.x, z - t.z) < berth(t, y) - 0.01);
/** Moves `p` by x and z, sliding round trunks at the same pace. */
export function slide(p: THREE.Vector3, x: number, z: number) {
  const n = Math.max(1, Math.ceil(Math.hypot(x, z) / 0.4)), mx = x / n, mz = z / n, step = Math.hypot(mx, mz);
  for (let i = 0; i < n; i++) { const fx = p.x, fz = p.z; p.x += mx; p.z += mz;
    for (const t of near(p.x, p.z)) { const r = berth(t, p.y); let dx = p.x - t.x, dz = p.z - t.z, d = Math.hypot(dx, dz); if (d >= r) continue; if (d < 1e-3) { dx = mz || 1; dz = -mx; d = Math.hypot(dx, dz); } dx /= d; dz /= d;
      const left = Math.max(0, step - Math.hypot(t.x + dx * r - fx, t.z + dz * r - fz)), a = (left / r) * (mz * dx - mx * dz < 0 ? -1 : 1), c = Math.cos(a), s = Math.sin(a); p.x = t.x + (dx * c - dz * s) * r; p.z = t.z + (dz * c + dx * s) * r; } // dead ahead there is no nearer side, so it picks one
    p.x = clamp(p.x, ...ROOM.x); p.z = clamp(p.z, ...ROOM.z); if (stuck(p.x, p.z, p.y) && !stuck(fx, fz, p.y)) { p.x = fx; p.z = fz; } } // wedged between trunks, or a trunk and the edge of the valley: it waits there
}
/** Spots along an animal, metres ahead of its hips, that a click may land on: about 1.5 m apart from most of the way down the tail to the head. */
const along = (kind: string) => { const k = STANDINS[kind]; if (!k) return [-1.6, 0, 1.5, 3]; const a = -k.back * 0.6, b = k.front * 0.9, n = Math.ceil((b - a) / 1.5); return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n); };
/** What each key does while held: turn left, go forward, go right, rise. */
const KEYS: Partial<Record<string, [number, number, number, number]>> = { w: [0, 1, 0, 0], s: [0, -1, 0, 0], a: [0, 0, -1, 0], d: [0, 0, 1, 0], e: [0, 0, 0, 1], q: [0, 0, 0, -1], arrowup: [0, 1, 0, 0], arrowdown: [0, -1, 0, 0], arrowleft: [1, 0, 0, 0], arrowright: [-1, 0, 0, 0] };
/** Where the camera itself may be: x, z, and the highest it goes. The mountains are as high as they are because of these numbers (tests/valleyMountains.test.ts). */
export const ROOM = { x: [-400, 760], z: [-180, 225], top: 45 } as const;
/** The lowest the camera goes: a person's height above the ground or water. */
const floor = (x: number, z: number) => Math.max(height(x, z), WATER) + 1.7;
export class Gaze {
  private trip?: { from: { eye: THREE.Vector3; face: number; dip: number }; to: { eye: THREE.Vector3; dip: number }; t: number; long: number };
  /** What the camera looks at now: a spot ahead of it, nearer the lower it is, so that trees give way only close by when it is among them. */
  readonly aim = new V3();
  readonly camera = new THREE.PerspectiveCamera(32, 1, 0.3, 900);
  /** Where the camera is to be; `at` follows it smoothly. */
  readonly eye = new V3(); private at = new V3();
  /** Which way it is turned, in radians: 0 looks north, as every place was laid out to be seen; less is to the right. `dip`: how far down it looks. */
  face = 0; dip = 0; private held = new Map<string, NonNullable<(typeof KEYS)[string]>>(); private fast = false; /** the pointer is hidden and a dot shows the middle */ private dot = false; /** the pointer has been asked for back, so moving it no longer looks round */ private rest = false; /** the free pointer is at an edge of the picture, where it can go no further, so the view keeps turning: right, down, from -1 to 1 */ private push = [0, 0]; private spin = 0; private rise?: number;
  /** How much the trees between the camera and an animal it follows give way, and from where to where (x, z): from the place the camera glides to, not from the glide itself, which would sweep over every tree on its way. It fades slowly. The line keeps to one animal until all trees are back, so none ever jumps, and in free flight none gives way at all. */
  giving = 0; readonly sight = new THREE.Vector4(); private line?: Seen; /** out of a trunk's way while gliding or following */ private nudge = new V3();
  private give(dt: number, by: THREE.Vector3) { const t = this.target; if (!this.giving) this.line = t; const mine = t && this.line === t; if (mine) this.sight.set(by.x, by.z, this.spot.x, this.spot.z); const want = mine ? thinning(this.spot.x) : 0; this.giving += clamp(want - this.giving, -dt / 1.5, dt / 1.5); }
  target?: Seen; onTarget: (t?: Seen) => void = () => {};
  private near = 0; private turn = 0; private over = 0; /* how far above a followed animal it has been raised, in radians */ private aimTurn = 0; private checked = 0; private spot = new V3(); private close = 11.5; private reach = 11.5; private aimReach = 11.5; // metres: wished, now, and the most there is room for
  constructor(private el: HTMLElement, private herd: () => Seen[], signal?: AbortSignal) {
    el.tabIndex = 0; const doc = el.ownerDocument, locked = () => doc.pointerLockElement === el, free = () => { if (locked()) doc.exitPointerLock(); }, take = () => { if (!locked()) void Promise.resolve(el.requestPointerLock?.()).catch(() => {}); }; /* refused: it still looks round, by `push` at the edges */ const edge = (v: number, size: number) => clamp((v - size + 40) / 40, 0, 1) - clamp((40 - v) / 40, 0, 1); let down: { x: number; y: number; moved: boolean } | undefined;
    el.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, moved: false }; if (!locked()) el.setPointerCapture(e.pointerId); });
    el.addEventListener('pointermove', (e) => {
      if (!this.trip && e.pointerType === 'mouse' && (locked() || !down && !this.rest)) this.turnBy(clamp(e.movementX, -300, 300) * 0.0018, clamp(e.movementY, -300, 300) * 0.0018); /* no press needed; browsers now and then report one huge jump */
      if (locked()) return; const b = el.getBoundingClientRect(); this.push = e.pointerType === 'mouse' && (down ? down.moved : !this.rest) ? [edge(e.clientX - b.left, b.width), edge(e.clientY - b.top, b.height)] : [0, 0]; if (!down) { el.style.cursor = this.pick(e.clientX, e.clientY) ? 'pointer' : ''; return; }
      const dx = e.clientX - down.x, dy = e.clientY - down.y; if (!down.moved && Math.hypot(dx, dy) < 5) return; down = { x: e.clientX, y: e.clientY, moved: true }; this.turnBy(dx * 0.0028, dy * 0.0028);
    });
    // a click on an animal follows it, and gives the pointer back for its card; on anything else it takes the pointer, so that it can look round without end, or gives it back
    el.addEventListener('pointerup', (e) => { if (down && !down.moved) { const hit = locked() ? this.centre() : this.pick(e.clientX, e.clientY); if (hit) { this.look(hit); free(); } else if (locked()) free(); /* Esc does too, but may also leave full screen */ else if (e.pointerType === 'mouse') take(); } down = undefined; });
    el.addEventListener('pointercancel', () => { down = undefined; this.push = [0, 0]; }); el.addEventListener('pointerleave', () => { this.push = [0, 0]; });
    doc.addEventListener('pointerlockchange', () => { down = undefined; this.push = [0, 0]; this.dot = locked(); this.rest = !this.dot && !this.target; el.parentElement?.classList.toggle('looking', this.dot); }, { signal });
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(Math.exp(clamp(e.deltaY, -80, 80) * 0.0025)); }, { passive: false });
    doc.addEventListener('keydown', (e) => { // the whole page, so keys still work after a button has been clicked
      const on = e.target as Element; this.fast = e.shiftKey; if (e.metaKey) { this.held.clear(); free(); } /* a Mac sends no key-up for a letter let go while Command is down */ if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || on.closest?.('input, textarea, select, [contenteditable]') || doc.querySelector('[role=dialog]') || (e.key === 'Enter' && on.closest?.('button, a, summary'))) return;
      const k = e.key, way = KEYS[k.toLowerCase()]; if (k === 'Escape') this.look(); else if (way) { if (!this.held.has(e.code)) { this.held.set(e.code, way); if (k.length === 1) take(); /* so that the pointer never runs into the window's edge while walking */ if (way[0]) this.spin = way[0]; else this.move(way, 0.05); } } // a little at once, so that the quickest tap still counts
      else if (k === '+' || k === '=') this.zoom(0.88); else if (k === '-') this.zoom(1.14); else if (STOPS[+k - 1]) this.go(+k - 1); else if (k === 'Enter') { const h = this.herd(); if (!h.length) return; const far = (a: Seen) => Math.hypot(a.walker.x - this.aim.x, a.walker.z - this.aim.z); this.look(this.target ? h[(h.indexOf(this.target) + 1) % h.length] : h.reduce((a, b) => (far(b) < far(a) ? b : a))); free(); } else if (k !== 'Shift') return; e.preventDefault();
    }, { signal });
    doc.addEventListener('keyup', (e) => { this.fast = e.shiftKey; this.held.delete(e.code); }, { signal }); doc.defaultView?.addEventListener('blur', () => { this.held.clear(); this.push = [0, 0]; }, { signal });
  }
  /** Look to the right and down, by so many radians. The camera stays where it is, or goes round the animal it follows. */
  turnBy(right: number, down: number) { if (this.target) { this.swing(-right); this.over = clamp(this.over + down, 0, 1.1); } else { this.trip = undefined; this.face -= right; this.dip = clamp(this.dip + down, -1.5, 1.5); } }
  /** A close look turns too, and then keeps to that side. */
  private swing(a: number) { this.trip = undefined; this.face += a; this.turn += a; this.aimTurn += a; this.checked = performance.now() + 6000; }
  private tilt(far: number, x: number, z: number) { const l = limits(x, z); return lerp(l.low, l.high, smooth(24, 92, far)) * D; }
  /** Where the camera stands to look at a spot from `far` metres. */
  private from(o: { x: number; z: number; far: number }, turn = 0) { const t = this.tilt(o.far, o.x, o.z), flat = Math.cos(t) * o.far, y = Math.sin(t) * o.far; return { eye: new V3(o.x + Math.sin(turn) * flat, y, o.z + Math.cos(turn) * flat), dip: Math.atan2(y - 0.8, flat) }; }
  private keep() { const e = this.eye; e.x = clamp(e.x, ...ROOM.x); e.z = clamp(e.z, ...ROOM.z); e.y = clamp(e.y, WATER + 1.7, ROOM.top); }
  /** Go the way of these keys for `s` seconds: faster from high up, and with Shift. It leaves an animal it was following. */
  private move([, go, side, up]: number[], s: number) {
    this.look(); this.trip = undefined; const e = this.eye, low = floor(e.x, e.z), v = ((7 + 0.9 * Math.max(0, e.y - low)) * (this.fast ? 2.5 : 1) * s) / Math.max(1, Math.hypot(go, side)), c = Math.cos(this.face), n = Math.sin(this.face);
    slide(e, (side * c - go * n) * v, -(side * n + go * c) * v); if (up) e.y = Math.max(e.y, low) + up * v * 0.6; this.keep();
  }
  /** Of a place with room to roam, or one on open ground whose own view shows nobody, the view that shows the most animals large enough to see what they do. Tried round each of them from three distances; the place itself wins a draw. Never aimed further out than the place is, or the Coast would be all sea. */
  liveliest(s: (typeof STOPS)[number]) {
    const all = this.herd(), c = new THREE.PerspectiveCamera(this.camera.fov, this.camera.aspect), p = new V3(); let best = { x: s.x, z: s.z, far: s.far }, most = -1;
    const see = (v: typeof best) => { // counts whole animals by length, whichever way they face: nothing under a twentieth of the picture's height, everything over a seventh, under water only a tenth, as they are faint there, and less towards the edges, as the animals walk on during the glide there
      const t = this.tilt(v.far, v.x, v.z); c.position.set(v.x, Math.sin(t) * v.far, v.z + Math.cos(t) * v.far); c.lookAt(v.x, 0.8, v.z); c.updateMatrixWorld(); let sum = 0;
      for (const { kind, walker: w, y = 0 } of all) { const b = bodyOf(kind), [u, d] = [b.front, -b.back].map((f) => { p.set(w.x + Math.cos(w.h) * f, 0.8 + y + w.base + w.air, w.z - Math.sin(w.h) * f).project(c); return [p.x, p.y, p.z]; }); const edge = Math.max(...[u, d].flatMap((q) => [Math.abs(q[0]), Math.abs(q[1])])); if (u[2] < 1 && d[2] < 1) sum += (y < 0 ? 0.1 : 1) * smooth(0.95, 0.5, edge) * smooth(0.05, 0.14, (b.front + b.back) / Math.hypot(w.x - c.position.x, w.z - c.position.z) / 0.57); }
      if (sum > most + 0.01) { most = sum; best = v; }
    };
    see(best); if (!s.roam && (most > 0.01 || thinning(s.x))) return s; /* in the forest any other view is full of trees: see `go` */ const roam = s.roam ?? 60;
    for (const { walker: w } of all) { const x = clamp(w.x, s.x - roam, s.x + roam), l = limits(x); if (Math.abs(w.x - x) < 20) for (const far of [40, 60, 80]) see({ x, z: clamp(w.z, s.roam ? s.z : l.z0, l.z1), far: Math.min(far, l.far) }); }
    return best;
  }
  /** Glide to a place on the list: up a little, across, and down. When nobody is in the forest's clearing, to the nearest animal among the trees instead, since they give way for one it follows. */
  go(stop: number) {
    const s = STOPS[stop]; this.travel(this.liveliest(s)); if (!thinning(s.x)) return;
    const off = (a: Seen) => [Math.abs(a.walker.x - s.x), Math.abs(a.walker.z - s.z)], all = this.herd().filter((a) => Math.hypot(...off(a)) < 120); if (all.some((a) => off(a)[0] < 20 && off(a)[1] < 32)) return;
    const near = all.sort((a, b) => Math.hypot(...off(a)) - Math.hypot(...off(b)))[0]; if (near) this.look(near);
  }
  /** The same to anywhere, as near as the camera may go. */
  travel(to: { x: number; z: number; far: number }) {
    const l = limits(to.x, to.z), s = this.from({ x: l.x, z: clamp(to.z, l.z0, l.z1), far: clamp(to.far, l.near, l.far) }); this.look(); this.spin = 0; /* or the end of a turn would cancel the trip */ this.face -= Math.PI * 2 * Math.round(this.face / (Math.PI * 2)); /* back to north the short way */
    this.trip = { from: { eye: this.at.clone(), face: this.face, dip: this.dip }, to: s, t: 0, long: clamp(1.6 + this.at.distanceTo(s.eye) / 90, 1.8, 7) };
  }
  /** Nearer to or further from what is ahead: less than 1 is nearer. */
  zoom(k: number) { if (this.target) { const l = this.room(this.target); this.close = clamp(this.close * k, l[0], l[1]); this.aimReach = this.close; } else { this.trip = undefined; this.eye.addScaledVector(this.ahead(), -Math.log(k) * Math.max(8, this.aim.distanceTo(this.at))); this.keep(); } }
  private ahead() { const c = Math.cos(this.dip); return new V3(-Math.sin(this.face) * c, -Math.sin(this.dip), -Math.cos(this.face) * c); }
  private level(s: Seen) { const k = STANDINS[s.kind]; return !k ? 1.55 : s.y! > 0 && s.walker.speed > 1 ? k.view?.[1] ?? 0 : k.view?.[1] ?? Math.min(2.4, k.tall * 0.7); } // on the wing it is seen level
  /** Nearest and furthest the close view goes for an animal of this size. */
  private room(s: Seen): [number, number] { const k = STANDINS[s.kind]; if (!k) return [7.5, 17]; const l = k.view?.[0] ?? Math.max(k.front + k.back, s.y! > 0 ? k.wide * (s.walker.speed > 3 ? 2 : 1.5) : 0), m = clamp(1.4 / this.camera.aspect, 1, 1.8); return [clamp(l * 0.9, 2.2, 17) * m, clamp(l * 1.7, 5, 34) * m]; } // further back in a narrow window
  look(t?: Seen) { if (t === this.target) return; this.trip = undefined; if (t && STANDINS[t.kind] || this.close > 17 || this.close < 7.5) { const l = this.room(t ?? this.target!); this.close = clamp(t ? (l[0] + l[1]) / 2 : 11.5, l[0], l[1]); } if (!t) { const d = this.camera.getWorldDirection(new V3()); this.eye.copy(this.camera.position); this.at.copy(this.eye); this.nudge.set(0, 0, 0); this.face = Math.atan2(-d.x, -d.z); this.dip = -Math.asin(clamp(d.y, -1, 1)); this.near = 0; this.rise = undefined; } /* free again, just where it is */ else if (!this.target) { this.over = 0; this.aimTurn = clamp(this.aimTurn, this.face - 0.9, this.face + 0.9); this.turn = this.aimTurn = this.clearest(t); this.reach = this.aimReach; this.spot.set(this.mid(t)[0], this.level(t), this.mid(t)[1]); } this.target = t; this.onTarget(t); }
  private mid(s: Seen): P { const k = STANDINS[s.kind], f = k ? (k.front - Math.min(k.back, k.front * 1.3)) / 2 : s.kind === 'baryonyx' ? 0.7 : 1.3; return [s.walker.x + Math.cos(s.walker.h) * f, s.walker.z - Math.sin(s.walker.h) * f]; }
  /** `px`, `py`: a place in the window. An event's own offsetX is wrong when the browser is zoomed. */
  pick(px: number, py: number) {
    const box = this.el.getBoundingClientRect(), ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(((px - box.left) / box.width) * 2 - 1, 1 - ((py - box.top) / box.height) * 2), this.camera); let best: Seen | undefined, d = Infinity; const c = new V3(), mid = (s: Seen) => Math.min(1.4, (STANDINS[s.kind]?.tall ?? 9) * 0.6);
    for (const s of this.herd()) for (const f of along(s.kind)) { c.set(s.walker.x + Math.cos(s.walker.h) * f, mid(s) + (s.y ?? 0) + s.walker.base + s.walker.air, s.walker.z - Math.sin(s.walker.h) * f); if (ray.ray.distanceSqToPoint(c) < 1.7) { const k = c.distanceTo(this.camera.position); if (k < d) { d = k; best = s; } } }
    return best;
  }
  /** The animal in the middle of the picture, under the dot. */
  private centre() { const b = this.el.getBoundingClientRect(); return this.pick(b.left + b.width / 2, b.top + b.height / 2); }
  /** The direction with the least in the way, as near to the way the view is turned as it can be. Where something is always in the way, the camera comes in nearer than it. */
  private clearest(t: Seen) {
    const [x, z] = this.mid(t); let best = this.aimTurn, low = Infinity;
    const s = STANDINS[t.kind], least = s?.front + s?.back < 4 ? this.room(t)[0] : 7.5; // a small animal may be seen from nearer
    for (const reach of [this.close, Math.max(least, this.close * 0.82), Math.max(least, this.close * 0.66)]) for (let o = -0.8; o <= 0.81; o += 0.1) {
      const a = this.face + o, dx = Math.sin(a), dz = Math.cos(a); let cost = (1 - reach / this.close) * 4 + Math.abs(o) * 0.5 + Math.abs(a - this.aimTurn) * 0.7;
      if (STANDINS[t.kind]) cost += 4 * Math.max(0, Math.abs(dx * Math.cos(t.walker.h) - dz * Math.sin(t.walker.h)) - 0.6); // straight from behind hides a Stegosaurus's plates
      const block = (px: number, pz: number, r: number) => { const k = (px - x) * dx + (pz - z) * dz; if (k < 1.5 || k > reach + 1.5) return; const off = Math.abs((px - x) * dz - (pz - z) * dx), want = r + 2.6 * (1 - k / (reach + 4)); if (off < want) cost += 4 * (1 - off / want) + 1; };
      for (const p of near(x, z)) block(p.x, p.z, TALL[p.kind]! * p.size); for (const { walker: w } of this.herd()) if (w !== t.walker) for (const f of [-3, 0, 3]) block(w.x + Math.cos(w.h) * f, w.z - Math.sin(w.h) * f, 1.6);
      if (cost < low) { low = cost; best = a; this.aimReach = reach; }
    }
    return best;
  }
  /** `real`: seconds since the last picture, for keys held down, when `dt` is made long to skip the glides. */
  step(dt: number, real = dt) {
    const keys = [0, 0, 0, 0]; for (const k of this.held.values()) k.forEach((v, i) => { keys[i] = clamp(keys[i] + v, -1, 1); }); if (keys[1] || keys[2] || keys[3]) this.move(keys, real); this.spin += (keys[0] - this.spin) * (1 - Math.exp(-real * 10)); if (Math.abs(this.spin) > 0.002) { if (this.target) this.swing(this.spin * real * 1.1); else this.turnBy(-this.spin * real * 1.1, 0); } else this.spin = 0; if (!this.trip && (this.push[0] || this.push[1])) this.turnBy(this.push[0] * real * 1.6, this.push[1] * real);
    const a = this.at, j = this.trip, c = this.camera;
    if (j) { j.t = Math.min(1, j.t + dt / j.long); const u = smooth(0, 1, j.t); this.eye.lerpVectors(j.from.eye, j.to.eye, u); this.eye.y += Math.sin(j.t * Math.PI) * Math.min(1, j.long / 5) * 12; a.copy(this.eye); this.face = lerp(j.from.face, 0, u); this.dip = lerp(j.from.dip, j.to.dip, u); if (j.t === 1) this.trip = undefined; }
    const { x: ax, z: az } = a; a.lerp(this.eye, 1 - Math.exp(-dt * 9)); if (!j && !this.target && Math.abs(a.x - ax) + Math.abs(a.z - az) > 1e-4) { const x = a.x - ax, z = a.z - az; a.x = ax; a.z = az; slide(a, x, z); } // it follows behind, so it would cut the corner through a trunk
    const low = Math.max(floor(a.x, a.z), floor(this.eye.x, this.eye.z)); this.rise = this.rise === undefined ? low : this.rise + (low - this.rise) * (1 - Math.exp(-dt * 5)); // over rock and hills it rises smoothly, and comes down again behind them
    const eye = new V3(a.x, Math.max(a.y, this.rise, floor(a.x, a.z) - 1.1), a.z), slope = Math.tan(this.dip), high = Math.max(1, eye.y - floor(a.x, a.z) + 1.7), flat = clamp(slope > 0 ? (eye.y - 0.8) / slope : Infinity, 4, Math.min(125, high * 5.2)), aim = eye.clone().addScaledVector(this.ahead(), flat / Math.cos(this.dip));
    let to = eye; if (this.target) {
      const t = this.target, now = performance.now(); this.near = Math.min(1, this.near + dt / 2.6); if (now > this.checked) { this.checked = now + 700; const w = this.clearest(t); if (Math.abs(w - this.aimTurn) > 0.15) this.aimTurn = w; }
      this.turn += (this.aimTurn - this.turn) * (1 - Math.exp(-dt * 0.9)); this.reach += (this.aimReach - this.reach) * (1 - Math.exp(-dt * 1.6)); const [x, z] = this.mid(t), q = 1 - Math.exp(-dt * (t.walker.speed > 3 ? 14 : 3)); this.spot.x += (x - this.spot.x) * q; this.spot.z += (z - this.spot.z) * q;
      const e = this.near, u = Math.min(1, e * e * e * (e * (e * 6 - 15) + 10)) /* rounding took it over 1 near the end, and a power of a number below 0 is no number: one lost frame */, w = t.walker, lift = (t.y ?? 0) + w.base + w.air * (t.y! > 0 ? 1 : 0.6), /* half-way up with a leap, so that it still looks like one */ out = this.reach * Math.cos(this.over), by = new V3(this.spot.x + Math.sin(this.turn) * out, Math.min(2.3, 0.75 + this.spot.y) + (lift < 0 ? Math.max(0, this.reach - 7) * 0.55 : (this.reach - 7) * 0.05) + Math.max(0, lift) + this.reach * Math.sin(this.over), this.spot.z + Math.cos(this.turn) * out), { y } = eye; // about the animal's own eye height, and never under water
      to = by; eye.lerp(by, u); eye.y = lerp(y, by.y, smooth(0, 1, 1 - (1 - u) ** 1.35)); aim.lerp(new V3(this.spot.x, this.spot.y + lift, this.spot.z), smooth(0, 0.8, u)); eye.y = Math.max(eye.y, height(eye.x, eye.z) + 0.5);
    }
    if (dt > 0) { const out = new V3(); if (j || this.target) { out.copy(eye); slide(out, 0, 0); out.sub(eye); } this.nudge.lerp(out, 1 - Math.exp(-dt * 6)); if (this.nudge.lengthSq() < 1e-6) this.nudge.set(0, 0, 0); } eye.add(this.nudge); if (!this.target) aim.add(this.nudge);
    c.position.copy(eye); this.aim.copy(aim); c.lookAt(aim); c.updateMatrixWorld(); this.give(dt, to);
    if (this.dot) this.el.parentElement?.classList.toggle('on-animal', !!this.centre()); // every frame, as animals walk off
  }
  /** Jump, no glide: for pictures. */
  set(o: { x?: number; z?: number; far?: number; target?: Seen; turn?: number; close?: number }) { this.rise = undefined; this.nudge.set(0, 0, 0); this.giving = 0; if (o.target) { this.look(o.target); this.close = o.close ?? (STANDINS[o.target.kind] ? this.close : 11.5); this.reach = this.aimReach = this.close; this.near = 1; const [x, z] = this.mid(o.target); this.spot.set(x, this.level(o.target), z); this.giving = thinning(x); this.line = o.target; if (o.turn !== undefined) { this.turn = this.aimTurn = o.turn; this.reach = this.aimReach = this.close; this.checked = Infinity; } } else { this.look(); this.trip = undefined; this.face = o.turn ?? 0; this.spin = 0; const { eye, dip } = this.from({ x: o.x ?? 6, z: o.z ?? -4, far: o.far ?? 74 }, this.face); this.eye.copy(eye); this.at.copy(eye); this.dip = dip; } }
}
