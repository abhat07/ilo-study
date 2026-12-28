// Walking maths shared by every animal, no drawing code. Root frame: x forward, y up, z to the animal's right. Metres, seconds, radians.

export type V = [number, number, number];
export type Q = [number, number, number, number];
export interface Joint { name: string; parent: number; pos: V } // rest position in model space; no rest rotation
export interface Command { speed: number; turn: number; lookYaw?: number; lookPitch?: number; jaw?: number; idle?: number; act?: Act }
/** What an act (habits.ts) adds to the usual pose. Radians, unless it says metres; a part left out is 0 and changes nothing. */
export interface Act {
  /** the whole body tips about the hips: + lifts the chest, and past a little the front feet too */ bow?: number; /** metres the body sinks on bent legs */ drop?: number; /** the trunk rolls over the feet */ roll?: number;
  /** raises the neck, shared along it; turns it left; the head alone: up, and tipped to one side */ neck?: number; turn?: number; head?: number; tilt?: number; jaw?: number;
  /** bends the tail left, passing down it like a wave; raises it */ wag?: number; lift?: number;
  /** free arms only: forwards and up; out to the sides */ arms?: number; spread?: number;
  /** the left front foot (or left foot): lifted, 0 to 1, and moved forwards, metres */ paw?: number; rake?: number;
  /** 0 to 1: legs folded back for swimming; folded wings held half open; the hind flippers dig */ float?: number; open?: number; dig?: number;
  /** a swimmer holds its breath and a flyer its wings, 0 to 1 */ under?: number;
  /** metres the whole animal is off the ground, or above its usual depth or height, and metres a second it travels while there. Not eased: a leap has its own timing */ up?: number; fwd?: number;
  /** height the mouth goes down to, metres from the ground the feet are on; `tip` is the mouth as modelled and `dip` the furthest the body bends to get there */ mouth?: number; tip?: V; dip?: Dip;
}
/** `pace`: how quickly it goes down, 1 for a big animal. */
export type Dip = Partial<Record<'bow' | 'drop' | 'neck' | 'head' | 'pace', number>>;
const PARTS = ['bow', 'drop', 'roll', 'neck', 'turn', 'head', 'tilt', 'jaw', 'wag', 'lift', 'arms', 'spread', 'paw', 'rake', 'float', 'open', 'dig', 'under'] as const;

const { abs, sin, cos, sqrt, min, max, PI, hypot } = Math;
export const TAU = PI * 2, D = PI / 180;
export const clamp = (v: number, a: number, b: number) => min(b, max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a: V): V => mul(a, 1 / (hypot(...a) || 1));
export const qmul = (a: Q, b: Q): Q => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const qinv = (q: Q): Q => [-q[0], -q[1], -q[2], q[3]];
export const rot = (q: Q, v: V): V => { const u: V = [q[0], q[1], q[2]], t = mul(cross(u, v), 2); return add(add(v, mul(t, q[3])), cross(u, t)); };
export const RX = (a: number): Q => [sin(a / 2), 0, 0, cos(a / 2)];
export const RY = (a: number): Q => [0, sin(a / 2), 0, cos(a / 2)]; // + turns the nose left
export const RZ = (a: number): Q => [0, 0, sin(a / 2), cos(a / 2)]; // + lifts the nose
/** Part of a rotation, taking the short way round. */
export const part = (q: Q, f: number): Q => { const s = q[3] < 0 ? -1 : 1, w = clamp(q[3] * s, -1, 1), a = Math.acos(w), k = a < 1e-5 ? f : sin(a * f) / sin(a); return [q[0] * s * k, q[1] * s * k, q[2] * s * k, cos(a * f)]; };
/** Part of the way from one turn to another. */
export const mix = (a: Q, b: Q, f: number): Q => qmul(a, part(qmul(qinv(a), b), f));
/** Rotation whose axes are x and z (y follows). */
export function basis(x: V, z: V): Q {
  const y = cross(z, x), m = [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]], t = m[0] + m[4] + m[8];
  if (t > 0) { const s = sqrt(t + 1) * 2; return [(m[7] - m[5]) / s, (m[2] - m[6]) / s, (m[3] - m[1]) / s, s / 4]; }
  if (m[0] > m[4] && m[0] > m[8]) { const s = sqrt(1 + m[0] - m[4] - m[8]) * 2; return [s / 4, (m[1] + m[3]) / s, (m[2] + m[6]) / s, (m[7] - m[5]) / s]; }
  if (m[4] > m[8]) { const s = sqrt(1 + m[4] - m[0] - m[8]) * 2; return [(m[1] + m[3]) / s, s / 4, (m[5] + m[7]) / s, (m[2] - m[6]) / s]; }
  const s = sqrt(1 + m[8] - m[0] - m[4]) * 2; return [(m[2] + m[6]) / s, (m[5] + m[7]) / s, s / 4, (m[3] - m[1]) / s];
}
/** Smooth curve through [x, y] keys. */
export function keys(k: [number, number][], x: number) {
  if (x <= k[0][0]) return k[0][1];
  const n = k.length - 1; if (x >= k[n][0]) return k[n][1];
  let i = 0; while (x > k[i + 1][0]) i++;
  const sl = (j: number) => (j <= 0 || j >= n ? 0 : (k[j + 1][1] - k[j - 1][1]) / (k[j + 1][0] - k[j - 1][0]));
  const h = k[i + 1][0] - k[i][0], t = (x - k[i][0]) / h, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * k[i][1] + (t3 - 2 * t2 + t) * h * sl(i) + (3 * t2 - 2 * t3) * k[i + 1][1] + (t3 - t2) * h * sl(i + 1);
}

/** A two-bone leg: hip, knee, ankle (or shoulder, elbow, wrist) as modelled. */
export interface Limb { H: V; K: V; A: V; a: number; b: number; u0: V; p0: V }
export function limb(H: V, K: V, A: V): Limb {
  const u0 = norm(sub(A, H)), f = sub(K, H), p0 = norm(sub(f, mul(u0, dot(f, u0))));
  return { H, K, A, a: hypot(...f), b: hypot(...sub(A, K)), u0, p0 };
}
/** Bend a leg to reach from H to A, knee towards `pole`. Gives the turn of the upper and lower bone, and how far A was out of reach. */
export function solve(l: Limb, H: V, A: V, pole: V): [Q, Q, number] {
  let d = sub(A, H), L = hypot(...d), over = 0; const top = (l.a + l.b) * 0.992; if (L > top) { over = L - top; L = top; } const u = norm(d); d = mul(u, L);
  const px = (l.a * l.a - l.b * l.b + L * L) / (2 * L), ph = sqrt(max(0, l.a * l.a - px * px)), po = norm(sub(pole, mul(u, dot(pole, u))));
  const K = add(H, add(mul(u, px), mul(po, ph))), n0 = norm(cross(l.u0, l.p0)), n1 = norm(cross(u, po)), turnTo = (a: V, b: V) => qmul(basis(norm(b), n1), qinv(basis(norm(a), n0)));
  return [turnTo(sub(l.K, l.H), sub(K, H)), turnTo(sub(l.A, l.K), sub(add(H, d), K)), over];
}

/** A foot, and the ground under it: height, slope along x and z now and when it has settled, and the place they were taken. */
interface Tread { at: V; ball: V; swing: boolean; y?: number; gx?: number; gz?: number; tx?: number; tz?: number; on?: V }
/** Lies flat on ground that rises this much along x and along z, for something that faces `h`. */
export const flatOn = (gx: number, gz: number, h: number): Q => { const a = cos(h), b = sin(h); return qmul(RZ(Math.atan(gx * a - gz * b)), RX(-Math.atan(gx * b + gz * a))); };
/** Something with a skeleton that moves over the ground. */
export abstract class Mover {
  readonly names: Record<string, number> = {};
  readonly q: Q[]; readonly t: V[]; readonly s: V[]; // local pose for each joint
  readonly wq: Q[]; readonly wp: V[]; // the same in the root frame
  x = 0; z = 0; h = 0; speed = 0; turn = 0; phase = 0; time = 0; walk = 0;
  over = 0; // worst leg over-reach this step, for tests
  readonly joints: Joint[]; protected seed: number;
  /** The act now, eased so that it can begin or break off at any moment. */
  readonly act = Object.fromEntries(PARTS.map((k) => [k, 0])) as Record<(typeof PARTS)[number], number>;
  /** Metres off the ground; the ground's own height under it, and how far the body tips with it; the ground's whole tilt, for the shade. Used where it is drawn. */
  air = 0; base = 0; lay: Q = [0, 0, 0, 1]; bed: Q = [0, 0, 0, 1];
  /** Height of the ground it walks on, at a place in the valley. Left out, all is flat at 0. */
  land?: (x: number, z: number) => number;
  /** How far down the mouth is on its way to `mouth`, 0 to 1. */
  low = 0; private lowV = 0; private dip: Dip = {}; private acting = false; private wave: number[] = [];

  constructor(joints: Joint[], seed: number) {
    this.joints = joints; this.seed = seed;
    joints.forEach((j, i) => { this.names[j.name] = i; });
    this.q = joints.map(() => [0, 0, 0, 1]); this.t = joints.map((j) => (j.parent < 0 ? [...j.pos] : sub(j.pos, joints[j.parent].pos)) as V); this.s = joints.map(() => [1, 1, 1]);
    this.wq = joints.map(() => [0, 0, 0, 1]); this.wp = joints.map((j) => [...j.pos] as V);
  }

  abstract place(x: number, z: number, h: number): void;
  protected abstract move(dt: number, cmd: Command): void;
  protected abstract pose(cmd: Command): void;

  step(dt: number, cmd: Command) {
    dt = min(dt, 0.1); const n = max(1, Math.ceil(dt * 125)); for (let i = 0; i < n; i++) this.move(dt / n, cmd); // small fixed-size steps keep the springs steady at any frame rate
    if (this.land) this.tread(dt, this.land);
    if (cmd.act?.fwd) this.carry(cmd.act.fwd * dt); this.ease(dt, cmd.act); this.pose(cmd); if (this.acting) this.gesture(dt);
  }
  /** Finds the ground under each foot: all the time in the air, but only once where it comes down, as `height` is slow. Then the sole rolls flat on it. */
  private tread(dt: number, land: (x: number, z: number) => number) {
    for (const f of (this as unknown as { feet: Tread[] }).feet) {
      if (f.swing) { f.y = land(f.at[0], f.at[2]); continue; }
      if (f.on !== f.ball) { const [x, , z] = f.ball, g = 0.2, first = !f.on; f.on = f.ball; f.y = land(x, z); f.tx = (land(x + g, z) - f.y) / g; f.tz = (land(x, z + g) - f.y) / g; if (first) { f.gx = f.tx; f.gz = f.tz; } }
      const k = 1 - Math.exp(-14 * dt); f.gx! += (f.tx! - f.gx!) * k; f.gz! += (f.tz! - f.gz!) * k;
    }
  }
  /** A foot worked out for flat ground, set on the slope under it: where it is from the body, and how the sole is tipped. */
  protected onto(f: Tread): { at: V; tip: Q } {
    const p = this.toRoot(f.at); if (!this.base && !f.y && !f.gx && !f.gz) return { at: p, tip: [0, 0, 0, 1] };
    const c = f.swing ? p : this.toRoot(f.ball), q = flatOn(f.gx ?? 0, f.gz ?? 0, this.h), back = qinv(this.lay);
    return { at: rot(back, add([c[0], (f.y ?? 0) - this.base, c[2]], rot(q, [p[0] - c[0], p[1], p[2] - c[2]]))), tip: qmul(back, q) };
  }
  /** Where the hips go when the body tips with the ground: they stay above the feet, all the way (1) or partly, instead of leaning away from the hill, and may sink a little (a share of their height, for each metre of slope, and a trace of it wherever the ground is uneven) so that every leg reaches. */
  protected upright(p: V, stay = 1, sink = 0): V { if (!this.base) return p; const u = rot(qinv(this.lay), [0, 1, 0]); return [p[0] + u[0] * p[1] * stay, p[1] * (1 + (u[1] - 1) * stay - (hypot(u[0], u[2]) + 0.025 * min(1, abs(this.base) * 5)) * sink), p[2] + u[2] * p[1] * stay]; }
  /** Moves the body and its feet together: only right while it is off the ground. */
  private carry(d: number) {
    const dx = cos(this.h) * d, dz = -sin(this.h) * d; this.x += dx; this.z += dz;
    for (const f of (this as unknown as { feet?: Record<string, unknown>[] }).feet ?? []) for (const [k, v] of Object.entries(f)) if (Array.isArray(v)) f[k] = [v[0] + dx, v[1], v[2] + dz];
  }
  private ease(dt: number, a?: Act) {
    this.air = a?.up ?? 0; if (!a && !this.acting) return;
    if (a?.dip) this.dip = a.dip;
    if (!a?.roll && abs(this.act.roll) > PI) this.act.roll -= Math.sign(this.act.roll) * TAU; // rolled right over: it is upright again, not wound up
    const k = 1 - Math.exp(-11 * dt), d = this.low, pace = this.dip.pace ?? 1, want = a?.mouth !== undefined && a.tip && this.names.head !== undefined ? clamp((this.reach(a.tip)[1] - a.mouth) * 2.2 / max(0.25, hypot(...a.tip) * 0.5), -0.6, 0.6) * pace : -0.55 * pace; // goes down until the mouth is there, and follows it
    this.lowV += (clamp(want, -d * 2.5, (1 - d) * 4) - this.lowV) * (1 - Math.exp(-5 * pace * dt)); this.low = clamp(d + this.lowV * dt, 0, 1);
    let sum = this.low; for (const p of PARTS) { const to = (a?.[p] ?? 0) + (p === 'bow' || p === 'drop' || p === 'neck' || p === 'head' ? (this.dip[p] ?? 0) * this.low : 0); this.act[p] += (to - this.act[p]) * k; sum += abs(this.act[p]); }
    this.acting = !!a || sum > 1e-4; if (!this.acting) { for (const p of PARTS) this.act[p] = 0; this.low = this.lowV = 0; this.wave = []; }
  }
  /** Where a point on the head, given as modelled, is now: in the root frame. */
  reach(tip: V): V { const i = this.names.head; return add(this.wp[i], rot(this.wq[i], sub(tip, this.joints[i].pos))); }
  /** Neck, head, jaw, tail and free arms, on top of the finished pose. The body and the feet that stand are part of each animal's own `pose`. */
  private gesture(dt: number) {
    const a = this.act, N = this.names, on = (n: string, q: Q) => { if (N[n] !== undefined) this.q[N[n]] = qmul(this.q[N[n]], q); }; let n = 0, m = 0; while (N[`neck${n + 1}`] !== undefined) n++; while (N[`tail${m + 1}`] !== undefined) m++;
    for (let i = 1; i <= n; i++) on(`neck${i}`, qmul(RY((a.turn * 0.9) / n), RZ(a.neck / n)));
    on('head', qmul(RY(a.turn * 0.1), qmul(RZ(a.head), RX(a.tilt)))); on('jaw', RZ(-a.jaw));
    let push = a.wag; for (let i = 0; i < m; i++) { const w = this.wave[i] ?? 0; push = this.wave[i] = w + (push - w) * (1 - Math.exp(-dt * 26)); on(`tail${i + 1}`, qmul(RY(-push / m), RZ(-a.lift / m))); }
    if (this.free) for (const [s, side] of [['L', -1], ['R', 1]] as const) { on('arm' + s, qmul(RX(-side * a.spread), RZ(a.arms))); on('fore' + s, RZ(a.arms * 0.35)); }
    this.fk();
  }
  /** Its arms carry no weight, so an act may move them. */
  protected free = false;
  toWorld(p: V): V { const c = cos(this.h), s = sin(this.h); return [this.x + p[0] * c + p[2] * s, p[1], this.z - p[0] * s + p[2] * c]; }
  protected toRoot(p: V): V { const c = cos(this.h), s = sin(this.h), a = p[0] - this.x, b = p[2] - this.z; return [a * c - b * s, p[1], a * s + b * c]; }
  /** Slow, never-repeating wander between about -1 and 1, different for each animal and k. */
  protected drift(k: number) { const t = this.time, s = this.seed * 7.31 + k * 2.17; return (sin(t * 0.37 + s) + 0.6 * sin(t * 0.83 + s * 1.7) + 0.35 * sin(t * 1.71 + s * 2.9)) / 1.6; }
  protected wrap(q: number) { return q - Math.floor(q); }
  protected set(n: string, q: Q) { this.q[this.names[n]] = q; }
  protected fk(from = 0) { for (let i = from; i < this.joints.length; i++) { const p = this.joints[i].parent; if (p < 0) { this.wq[i] = this.q[i]; this.wp[i] = this.t[i]; } else { this.wq[i] = qmul(this.wq[p], this.q[i]); this.wp[i] = add(this.wp[p], rot(this.wq[p], this.t[i])); } } }
}
