// The camera: a tilted view that always looks the same way, moved by dragging, scrolling or the keyboard, and a close look that glides down to one animal.
import * as THREE from 'three';
import { clamp, lerp, smooth, type Mover } from './motion';
import { bodyOf, limits, plants, STANDINS, STOPS, type P, type Plant } from './world';

const V3 = THREE.Vector3, D = Math.PI / 180;
export interface Seen { kind: string; walker: Mover; y?: number }
const TALL: Partial<Record<string, number>> = { conifer: 1.2, treefern: 1.6, cycad: 1.5, snag: 1.2 }; // what can hide an animal, and how wide it is
let tall: Map<string, Plant[]> | undefined; const BIN = 24;
/** Tall plants within about 24 m or more: the whole valley has too many to go through each time. */
function near(x: number, z: number) { if (!tall) { tall = new Map(); for (const p of plants()) if (TALL[p.kind]) { const k = `${Math.floor(p.x / BIN)},${Math.floor(p.z / BIN)}`; if (!tall.has(k)) tall.set(k, []); tall.get(k)!.push(p); } } const out: Plant[] = [], i = Math.floor(x / BIN), j = Math.floor(z / BIN); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) out.push(...(tall.get(`${i + a},${j + b}`) ?? [])); return out; }
/** Spots along an animal, metres ahead of its hips, that a click may land on: about 1.5 m apart from most of the way down the tail to the head. */
const along = (kind: string) => { const k = STANDINS[kind]; if (!k) return [-1.6, 0, 1.5, 3]; const a = -k.back * 0.6, b = k.front * 0.9, n = Math.ceil((b - a) / 1.5); return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n); };
export class Gaze {
  private trip?: { from: { x: number; z: number; far: number }; to: { x: number; z: number; far: number }; t: number; long: number; next?: Seen };
  /** What the camera looks at now. */
  readonly aim = new V3();
  readonly camera = new THREE.PerspectiveCamera(32, 1, 0.3, 900);
  x = 6; z = -4; far = 74; // the wanted view
  target?: Seen; onTarget: (t?: Seen) => void = () => {};
  private at = { x: 6, z: -4, far: 74 }; private near = 0; private wish = 0; private from?: Seen; private turn = 0; private aimTurn = 0; private checked = 0; private spot = new V3(); private close = 11.5; private reach = 11.5; private aimReach = 11.5; // metres: wished, now, and the most there is room for
  constructor(private el: HTMLElement, private herd: () => Seen[], signal?: AbortSignal) {
    el.tabIndex = 0; let down: { x: number; y: number; moved: boolean } | undefined;
    el.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, moved: false }; el.setPointerCapture(e.pointerId); });
    el.addEventListener('pointermove', (e) => {
      if (!down) { el.style.cursor = this.pick(e.clientX, e.clientY) ? 'pointer' : ''; return; }
      const dx = e.clientX - down.x, dy = e.clientY - down.y; if (!down.moved && Math.hypot(dx, dy) < 5) return; down = { x: e.clientX, y: e.clientY, moved: true };
      if (this.target) { this.aimTurn = clamp(this.aimTurn - dx * 0.004, -0.9, 0.9); this.checked = performance.now() + 6000; return; }
      const m = (2 * this.at.far * Math.tan(this.camera.fov * D / 2)) / el.clientHeight; this.pan(-dx * m, (-dy * m) / Math.sin(this.tilt(this.at.far)));
    });
    el.addEventListener('pointerup', (e) => { if (down && !down.moved) { const hit = this.pick(e.clientX, e.clientY); if (hit) this.look(hit); } down = undefined; });
    el.addEventListener('pointercancel', () => { down = undefined; });
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(Math.exp(clamp(e.deltaY, -80, 80) * 0.0025)); }, { passive: false });
    el.ownerDocument.addEventListener('keydown', (e) => { // the whole page, so keys still work after a button has been clicked
      const on = e.target as Element; if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || on.closest?.('input, textarea, select, [contenteditable]') || el.ownerDocument.querySelector('[role=dialog]') || (e.key === 'Enter' && on.closest?.('button, a, summary'))) return;
      const step = this.far * 0.08, k = e.key; if (k === 'Escape') this.look(); else if (k === 'ArrowLeft') this.pan(-step, 0); else if (k === 'ArrowRight') this.pan(step, 0); else if (k === 'ArrowUp') this.pan(0, -step); else if (k === 'ArrowDown') this.pan(0, step);
      else if (k === '+' || k === '=') this.zoom(0.88); else if (k === '-') this.zoom(1.14); else if (STOPS[+k - 1]) this.go(+k - 1); else if (k === 'Enter') { const h = this.herd(); if (!h.length) return; const far = (a: Seen) => Math.hypot(a.walker.x - this.x, a.walker.z - this.z); this.look(this.target ? h[(h.indexOf(this.target) + 1) % h.length] : h.reduce((a, b) => (far(b) < far(a) ? b : a))); } else return; e.preventDefault();
    }, { signal });
  }
  private tilt(far: number, x = this.at.x) { const l = limits(x); return lerp(l.low, l.high, smooth(24, 92, far)) * D; }
  private keep() { const l = limits(this.x); this.x = l.x; this.z = clamp(this.z, l.z0, l.z1); this.far = clamp(this.far, l.near, l.far); }
  /** Of a place with room to roam, the view that shows the most animals large enough to see what they do. Tried round each of them from three distances; the place itself wins a draw. Never aimed further out than the place is, or the Coast would be all sea. */
  liveliest(s: (typeof STOPS)[number]) {
    const { roam } = s, all = this.herd(); if (!roam) return s; const c = new THREE.PerspectiveCamera(this.camera.fov, this.camera.aspect), p = new V3(); let best = { x: s.x, z: s.z, far: s.far }, most = -1;
    const see = (v: typeof best) => { // counts whole animals by length, whichever way they face: nothing under a twentieth of the picture's height, everything over a seventh, under water only a tenth, as they are faint there, and less towards the edges, as the animals walk on during the glide there
      const t = this.tilt(v.far, v.x); c.position.set(v.x, Math.sin(t) * v.far, v.z + Math.cos(t) * v.far); c.lookAt(v.x, 0.8, v.z); c.updateMatrixWorld(); let sum = 0;
      for (const { kind, walker: w, y = 0 } of all) { const b = bodyOf(kind), [u, d] = [b.front, -b.back].map((f) => { p.set(w.x + Math.cos(w.h) * f, 0.8 + y + w.base + w.air, w.z - Math.sin(w.h) * f).project(c); return [p.x, p.y, p.z]; }); const edge = Math.max(...[u, d].flatMap((q) => [Math.abs(q[0]), Math.abs(q[1])])); if (u[2] < 1 && d[2] < 1) sum += (y < 0 ? 0.1 : 1) * smooth(0.95, 0.5, edge) * smooth(0.05, 0.14, (b.front + b.back) / Math.hypot(w.x - c.position.x, w.z - c.position.z) / 0.57); }
      if (sum > most + 0.01) { most = sum; best = v; }
    };
    see(best); for (const { walker: w } of all) { const x = clamp(w.x, s.x - roam, s.x + roam), l = limits(x); if (Math.abs(w.x - x) < 20) for (const far of [40, 60, 80]) see({ x, z: clamp(w.z, s.z, l.z1), far }); }
    return best;
  }
  /** Glide to a place on the list: up a little, across, and down. */
  go(stop: number) { this.travel(this.liveliest(STOPS[stop])); }
  /** The same to anywhere, as near as the camera may go. */
  travel(to: { x: number; z: number; far: number }) { const l = limits(to.x), s = { x: l.x, z: clamp(to.z, l.z0, l.z1), far: clamp(to.far, l.near, l.far) }; this.look(); const from = { ...this.at }, d = Math.hypot(s.x - from.x, s.z - from.z); this.trip = { from, to: { x: s.x, z: s.z, far: s.far }, t: 0, long: clamp(1.6 + d / 90, 1.8, 7) }; }
  pan(dx: number, dz: number) { if (this.target) return; this.trip = undefined; this.x += dx; this.z += dz; this.keep(); }
  zoom(k: number) { if (this.target) { const l = this.room(this.target); this.close = clamp(this.close * k, l[0], l[1]); this.aimReach = this.close; } else { this.trip = undefined; this.far *= k; this.keep(); } }
  private eye(s: Seen) { const k = STANDINS[s.kind]; return !k ? 1.55 : s.y! > 0 && s.walker.speed > 1 ? k.view?.[1] ?? 0 : k.view?.[1] ?? Math.min(2.4, k.tall * 0.7); } // on the wing it is seen level
  /** Nearest and furthest the close view goes for an animal of this size. */
  private room(s: Seen): [number, number] { const k = STANDINS[s.kind]; if (!k) return [7.5, 17]; const l = k.view?.[0] ?? Math.max(k.front + k.back, s.y! > 0 ? k.wide * (s.walker.speed > 3 ? 2 : 1.5) : 0), m = clamp(1.4 / this.camera.aspect, 1, 1.8); return [clamp(l * 0.9, 2.2, 17) * m, clamp(l * 1.7, 5, 34) * m]; } // further back in a narrow window
  look(t?: Seen) { if (t === this.target) return; this.trip = undefined; if (t && STANDINS[t.kind] || this.close > 17 || this.close < 7.5) { const l = this.room(t ?? this.target!); this.close = clamp(t ? (l[0] + l[1]) / 2 : 11.5, l[0], l[1]); } if (!t && this.target) { this.x = this.target.walker.x; this.z = this.target.walker.z; this.far = Math.min(this.far, 48); this.keep(); this.at = { x: this.x, z: this.z, far: this.far }; } this.from = t && this.target ? undefined : (t ?? this.target); if (t && this.near < 0.05) { this.turn = this.aimTurn = this.clearest(t); this.reach = this.aimReach; this.spot.set(this.mid(t)[0], this.eye(t), this.mid(t)[1]); } this.target = t; if (t) this.from = t; this.wish = t ? 1 : 0; this.onTarget(t); }
  private mid(s: Seen): P { const k = STANDINS[s.kind], f = k ? (k.front - Math.min(k.back, k.front * 1.3)) / 2 : s.kind === 'baryonyx' ? 0.7 : 1.3; return [s.walker.x + Math.cos(s.walker.h) * f, s.walker.z - Math.sin(s.walker.h) * f]; }
  /** `px`, `py`: a place in the window. An event's own offsetX is wrong when the browser is zoomed. */
  pick(px: number, py: number) {
    const box = this.el.getBoundingClientRect(), ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(((px - box.left) / box.width) * 2 - 1, 1 - ((py - box.top) / box.height) * 2), this.camera); let best: Seen | undefined, d = Infinity; const c = new V3(), mid = (s: Seen) => Math.min(1.4, (STANDINS[s.kind]?.tall ?? 9) * 0.6);
    for (const s of this.herd()) for (const f of along(s.kind)) { c.set(s.walker.x + Math.cos(s.walker.h) * f, mid(s) + (s.y ?? 0) + s.walker.base + s.walker.air, s.walker.z - Math.sin(s.walker.h) * f); if (ray.ray.distanceSqToPoint(c) < 1.7) { const k = c.distanceTo(this.camera.position); if (k < d) { d = k; best = s; } } }
    return best;
  }
  /** The direction with the least in the way, as near to straight on as it can be. Where something is always in the way, the camera comes in nearer than it. */
  private clearest(t: Seen) {
    const [x, z] = this.mid(t); let best = this.aimTurn, low = Infinity;
    const s = STANDINS[t.kind], least = s?.front + s?.back < 4 ? this.room(t)[0] : 7.5; // a small animal may be seen from nearer
    for (const reach of [this.close, Math.max(least, this.close * 0.82), Math.max(least, this.close * 0.66)]) for (let a = -0.8; a <= 0.81; a += 0.1) {
      const dx = Math.sin(a), dz = Math.cos(a); let cost = (1 - reach / this.close) * 4 + Math.abs(a) * 0.5 + Math.abs(a - this.aimTurn) * 0.7;
      if (STANDINS[t.kind]) cost += 4 * Math.max(0, Math.abs(dx * Math.cos(t.walker.h) - dz * Math.sin(t.walker.h)) - 0.6); // straight from behind hides a Stegosaurus's plates
      const block = (px: number, pz: number, r: number) => { const k = (px - x) * dx + (pz - z) * dz; if (k < 1.5 || k > reach + 1.5) return; const off = Math.abs((px - x) * dz - (pz - z) * dx), want = r + 2.6 * (1 - k / (reach + 4)); if (off < want) cost += 4 * (1 - off / want) + 1; };
      for (const p of near(x, z)) block(p.x, p.z, TALL[p.kind]! * p.size); for (const o of this.herd()) if (o !== t) for (const f of [-3, 0, 3]) block(o.walker.x + Math.cos(o.walker.h) * f, o.walker.z - Math.sin(o.walker.h) * f, 1.6);
      if (cost < low) { low = cost; best = a; this.aimReach = reach; }
    }
    return best;
  }
  step(dt: number) {
    const k = 1 - Math.exp(-dt * 9), a = this.at, j = this.trip;
    if (j) { j.t = Math.min(1, j.t + dt / j.long); const u = smooth(0, 1, j.t), up = Math.sin(j.t * Math.PI) * Math.min(1, j.long / 5); this.x = a.x = lerp(j.from.x, j.to.x, u); this.z = a.z = lerp(j.from.z, j.to.z, u); this.far = a.far = lerp(lerp(j.from.far, j.to.far, u), 96, up * 0.75); if (j.t === 1) this.trip = undefined; }
    a.x += (this.x - a.x) * k; a.z += (this.z - a.z) * k; a.far += (this.far - a.far) * k;
    this.near = clamp(this.near + Math.sign(this.wish - this.near) * dt / 2.6, 0, 1); if (Math.abs(this.wish - this.near) < dt / 2.6) this.near = this.wish;
    const t = this.tilt(a.far), eye = new V3(a.x, Math.sin(t) * a.far, a.z + Math.cos(t) * a.far), aim = new V3(a.x, 0.8, a.z), c = this.camera;
    if (this.near > 0 && this.from) {
      const now = performance.now(); if (this.target && now > this.checked) { this.checked = now + 700; const w = this.clearest(this.target); if (Math.abs(w - this.aimTurn) > 0.15) this.aimTurn = w; }
      this.turn += (this.aimTurn - this.turn) * (1 - Math.exp(-dt * 0.9)); this.reach += (this.aimReach - this.reach) * (1 - Math.exp(-dt * 1.6)); const [x, z] = this.mid(this.from), q = 1 - Math.exp(-dt * (this.from.walker.speed > 3 ? 14 : 3)); this.spot.x += (x - this.spot.x) * q; this.spot.z += (z - this.spot.z) * q;
      const e = this.near, u = e * e * e * (e * (e * 6 - 15) + 10), w = this.from.walker, lift = (this.from.y ?? 0) + w.base + w.air * (this.from.y! > 0 ? 1 : 0.6), /* half-way up with a leap, so that it still looks like one */ low = new V3(this.spot.x + Math.sin(this.turn) * this.reach, Math.min(2.3, 0.75 + this.spot.y) + (lift < 0 ? Math.max(0, this.reach - 7) * 0.55 : (this.reach - 7) * 0.05) + Math.max(0, lift), this.spot.z + Math.cos(this.turn) * this.reach); // about the animal's own eye height, and never under water
      eye.lerp(low, u); eye.y = lerp(Math.sin(t) * a.far, low.y, smooth(0, 1, 1 - (1 - u) ** 1.35)); aim.lerp(new V3(this.spot.x, this.spot.y + lift, this.spot.z), smooth(0, 0.8, u));
    }
    c.position.copy(eye); this.aim.copy(aim); c.lookAt(aim); c.updateMatrixWorld();
  }
  /** Jump, no glide: for pictures. */
  set(o: { x?: number; z?: number; far?: number; target?: Seen; turn?: number; close?: number }) { if (o.target) { this.look(o.target); this.close = o.close ?? (STANDINS[o.target.kind] ? this.close : 11.5); this.reach = this.aimReach = this.close; this.near = 1; const [x, z] = this.mid(o.target); this.spot.set(x, this.eye(o.target), z); if (o.turn !== undefined) { this.turn = this.aimTurn = o.turn; this.reach = this.aimReach = this.close; this.checked = Infinity; } } else { this.look(); this.trip = undefined; this.near = this.wish = 0; this.x = this.at.x = o.x ?? 6; this.z = this.at.z = o.z ?? -4; this.far = this.at.far = o.far ?? 74; } }
}
