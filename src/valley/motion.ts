// Walking maths shared by every animal, no drawing code. Root frame: x forward, y up, z to the animal's right. Metres, seconds, radians.

export type V = [number, number, number];
export type Q = [number, number, number, number];
export interface Joint { name: string; parent: number; pos: V } // rest position in model space; no rest rotation
export interface Command { speed: number; turn: number; lookYaw?: number; lookPitch?: number; jaw?: number; idle?: number }

const { sin, cos, sqrt, min, max, PI, hypot } = Math;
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

/** Something with a skeleton that moves over the ground. */
export abstract class Mover {
  readonly names: Record<string, number> = {};
  readonly q: Q[]; readonly t: V[]; readonly s: V[]; // local pose for each joint
  readonly wq: Q[]; readonly wp: V[]; // the same in the root frame
  x = 0; z = 0; h = 0; speed = 0; turn = 0; phase = 0; time = 0; walk = 0;
  over = 0; // worst leg over-reach this step, for tests
  readonly joints: Joint[]; protected seed: number;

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
    this.pose(cmd);
  }
  toWorld(p: V): V { const c = cos(this.h), s = sin(this.h); return [this.x + p[0] * c + p[2] * s, p[1], this.z - p[0] * s + p[2] * c]; }
  protected toRoot(p: V): V { const c = cos(this.h), s = sin(this.h), a = p[0] - this.x, b = p[2] - this.z; return [a * c - b * s, p[1], a * s + b * c]; }
  /** Slow, never-repeating wander between about -1 and 1, different for each animal and k. */
  protected drift(k: number) { const t = this.time, s = this.seed * 7.31 + k * 2.17; return (sin(t * 0.37 + s) + 0.6 * sin(t * 0.83 + s * 1.7) + 0.35 * sin(t * 1.71 + s * 2.9)) / 1.6; }
  protected wrap(q: number) { return q - Math.floor(q); }
  protected set(n: string, q: Q) { this.q[this.names[n]] = q; }
  protected fk(from = 0) { for (let i = from; i < this.joints.length; i++) { const p = this.joints[i].parent; if (p < 0) { this.wq[i] = this.q[i]; this.wp[i] = this.t[i]; } else { this.wq[i] = qmul(this.wq[p], this.q[i]); this.wp[i] = add(this.wp[p], rot(this.wq[p], this.t[i])); } } }
}
