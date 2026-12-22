// The camera: a tilted view that always looks the same way, moved by dragging, scrolling or the keyboard, and a close look that glides down to one animal.
import * as THREE from 'three';
import { clamp, lerp, smooth, type Mover } from './motion';
import { plants, type P } from './river';

const V3 = THREE.Vector3, D = Math.PI / 180, NEAR = 24, FAR = 92;
export interface Seen { kind: string; walker: Mover }
const TALL: Partial<Record<string, number>> = { conifer: 1.2, treefern: 1.6, cycad: 1.5, snag: 1.2 }; // what can hide an animal, and how wide it is
export class Gaze {
  readonly camera = new THREE.PerspectiveCamera(32, 1, 0.3, 900);
  x = 6; z = -4; far = 74; // the wanted view
  target?: Seen; onTarget: (t?: Seen) => void = () => {};
  private at = { x: 6, z: -4, far: 74 }; private near = 0; private wish = 0; private from?: Seen; private turn = 0; private aimTurn = 0; private checked = 0; private spot = new V3(); private close = 11.5; private reach = 11.5; private aimReach = 11.5; // metres: wished, now, and the most there is room for
  constructor(private el: HTMLElement, private herd: () => Seen[]) {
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
    el.addEventListener('keydown', (e) => {
      const step = this.far * 0.08, k = e.key; if (k === 'Escape') this.look(); else if (k === 'ArrowLeft') this.pan(-step, 0); else if (k === 'ArrowRight') this.pan(step, 0); else if (k === 'ArrowUp') this.pan(0, -step); else if (k === 'ArrowDown') this.pan(0, step);
      else if (k === '+' || k === '=') this.zoom(0.88); else if (k === '-') this.zoom(1.14); else if (k === 'Enter') { const h = this.herd(); this.look(h[(h.indexOf(this.target!) + 1) % h.length]); } else return; e.preventDefault();
    });
  }
  private tilt(far: number) { return lerp(15, 25, smooth(NEAR, FAR, far)) * D; }
  pan(dx: number, dz: number) { if (this.target) return; this.x = clamp(this.x + dx, -58, 42); this.z = clamp(this.z + dz, -26, 42); }
  zoom(k: number) { if (this.target) { this.close = clamp(this.close * k, 7.5, 17); this.aimReach = this.close; } else this.far = clamp(this.far * k, NEAR, FAR); }
  look(t?: Seen) { if (t === this.target) return; if (!t && this.target) { this.x = clamp(this.target.walker.x, -58, 42); this.z = clamp(this.target.walker.z, -26, 42); this.far = Math.min(this.far, 48); this.at = { x: this.x, z: this.z, far: this.far }; } this.from = t && this.target ? undefined : (t ?? this.target); if (t && this.near < 0.05) { this.turn = this.aimTurn = this.clearest(t); this.reach = this.aimReach; this.spot.set(this.mid(t)[0], 1.55, this.mid(t)[1]); } this.target = t; if (t) this.from = t; this.wish = t ? 1 : 0; this.onTarget(t); }
  private mid(s: Seen): P { const f = s.kind === 'baryonyx' ? 0.7 : 1.3; return [s.walker.x + Math.cos(s.walker.h) * f, s.walker.z - Math.sin(s.walker.h) * f]; }
  /** `px`, `py`: a place in the window. An event's own offsetX is wrong when the browser is zoomed. */
  pick(px: number, py: number) {
    const box = this.el.getBoundingClientRect(), ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(((px - box.left) / box.width) * 2 - 1, 1 - ((py - box.top) / box.height) * 2), this.camera); let best: Seen | undefined, d = Infinity; const c = new V3();
    for (const s of this.herd()) for (const f of [-1.6, 0, 1.5, 3]) { c.set(s.walker.x + Math.cos(s.walker.h) * f, 1.4, s.walker.z - Math.sin(s.walker.h) * f); if (ray.ray.distanceSqToPoint(c) < 1.7) { const k = c.distanceTo(this.camera.position); if (k < d) { d = k; best = s; } } }
    return best;
  }
  /** The direction with the least in the way, as near to straight on as it can be. Where something is always in the way, the camera comes in nearer than it. */
  private clearest(t: Seen) {
    const [x, z] = this.mid(t); let best = this.aimTurn, low = Infinity;
    for (const reach of [this.close, Math.max(7.5, this.close * 0.82), Math.max(7.5, this.close * 0.66)]) for (let a = -0.8; a <= 0.81; a += 0.1) {
      const dx = Math.sin(a), dz = Math.cos(a); let cost = (1 - reach / this.close) * 4 + Math.abs(a) * 0.5 + Math.abs(a - this.aimTurn) * 0.7;
      const block = (px: number, pz: number, r: number) => { const k = (px - x) * dx + (pz - z) * dz; if (k < 1.5 || k > reach + 1.5) return; const off = Math.abs((px - x) * dz - (pz - z) * dx), want = r + 2.6 * (1 - k / (reach + 4)); if (off < want) cost += 4 * (1 - off / want) + 1; };
      for (const p of plants()) if (TALL[p.kind]) block(p.x, p.z, TALL[p.kind]! * p.size); for (const o of this.herd()) if (o !== t) for (const f of [-3, 0, 3]) block(o.walker.x + Math.cos(o.walker.h) * f, o.walker.z - Math.sin(o.walker.h) * f, 1.6);
      if (cost < low) { low = cost; best = a; this.aimReach = reach; }
    }
    return best;
  }
  step(dt: number) {
    const k = 1 - Math.exp(-dt * 9), a = this.at; a.x += (this.x - a.x) * k; a.z += (this.z - a.z) * k; a.far += (this.far - a.far) * k;
    this.near = clamp(this.near + Math.sign(this.wish - this.near) * dt / 2.6, 0, 1); if (Math.abs(this.wish - this.near) < dt / 2.6) this.near = this.wish;
    const t = this.tilt(a.far), eye = new V3(a.x, Math.sin(t) * a.far, a.z + Math.cos(t) * a.far), aim = new V3(a.x, 0.8, a.z), c = this.camera;
    if (this.near > 0 && this.from) {
      const now = performance.now(); if (this.target && now > this.checked) { this.checked = now + 700; const w = this.clearest(this.target); if (Math.abs(w - this.aimTurn) > 0.15) this.aimTurn = w; }
      this.turn += (this.aimTurn - this.turn) * (1 - Math.exp(-dt * 0.9)); this.reach += (this.aimReach - this.reach) * (1 - Math.exp(-dt * 1.6)); const [x, z] = this.mid(this.from), q = 1 - Math.exp(-dt * 3); this.spot.x += (x - this.spot.x) * q; this.spot.z += (z - this.spot.z) * q;
      const e = this.near, u = e * e * e * (e * (e * 6 - 15) + 10), low = new V3(this.spot.x + Math.sin(this.turn) * this.reach, 2.3 + (this.reach - 7) * 0.05, this.spot.z + Math.cos(this.turn) * this.reach); // about the animal's own eye height
      eye.lerp(low, u); eye.y = lerp(Math.sin(t) * a.far, low.y, smooth(0, 1, 1 - (1 - u) ** 1.35)); aim.lerp(this.spot, smooth(0, 0.8, u));
    }
    c.position.copy(eye); c.lookAt(aim); c.updateMatrixWorld();
  }
  /** Jump, no glide: for pictures. */
  set(o: { x?: number; z?: number; far?: number; target?: Seen; turn?: number; close?: number }) { if (o.target) { this.close = o.close ?? 11.5; this.look(o.target); this.near = 1; const [x, z] = this.mid(o.target); this.spot.set(x, 1.55, z); if (o.turn !== undefined) { this.turn = this.aimTurn = o.turn; this.reach = this.aimReach = this.close; this.checked = Infinity; } } else { this.look(); this.near = this.wish = 0; this.x = this.at.x = o.x ?? 6; this.z = this.at.z = o.z ?? -4; this.far = this.at.far = o.far ?? 74; } }
}
