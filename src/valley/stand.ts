// An animal that only stands: the Tanystropheus. Its feet never leave their places, so it takes no notice of speed or turn. It may stand on a slope: each foot at its own height, the body tipped to match. No drawing code; frame and shared maths are in motion.ts.
import { D, Mover, RX, RY, RZ, TAU, add, clamp, limb, qinv, qmul, rot, solve, sub, type Command, type Joint, type Limb, type Q, type V } from './motion.ts';

const { sin, cos, max, min, PI, exp, atan } = Math;
/** How the neck shares out a turn, from chest to head: mostly at the base and just behind the skull. Its bones are very long and few, so the middle hardly bends. */
const SHARE = [0.13, 0.12, 0.10, 0.07, 0.05, 0.04, 0.04, 0.05, 0.06, 0.08, 0.10, 0.16];

export class Stander extends Mover {
  feet: { ball: V; at: V; yaw: number; swing: boolean; u: number; age: number }[] = [];
  private legs: (Limb & { n: string[] })[]; private look = { y: 0, p: 0, j: 0 }; private blink = 0; private nextBlink = 1.5; private neck: string[];
  private ground: (x: number, z: number) => number; private foot: { A: V; q: Q }[] = []; private body = { y: 0, pitch: 0, q: [0, 0, 0, 1] as Q };

  /** `ground`: height of the land at a place; left out, it is flat. */
  constructor(joints: Joint[], seed = 1, ground: (x: number, z: number) => number = () => 0) {
    super(joints, seed); this.ground = ground; const P = (n: string) => joints[this.names[n]].pos;
    this.legs = ['L', 'R'].flatMap((s) => [['thigh', 'shin', 'foot', 'toes'], ['arm', 'fore', 'hand', 'fingers']].map((n) => n.map((k) => k + s))).map((n) => ({ ...limb(P(n[0]), P(n[1]), P(n[2])), n }));
    this.neck = [...SHARE.slice(1).map((_, i) => `neck${i + 1}`), 'head']; this.place(0, 0, 0);
  }

  place(x: number, z: number, h: number) {
    this.x = x; this.z = z; this.h = h;
    const up = (q: V) => { const p = this.toWorld(q); return this.ground(p[0], p[2]); }, tilt = (dx: number, dz: number): Q => qmul(RZ(atan(dx)), RX(-atan(dz))), B = this.legs.map((l) => this.joints[this.names[l.n[3]]].pos), y = B.map(up), mean = (a: number, b: number) => (a + b) / 2;
    this.foot = this.legs.map((l, i) => { // a flat sole on the slope under it
      const b: V = [B[i][0], 0, B[i][2]], g = 0.08, q = tilt((up(add(b, [g, 0, 0])) - up(add(b, [-g, 0, 0]))) / (2 * g), (up(add(b, [0, 0, g])) - up(add(b, [0, 0, -g]))) / (2 * g)); return { q, A: add([b[0], y[i], b[2]], rot(q, sub(l.A, b))) };
    });
    this.feet = B.map((b, i) => { const p = this.toWorld(b); return { ball: [p[0], p[1] + y[i], p[2]], at: this.toWorld(this.foot[i].A), yaw: h, swing: false, u: 0, age: 9 }; });
    const s = (mean(y[1], y[3]) - mean(y[0], y[2])) / (B[1][0] - B[0][0]), side = (mean(y[2], y[3]) - mean(y[0], y[1])) / (B[2][2] - B[0][2]); this.body = { y: mean(y[0], y[2]) - s * B[0][0], pitch: atan(s), q: tilt(s, side) };
  }

  /** The ground's height and tilt under the body, `f` metres ahead of the hips, or under one foot. */
  lie(f: number, ball?: V) { const b = this.body; return { y: ball ? this.ground(ball[0], ball[2]) : b.y + Math.tan(b.pitch) * f, q: b.q }; }

  protected move(dt: number, cmd: Command) {
    const ap = (a: number, b: number, r: number) => a + (b - a) * (1 - exp(-r * dt)); this.time += dt;
    this.look.y = ap(this.look.y, clamp(cmd.lookYaw ?? 0, -0.6, 0.6), 0.8); this.look.p = ap(this.look.p, clamp(cmd.lookPitch ?? 0, -0.14, 0.2), 0.8); this.look.j = ap(this.look.j, min(cmd.jaw ?? 0, 0.25), 4); // slow: a long light neck has a lot of leverage
    this.blink = max(0, this.blink - dt); this.nextBlink -= dt; if (this.nextBlink <= 0) { this.blink = 0.3; this.nextBlink = 3 + 2.4 * (1 + this.drift(9)); }
  }

  protected pose(cmd: Command) {
    const { names: N, joints: J } = this, id = cmd.idle ?? 1, br = 0.5 + 0.5 * sin((this.time * TAU) / 5.2), off = (n: string, d: V) => { this.t[N[n]] = add(sub(J[N[n]].pos, J[J[N[n]].parent].pos), d); };
    // weight drifts slowly over the four planted feet, against the neck's swing
    const b = this.body, { act } = this; this.q[N.pelvis] = qmul(b.q, RZ(act.bow)); this.t[N.pelvis] = add(add(rot(b.q, J[N.pelvis].pos), [0, b.y - act.drop, 0]), [0.007 * id * this.drift(2), -0.004 - 0.004 * id * this.drift(3) + 0.002 * br, 0.011 * id * this.drift(1) + 0.012 * this.look.y]);
    this.s[N.ribs] = [1 + 0.004 * br, 1 + 0.012 * br, 1 + 0.035 * br]; off('belly', [0, -0.004 * br, 0]); off('throat', [0, -0.003 * max(0, sin((this.time * TAU) / 2.3 + 1)), 0]);
    const y = this.look.y + 0.10 * id * this.drift(5), p = this.look.p + 0.025 * id * this.drift(7) - b.pitch * 0.9; // on a slope the neck still rises as it would on the flat
    this.neck.forEach((n, i) => this.set(n, qmul(RY(SHARE[i] * y + 0.006 * id * this.drift(20 - i * 0.12)), qmul(RZ(SHARE[i] * p * (i > 8 ? 1.6 : 0.8)), RX(-SHARE[i] * y * 0.12)))));
    this.set('jaw', RZ(1.5 * D - this.look.j - 0.4 * D * br)); // modelled 2.5 degrees open
    const tuck = (this.blink > 0 ? sin(PI * clamp(this.blink / 0.3, 0, 1)) : 0) * 92 * D; (['L', 'R'] as const).forEach((e, i) => { const s = sin((tuck * (i ? 1 : -1)) / 2); this.set('lid' + e, [0.988 * s, -0.156 * s, 0, cos(tuck / 2)]); }); // swings down round the skull's long axis
    const gz = clamp((cmd.lookYaw ?? 0) - this.look.y, -0.2, 0.2); for (const e of ['L', 'R']) this.set('eye' + e, qmul(RY(gz), RZ(0.05 * id * this.drift(8))));
    for (let i = 1; N[`tail${i}`] !== undefined; i++) this.set(`tail${i}`, RY(0.050 * id * this.drift(4 - i * 0.16) - 0.03 * this.look.y));
    this.fk(); this.over = 0;
    this.legs.forEach((l, i) => {
      const f = this.foot[i], [up, low, over] = solve(l, this.wp[N[l.n[0]]], f.A, rot(b.q, l.p0)); this.over = max(this.over, over); this.set(l.n[0], qmul(qinv(this.wq[J[N[l.n[0]]].parent]), up)); this.set(l.n[1], qmul(qinv(up), low)); this.set(l.n[2], qmul(qinv(low), f.q));
    });
    this.fk();
  }
}
