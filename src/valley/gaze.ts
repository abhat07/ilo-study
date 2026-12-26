// The camera: a tilted view, moved by dragging, scrolling or the keyboard and turned with the left and right arrows or A and D, and a close look that glides down to one animal.
import * as THREE from 'three';
import { clamp, lerp, smooth, type Mover } from './motion';
import { bodyOf, height, limits, plants, STANDINS, STOPS, type P, type Plant } from './world';

const V3 = THREE.Vector3, D = Math.PI / 180;
export interface Seen { kind: string; walker: Mover; y?: number }
const TALL: Partial<Record<string, number>> = { conifer: 1.2, treefern: 1.6, cycad: 1.5, snag: 1.2 }; // what can hide an animal, and how wide it is
let tall: Map<string, Plant[]> | undefined; const BIN = 24;
/** Tall plants within about 24 m or more: the whole valley has too many to go through each time. */
function near(x: number, z: number) { if (!tall) { tall = new Map(); for (const p of plants()) if (TALL[p.kind]) { const k = `${Math.floor(p.x / BIN)},${Math.floor(p.z / BIN)}`; if (!tall.has(k)) tall.set(k, []); tall.get(k)!.push(p); } } const out: Plant[] = [], i = Math.floor(x / BIN), j = Math.floor(z / BIN); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) out.push(...(tall.get(`${i + a},${j + b}`) ?? [])); return out; }
/** Spots along an animal, metres ahead of its hips, that a click may land on: about 1.5 m apart from most of the way down the tail to the head. */
const along = (kind: string) => { const k = STANDINS[kind]; if (!k) return [-1.6, 0, 1.5, 3]; const a = -k.back * 0.6, b = k.front * 0.9, n = Math.ceil((b - a) / 1.5); return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n); };
const TURNS: Partial<Record<string, number>> = { arrowleft: 1, a: 1, arrowright: -1, d: -1 }, GOES: typeof TURNS = { arrowup: -1, w: -1, arrowdown: 1, s: 1 }; // which way each key turns the view, and moves it: less is forward
export class Gaze {
  private trip?: { from: { x: number; z: number; far: number; face: number }; to: { x: number; z: number; far: number }; t: number; long: number; next?: Seen };
  /** What the camera looks at now. */
  readonly aim = new V3();
  readonly camera = new THREE.PerspectiveCamera(32, 1, 0.3, 900);
  x = 6; z = -4; far = 74; // the wanted view
  /** Which way it is turned, in radians: 0 looks north, as every place was laid out to be seen; less is to the right. */
  face = 0; private held = new Map<string, [turn: number, go: number]>(); private spin = 0; private rise?: number;
  target?: Seen; onTarget: (t?: Seen) => void = () => {};
  private at = { x: 6, z: -4, far: 74 }; private near = 0; private wish = 0; private from?: Seen; private turn = 0; private aimTurn = 0; private checked = 0; private spot = new V3(); private close = 11.5; private reach = 11.5; private aimReach = 11.5; // metres: wished, now, and the most there is room for
  constructor(private el: HTMLElement, private herd: () => Seen[], signal?: AbortSignal) {
    el.tabIndex = 0; let down: { x: number; y: number; moved: boolean } | undefined;
    el.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, moved: false }; el.setPointerCapture(e.pointerId); });
    el.addEventListener('pointermove', (e) => {
      if (!down) { el.style.cursor = this.pick(e.clientX, e.clientY) ? 'pointer' : ''; return; }
      const dx = e.clientX - down.x, dy = e.clientY - down.y; if (!down.moved && Math.hypot(dx, dy) < 5) return; down = { x: e.clientX, y: e.clientY, moved: true };
      if (this.target) { this.swing(-dx * 0.004); return; }
      const m = (2 * this.at.far * Math.tan(this.camera.fov * D / 2)) / el.clientHeight; this.pan(-dx * m, (-dy * m) / Math.sin(this.tilt(this.at.far)));
    });
    el.addEventListener('pointerup', (e) => { if (down && !down.moved) { const hit = this.pick(e.clientX, e.clientY); if (hit) this.look(hit); } down = undefined; });
    el.addEventListener('pointercancel', () => { down = undefined; });
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(Math.exp(clamp(e.deltaY, -80, 80) * 0.0025)); }, { passive: false });
    el.ownerDocument.addEventListener('keydown', (e) => { // the whole page, so keys still work after a button has been clicked
      const on = e.target as Element; if (e.metaKey) this.held.clear(); /* a Mac sends no key-up for a letter let go while Command is down */ if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || on.closest?.('input, textarea, select, [contenteditable]') || el.ownerDocument.querySelector('[role=dialog]') || (e.key === 'Enter' && on.closest?.('button, a, summary'))) return;
      const step = this.far * 0.08, k = e.key, way = TURNS[k.toLowerCase()], go = GOES[k.toLowerCase()]; if (k === 'Escape') this.look(); else if (way) { if (!this.held.has(e.code)) this.spin = way; /* at once, so that the quickest tap still turns it a little */ this.held.set(e.code, [way, 0]); } else if (go) { if (!this.held.has(e.code)) this.pan(0, go * step); this.held.set(e.code, [0, go]); }
      else if (k === '+' || k === '=') this.zoom(0.88); else if (k === '-') this.zoom(1.14); else if (STOPS[+k - 1]) this.go(+k - 1); else if (k === 'Enter') { const h = this.herd(); if (!h.length) return; const far = (a: Seen) => Math.hypot(a.walker.x - this.x, a.walker.z - this.z); this.look(this.target ? h[(h.indexOf(this.target) + 1) % h.length] : h.reduce((a, b) => (far(b) < far(a) ? b : a))); } else return; e.preventDefault();
    }, { signal });
    el.ownerDocument.addEventListener('keyup', (e) => { this.held.delete(e.code); }, { signal }); el.ownerDocument.defaultView?.addEventListener('blur', () => this.held.clear(), { signal });
  }
  /** Turn round what it looks at. A close look turns too, and then keeps to that side. */
  private swing(a: number) { this.trip = undefined; this.face += a; this.turn += a; this.aimTurn += a; this.checked = performance.now() + 6000; }
  private tilt(far: number, x = this.at.x, z = this.at.z) { const l = limits(x, z); return lerp(l.low, l.high, smooth(24, 92, far)) * D; }
  private keep() { const l = limits(this.x, this.z); this.x = l.x; this.z = clamp(this.z, l.z0, l.z1); this.far = clamp(this.far, l.near, l.far); }
  /** Of a place with room to roam, the view that shows the most animals large enough to see what they do. Tried round each of them from three distances; the place itself wins a draw. Never aimed further out than the place is, or the Coast would be all sea. */
  liveliest(s: (typeof STOPS)[number]) {
    const { roam } = s, all = this.herd(); if (!roam) return s; const c = new THREE.PerspectiveCamera(this.camera.fov, this.camera.aspect), p = new V3(); let best = { x: s.x, z: s.z, far: s.far }, most = -1;
    const see = (v: typeof best) => { // counts whole animals by length, whichever way they face: nothing under a twentieth of the picture's height, everything over a seventh, under water only a tenth, as they are faint there, and less towards the edges, as the animals walk on during the glide there
      const t = this.tilt(v.far, v.x, v.z); c.position.set(v.x, Math.sin(t) * v.far, v.z + Math.cos(t) * v.far); c.lookAt(v.x, 0.8, v.z); c.updateMatrixWorld(); let sum = 0;
      for (const { kind, walker: w, y = 0 } of all) { const b = bodyOf(kind), [u, d] = [b.front, -b.back].map((f) => { p.set(w.x + Math.cos(w.h) * f, 0.8 + y + w.base + w.air, w.z - Math.sin(w.h) * f).project(c); return [p.x, p.y, p.z]; }); const edge = Math.max(...[u, d].flatMap((q) => [Math.abs(q[0]), Math.abs(q[1])])); if (u[2] < 1 && d[2] < 1) sum += (y < 0 ? 0.1 : 1) * smooth(0.95, 0.5, edge) * smooth(0.05, 0.14, (b.front + b.back) / Math.hypot(w.x - c.position.x, w.z - c.position.z) / 0.57); }
      if (sum > most + 0.01) { most = sum; best = v; }
    };
    see(best); for (const { walker: w } of all) { const x = clamp(w.x, s.x - roam, s.x + roam), l = limits(x); if (Math.abs(w.x - x) < 20) for (const far of [40, 60, 80]) see({ x, z: clamp(w.z, s.z, l.z1), far }); }
    return best;
  }
  /** Glide to a place on the list: up a little, across, and down. */
  go(stop: number) { this.travel(this.liveliest(STOPS[stop])); }
  /** The same to anywhere, as near as the camera may go. */
  travel(to: { x: number; z: number; far: number }) { const l = limits(to.x, to.z), s = { x: l.x, z: clamp(to.z, l.z0, l.z1), far: clamp(to.far, l.near, l.far) }; this.look(); this.spin = 0; /* or the end of a turn would cancel the trip */ const lap = Math.PI * 2 * Math.round(this.face / (Math.PI * 2)); this.face -= lap; this.turn -= lap; this.aimTurn -= lap; /* back to north the short way */ const from = { ...this.at, face: this.face }, d = Math.hypot(s.x - from.x, s.z - from.z); this.trip = { from, to: { x: s.x, z: s.z, far: s.far }, t: 0, long: clamp(1.6 + d / 90, 1.8, 7) }; }
  /** Metres to the right and towards the viewer, whichever way it is turned. */
  pan(dx: number, dz: number) { if (this.target) return; this.trip = undefined; const c = Math.cos(this.face), s = Math.sin(this.face); this.x += dx * c + dz * s; this.z += dz * c - dx * s; this.keep(); }
  zoom(k: number) { if (this.target) { const l = this.room(this.target); this.close = clamp(this.close * k, l[0], l[1]); this.aimReach = this.close; } else { this.trip = undefined; this.far *= k; this.keep(); } }
  private eye(s: Seen) { const k = STANDINS[s.kind]; return !k ? 1.55 : s.y! > 0 && s.walker.speed > 1 ? k.view?.[1] ?? 0 : k.view?.[1] ?? Math.min(2.4, k.tall * 0.7); } // on the wing it is seen level
  /** Nearest and furthest the close view goes for an animal of this size. */
  private room(s: Seen): [number, number] { const k = STANDINS[s.kind]; if (!k) return [7.5, 17]; const l = k.view?.[0] ?? Math.max(k.front + k.back, s.y! > 0 ? k.wide * (s.walker.speed > 3 ? 2 : 1.5) : 0), m = clamp(1.4 / this.camera.aspect, 1, 1.8); return [clamp(l * 0.9, 2.2, 17) * m, clamp(l * 1.7, 5, 34) * m]; } // further back in a narrow window
  look(t?: Seen) { if (t === this.target) return; this.trip = undefined; if (t && STANDINS[t.kind] || this.close > 17 || this.close < 7.5) { const l = this.room(t ?? this.target!); this.close = clamp(t ? (l[0] + l[1]) / 2 : 11.5, l[0], l[1]); } if (!t && this.target) { this.x = this.target.walker.x; this.z = this.target.walker.z; this.far = Math.min(this.far, 48); this.keep(); this.at = { x: this.x, z: this.z, far: this.far }; } this.from = t && this.target ? undefined : (t ?? this.target); if (t && this.near < 0.05) { this.aimTurn = clamp(this.aimTurn, this.face - 0.9, this.face + 0.9); this.turn = this.aimTurn = this.clearest(t); this.reach = this.aimReach; this.spot.set(this.mid(t)[0], this.eye(t), this.mid(t)[1]); } this.target = t; if (t) this.from = t; this.wish = t ? 1 : 0; this.onTarget(t); }
  private mid(s: Seen): P { const k = STANDINS[s.kind], f = k ? (k.front - Math.min(k.back, k.front * 1.3)) / 2 : s.kind === 'baryonyx' ? 0.7 : 1.3; return [s.walker.x + Math.cos(s.walker.h) * f, s.walker.z - Math.sin(s.walker.h) * f]; }
  /** `px`, `py`: a place in the window. An event's own offsetX is wrong when the browser is zoomed. */
  pick(px: number, py: number) {
    const box = this.el.getBoundingClientRect(), ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(((px - box.left) / box.width) * 2 - 1, 1 - ((py - box.top) / box.height) * 2), this.camera); let best: Seen | undefined, d = Infinity; const c = new V3(), mid = (s: Seen) => Math.min(1.4, (STANDINS[s.kind]?.tall ?? 9) * 0.6);
    for (const s of this.herd()) for (const f of along(s.kind)) { c.set(s.walker.x + Math.cos(s.walker.h) * f, mid(s) + (s.y ?? 0) + s.walker.base + s.walker.air, s.walker.z - Math.sin(s.walker.h) * f); if (ray.ray.distanceSqToPoint(c) < 1.7) { const k = c.distanceTo(this.camera.position); if (k < d) { d = k; best = s; } } }
    return best;
  }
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
    let way = 0, go = 0; for (const [a, b] of this.held.values()) { way += a; go += b; } if (go) this.pan(0, clamp(go, -1, 1) * this.far * real * 0.8); this.spin += (clamp(way, -1, 1) - this.spin) * (1 - Math.exp(-real * 10)); if (Math.abs(this.spin) > 0.002) this.swing(this.spin * real * 1.1); else this.spin = 0;
    const k = 1 - Math.exp(-dt * 9), a = this.at, j = this.trip;
    if (j) { j.t = Math.min(1, j.t + dt / j.long); const u = smooth(0, 1, j.t), up = Math.sin(j.t * Math.PI) * Math.min(1, j.long / 5); this.x = a.x = lerp(j.from.x, j.to.x, u); this.z = a.z = lerp(j.from.z, j.to.z, u); this.far = a.far = lerp(lerp(j.from.far, j.to.far, u), 96, up * 0.75); this.face = lerp(j.from.face, 0, u); if (j.t === 1) this.trip = undefined; }
    a.x += (this.x - a.x) * k; a.z += (this.z - a.z) * k; a.far += (this.far - a.far) * k;
    this.near = clamp(this.near + Math.sign(this.wish - this.near) * dt / 2.6, 0, 1); if (Math.abs(this.wish - this.near) < dt / 2.6) this.near = this.wish;
    const t = this.tilt(a.far), flat = Math.cos(t) * a.far, eye = new V3(a.x + Math.sin(this.face) * flat, Math.sin(t) * a.far, a.z + Math.cos(this.face) * flat), aim = new V3(a.x, 0.8, a.z), c = this.camera;
    if (this.near > 0 && this.from) {
      const now = performance.now(); if (this.target && now > this.checked) { this.checked = now + 700; const w = this.clearest(this.target); if (Math.abs(w - this.aimTurn) > 0.15) this.aimTurn = w; }
      this.turn += (this.aimTurn - this.turn) * (1 - Math.exp(-dt * 0.9)); this.reach += (this.aimReach - this.reach) * (1 - Math.exp(-dt * 1.6)); const [x, z] = this.mid(this.from), q = 1 - Math.exp(-dt * (this.from.walker.speed > 3 ? 14 : 3)); this.spot.x += (x - this.spot.x) * q; this.spot.z += (z - this.spot.z) * q;
      const e = this.near, u = e * e * e * (e * (e * 6 - 15) + 10), w = this.from.walker, lift = (this.from.y ?? 0) + w.base + w.air * (this.from.y! > 0 ? 1 : 0.6), /* half-way up with a leap, so that it still looks like one */ low = new V3(this.spot.x + Math.sin(this.turn) * this.reach, Math.min(2.3, 0.75 + this.spot.y) + (lift < 0 ? Math.max(0, this.reach - 7) * 0.55 : (this.reach - 7) * 0.05) + Math.max(0, lift), this.spot.z + Math.cos(this.turn) * this.reach); // about the animal's own eye height, and never under water
      eye.lerp(low, u); eye.y = lerp(Math.sin(t) * a.far, low.y, smooth(0, 1, 1 - (1 - u) ** 1.35)); aim.lerp(new V3(this.spot.x, this.spot.y + lift, this.spot.z), smooth(0, 0.8, u));
    }
    const off = smooth(0, 0.12, 1 - Math.cos(this.face)); let up = 0; // facing north nothing is ever in the way
    if (off) { // turned, rock may stand under it or hide what it looks at: it rises to see over
      for (let i = 3; i <= 11; i++) { const f = i / 10, h = height(lerp(aim.x, eye.x, f), lerp(aim.z, eye.z, f)) + 2; up = Math.max(up, aim.y + (h - aim.y) / f - eye.y); }
      up = Math.min(up, a.far) * off * (1 - smooth(0, 0.8, this.near));
    }
    this.rise = this.rise === undefined ? up : this.rise + (up - this.rise) * (1 - Math.exp(-dt * 5)); eye.y += this.rise; if (off) eye.y = Math.max(eye.y, height(eye.x, eye.z) + 0.5 * off);
    c.position.copy(eye); this.aim.copy(aim); c.lookAt(aim); c.updateMatrixWorld();
  }
  /** Jump, no glide: for pictures. */
  set(o: { x?: number; z?: number; far?: number; target?: Seen; turn?: number; close?: number }) { this.rise = undefined; if (o.target) { this.look(o.target); this.close = o.close ?? (STANDINS[o.target.kind] ? this.close : 11.5); this.reach = this.aimReach = this.close; this.near = 1; const [x, z] = this.mid(o.target); this.spot.set(x, this.eye(o.target), z); if (o.turn !== undefined) { this.turn = this.aimTurn = o.turn; this.reach = this.aimReach = this.close; this.checked = Infinity; } } else { this.look(); this.trip = undefined; this.face = o.turn ?? 0; this.spin = 0; this.near = this.wish = 0; this.x = this.at.x = o.x ?? 6; this.z = this.at.z = o.z ?? -4; this.far = this.at.far = o.far ?? 74; } }
}
