// The Archelon rowing at the surface, and hauling itself over sand: both front flippers row together while the back pair push, then everything rests on the belly while they swing forward, as the heaviest living sea turtle does. Each flipper is locked to one spot on the sand for the whole push. No drawing code.
import { D, Mover, RX, RY, RZ, TAU, add, clamp, limb, mix, qinv, qmul, rot, smooth, solve, sub, type Command, type Joint, type Limb, type Q, type V } from './motion.ts';

const { sin, cos, max, min, PI, exp, abs } = Math;
/** Seconds for one stroke, and the share of it spent pushing. */
const CYCLE = 2.2, PUSH = 0.5;
/** Seconds for one beat of the front flippers when it swims. */
const STROKE = 3.2;
/** Three tonnes lie a little way into the sand. */
const SINK = 0.045;
/** The furthest a front flipper can carry the body in one push, in metres. On a turn the outer one, 1.9 m out, travels further, so the body travels less. */
const REACH = 0.44;
/** Pace over a stroke, 1 on average: nothing while the flippers swing. */
const surge = (u: number) => (u < PUSH ? (2 / PUSH) * sin((PI * u) / PUSH) ** 2 : 0);

interface Paddle { ball: V; at: V; yaw: number; swing: boolean; u: number; age: number; from: V }
export class Crawler extends Mover {
  feet: Paddle[] = [];
  private legs: (Limb & { n: string[]; side: number; fore: boolean; tip: V; rest: V })[]; private look = { y: 0, p: 0, j: 0 }; private blink = 0; private nextBlink = 2; /** where it is in a swimming stroke, 0 to 1 */ private beat = 0;

  constructor(joints: Joint[], seed = 1) {
    super(joints, seed); this.phase = PUSH; const P = (n: string) => joints[this.names[n]].pos;
    this.legs = ['L', 'R'].flatMap((s) => [['thigh', 'shin', 'foot', 'toes'], ['arm', 'fore', 'hand', 'fingers']].map((n) => n.map((k) => k + s))).map((n, i) => { const tip = P(n[3]), side = tip[2] < 0 ? -1 : 1, fore = i % 2 === 1; return { ...limb(P(n[0]), P(n[1]), P(n[2])), n, side, fore, tip, rest: [tip[0] + (fore ? 0.03 : 0.04), 0, tip[2] - side * (fore ? 0.12 : 0.15)] as V }; });
    this.place(0, 0, 0);
  }

  place(x: number, z: number, h: number) { this.x = x; this.z = z; this.h = h; this.feet = this.legs.map((l) => { const p = this.toWorld(l.rest); return { ball: p, at: p, yaw: h, swing: false, u: 0, age: 9, from: p }; }); }

  /** Metres covered by one stroke at the present pace. */
  private get stride() { return this.speed * CYCLE; }

  protected move(dt: number, cmd: Command) {
    const ap = (a: number, b: number, r: number) => a + (b - a) * (1 - exp(-r * dt)); this.time += dt; this.beat = (this.beat + (dt / STROKE) * clamp(this.speed / 0.8, 0.5, 1.1)) % 1;
    this.look.y = ap(this.look.y, clamp(cmd.lookYaw ?? 0, -0.6, 0.6), 1); this.look.p = ap(this.look.p, clamp(cmd.lookPitch ?? 0, -0.2, 0.3), 1); this.look.j = ap(this.look.j, min(cmd.jaw ?? 0, 0.3), 4);
    this.blink = max(0, this.blink - dt); this.nextBlink -= dt; if (this.nextBlink <= 0) { this.blink = 0.5; this.nextBlink = 3 + 3 * (1 + this.drift(9)); }
    if (this.act.float > 0.5) { // off the bottom: nothing is locked to the ground, and it comes down again with every flipper at rest
      this.phase = PUSH; this.speed = ap(this.speed, cmd.speed, 0.7); this.turn = ap(this.turn, cmd.turn, 1.2); this.h += this.turn * dt; this.x += cos(this.h) * this.speed * dt; this.z -= sin(this.h) * this.speed * dt; this.place(this.x, this.z, this.h); return;
    }
    const go = cmd.speed > 0.02 || abs(cmd.turn) > 0.02; if (this.phase === PUSH) { this.turn = cmd.turn; this.speed = min(cmd.speed, max(0, REACH / CYCLE - abs(cmd.turn) * 1.9)); if (!go) return; } // pace and turn are chosen once a stroke; it stops only at the end of a push, resting on its belly
    const u0 = this.phase, u1 = min(u0 < PUSH ? PUSH : 1, u0 + dt / CYCLE), f = surge((u0 + u1) / 2); this.phase = u1;
    this.h += this.turn * f * dt; this.x += cos(this.h) * this.speed * f * dt; this.z -= sin(this.h) * this.speed * f * dt;
    this.feet.forEach((k, i) => {
      const l = this.legs[i], late = l.fore ? 0 : 0.03, a = PUSH + 0.02 + late, b = 0.97; k.age += dt;
      if (this.phase < a) { k.swing = false; k.u = 0; return; }
      if (!k.swing && this.phase < b) { k.swing = true; k.from = k.ball; }
      if (!k.swing) return;
      k.u = clamp((this.phase - a) / (b - a), 0, 1); const e = smooth(0, 1, k.u), to = this.toWorld([l.rest[0] + this.stride * 0.5, 0, l.rest[2]]), h = this.turn * CYCLE * 0.5, c = cos(h), s = sin(h), dx = to[0] - this.x, dz = to[2] - this.z, aim: V = [this.x + dx * c + dz * s, 0, this.z - dx * s + dz * c]; // where the middle of the next push will need it
      k.ball = [k.from[0] + (aim[0] - k.from[0]) * e, 0, k.from[2] + (aim[2] - k.from[2]) * e]; if (k.u >= 1) { k.swing = false; k.age = 0; }
    });
    if (this.phase >= 1) this.phase = 0;
  }

  protected pose(cmd: Command) {
    const { names: N, joints: J } = this, id = cmd.idle ?? 1, u = this.phase, live = clamp(this.stride / 0.5 + abs(this.turn) * 4, 0, 1), heave = live * (u < PUSH ? sin((PI * u) / PUSH) ** 2 : 0), br = 0.5 + 0.5 * sin((this.time * TAU) / 6.5), off = (n: string, d: V) => { this.t[N[n]] = add(sub(J[N[n]].pos, J[J[N[n]].parent].pos), d); };
    const lift = 0.055 * heave, pitch = 2.2 * D * live * (u < PUSH ? sin((PI * u) / PUSH) * cos((PI * u) / PUSH * 0.6) : 0), P = J[N.pelvis].pos, { act } = this, q = qmul(RZ(pitch + act.bow), RX(act.roll)); this.q[N.pelvis] = q; this.t[N.pelvis] = [P[0], P[1] + lift + 0.004 * br - SINK, 0];
    off('throat', [0, -0.012 * max(0, sin((this.time * TAU) / 2.6)) * id, 0]);
    // the neck reaches forward with each pull and sinks as it rests
    const y = this.look.y + 0.10 * id * this.drift(5), p = this.look.p + 0.03 * id * this.drift(7) + 0.10 * heave - pitch * 0.6 + 0.03 * br;
    (['neck1', 'neck2', 'neck3', 'head'] as const).forEach((n, i) => this.set(n, qmul(RY([0.22, 0.26, 0.26, 0.26][i] * y), qmul(RZ([0.30, 0.25, 0.20, 0.25][i] * p), RX(-0.06 * y)))));
    this.set('jaw', RZ(1.2 * D - this.look.j - 0.6 * D * br - 3 * D * heave)); // modelled 1.6 degrees open; it gapes a little as it heaves
    const tuck = (this.blink > 0 ? sin(PI * clamp(this.blink / 0.5, 0, 1)) : 0) * 92 * D; (['L', 'R'] as const).forEach((e, i) => { const s = sin((tuck * (i ? 1 : -1)) / 2); this.set('lid' + e, [0.995 * s, -0.1045 * s, 0, cos(tuck / 2)]); });
    const gz = clamp((cmd.lookYaw ?? 0) - this.look.y, -0.2, 0.2); for (const e of ['L', 'R']) this.set('eye' + e, qmul(RY(gz), RZ(0.05 * id * this.drift(8))));
    for (let i = 1; i <= 3; i++) this.set(`tail${i}`, qmul(RY(0.07 * id * this.drift(4 - i * 0.3) + 0.05 * live * sin(TAU * (u - 0.1 * i))), RZ(-pitch * 0.5)));
    this.fk(); this.over = 0;
    this.legs.forEach((l, i) => {
      const k = this.feet[i], c = this.toRoot(k.ball), scoop = l.fore ? 0 : act.dig, turn = this.time * 0.55 + (l.side > 0 ? 0.5 : 0), rise = k.swing ? sin(PI * smooth(0, 1, k.u)) : scoop * max(0, sin(TAU * turn)), lag = k.swing ? sin(TAU * k.u) : scoop * cos(TAU * turn), g = l.fore ? 1 : 0.8;
      c[0] -= 0.16 * scoop * cos(TAU * turn); c[2] += l.side * 0.10 * rise * scoop; // digging: one hind flipper after the other scoops sand and flings it back
      // it turns on the spot it is pressed to: reaching forward at the start of a push, trailing at the end
      const yaw = clamp((c[0] - l.rest[0]) * (l.fore ? 1.05 : 1.4), -0.6, 0.6), swing = qmul(RY(yaw * l.side), qmul(RX(-l.side * (0.20 * rise * g)), RZ(0.16 * rise)));
      const tip: V = [c[0], l.tip[1] - SINK * 0.6 + rise * (l.fore ? 0.20 : 0.10), c[2]], w = sub(tip, rot(swing, sub(l.tip, l.A))), [up, low, over] = solve(l, this.wp[N[l.n[0]]], w, rot(q, l.p0)); this.over = max(this.over, over);
      const root = this.wq[J[N[l.n[0]]].parent]; this.set(l.n[0], qmul(qinv(root), up)); this.set(l.n[1], qmul(qinv(up), low)); this.set(l.n[2], qmul(qinv(low), swing));
      this.set(l.n[3], qmul(RX(l.side * (0.30 * lag + 0.12 * rise) * g), RY(-l.side * 0.18 * lag * g)) as Q); k.at = this.toWorld([w[0], 0, w[2]]); k.yaw = this.h + yaw * l.side; // the thin end trails a little through the air
    });
    if (act.float > 0) { // the long front flippers beat together like wings, thin ends trailing; the hind pair only steer
      const k = act.float, wave = (lag: number) => sin(TAU * (this.beat - lag)), on = (n: string, to: Q) => this.set(n, mix(this.q[N[n]], to, k)); this.over *= 1 - k;
      for (const [s, side] of [['L', -1], ['R', 1]] as const) {
        on('arm' + s, qmul(RX(-side * (0.05 + 0.42 * wave(0) * (1 - side * this.turn))), RZ(0.30 * wave(-0.25)))); on('fore' + s, RX(-side * 0.10 * wave(0.08))); on('hand' + s, qmul(RX(-side * 0.16 * wave(0.16)), RZ(0.10 * wave(-0.15)))); on('fingers' + s, RX(-side * 0.20 * wave(0.24)));
        on('thigh' + s, qmul(RX(-side * 0.08 * wave(0.4)), RY(side * 0.9 * this.turn))); on('shin' + s, [0, 0, 0, 1]); on('foot' + s, RX(-side * 0.08 * wave(0.5))); on('toes' + s, RX(-side * 0.10 * wave(0.58)));
      }
      this.t[N.pelvis] = add(this.t[N.pelvis], [0, k * 0.03 * wave(0.3), 0]);
    }
    this.fk();
  }
}
