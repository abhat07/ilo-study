// The pterosaurs that fly: the Pteranodon soars on spread wings and stands on all fours with the wing fingers folded up; the small Rhamphorhynchus only flies. The wing is one sheet of skin held by the arm and a single long finger. No drawing code.
import { D, Mover, RX, RY, RZ, TAU, add, basis, clamp, lerp, limb, mix, mul, norm, part, qinv, qmul, rot, smooth, solve, sub, type Command, type Joint, type Limb, type Q, type V } from './motion.ts';

const { sin, cos, max, min, PI, exp } = Math;
/** Points on the sheet's back edge: name, the bone it goes with, the joint it is level with, and how much of that joint's bend it follows. Each long bone has its own pair, so the strip beside it stays flat; where the wing never folds, the two of a pair meet half-way, or a deep wingbeat leaves a step in the edge. */
const EDGE: [string, string, number][] = [['back1', 'fore', 0], ['back1b', 'fore', 0], ['back2', 'hand', 0], ['back2b', 'hand', 0], ['back3', 'wing1', 0], ['back3b', 'wing1', 0], ['back4', 'wing2', 0.5], ['back5', 'wing3', 0.5], ['back6', 'wing4', 0.5]];
/** How far the sheet's back edge draws in when folded, from the elbow to the last finger joint: the skin was springy. */
const DRAWN = [0.26, 0.22, 0.12, 0.12, 0.08, 0.10, 0.14, 0.18, 0.25];
const HAND = 0.035, HIPS = 0.55, PITCH = 42 * D, FOLD = 138 * D;

/** How an animal flies. Lengths in the code are the Pteranodon's; `size` scales them. */
export interface Flight {
  size: number; /** the balance point, ahead of and above the first joint, metres */ mid: V;
  /** seconds for one wingbeat, and for a round of beating and gliding; how long of that it beats */ beat: number; round: number; busy: number;
  /** how far each part swings, radians: shoulder, elbow, wrist, knuckle, and each of the three outer finger joints */ swing: [number, number, number, number, number]; /** how far the elbow and wrist close on the way up */ tuck: number;
  /** how fast it answers a turn or a change of pace, and how far it leans into one */ quick: number; lean: number; /** may stand with folded wings */ stands: boolean;
}
export const PTERANODON: Flight = { size: 1, mid: [0.33, 0.06, 0], beat: 1.25, round: 14, busy: 4.2, swing: [0.36, 0.10, 0.13, 0.10, 0.05], tuck: 1, quick: 1, lean: 1.35, stands: true };
/** A quicker beat, more of the time, and a long stiff tail that trails almost still behind. The arm is so short that most of the bend is spread along the finger. */
export const RHAMPHORHYNCHUS: Flight = { size: 1 / 3, mid: [0.125, 0.015, 0], beat: 0.46, round: 9, busy: 5, swing: [0.44, 0.07, 0.05, 0.06, 0.09], tuck: 0.8, quick: 2, lean: 0.9, stands: false };

export class Flyer extends Mover {
  /** 0 on the wing, 1 standing with its wings folded. */
  fold = 0; feet: { ball: V; yaw: number; swing: boolean; u: number; age: number }[] = []; // only while it stands: hands and feet, for the soft shade under them
  private arms: Limb[]; private legs: Limb[]; private look = { y: 0, p: 0, j: 0 }; private bank = 0; private flap = 0; private blink = 0; private nextBlink = 2; private clock: number; private first = true; private ground: (x: number, z: number) => number; private how: Flight;

  /** `ground`: height of the land at a place; left out, it is flat. */
  constructor(joints: Joint[], seed: number, ground: (x: number, z: number) => number = () => 0, how: Flight = PTERANODON) {
    super(joints, seed); this.ground = ground; this.how = how; if (!how.stands) this.fold = 0; const P = (n: string) => joints[this.names[n]].pos; this.clock = this.wrap(seed * 0.61) * how.round; if (!how.stands) this.phase = this.wrap(seed * 0.37);
    this.arms = ['L', 'R'].map((s) => limb(P('arm' + s), P('fore' + s), P('hand' + s))); this.legs = ['L', 'R'].map((s) => limb(P('thigh' + s), P('shin' + s), P('foot' + s))); this.pose({ speed: 0, turn: 0 });
  }

  place(x: number, z: number, h: number) { this.x = x; this.z = z; this.h = h; }
  /** How much higher the ground is at a point beside it than under its hips. */
  private rise(p: V) { const w = this.toWorld(p); return this.ground(w[0], w[2]) - this.ground(this.x, this.z); }
  /** The ground's height and tilt, `f` metres ahead of the hips or under one foot. */
  lie(f: number, ball?: V) { const g = 0.25, up = (a: number, b: number) => this.rise([a, 0, b]); return { y: ball ? this.ground(ball[0], ball[2]) : this.ground(this.x, this.z) + up(f, 0), q: qmul(RZ(Math.atan((up(f + g, 0) - up(f - g, 0)) / (2 * g))), RX(-Math.atan((up(f, g) - up(f, -g)) / (2 * g)))) }; }

  protected move(dt: number, cmd: Command) {
    const ap = (a: number, b: number, r: number) => a + (b - a) * (1 - exp(-r * dt)); this.time += dt; this.clock += dt;
    if (this.first) { this.first = false; this.fold = cmd.speed > 0 || !this.how.stands ? 0 : 1; this.speed = cmd.speed; } // it is met either flying or at rest; it never has to land
    this.fold = clamp(this.fold + (cmd.speed > 0 || !this.how.stands ? -dt : dt) / 2.5, 0, 1);
    this.speed = ap(this.speed, cmd.speed, 0.5); this.turn = ap(this.turn, cmd.turn, 1.6 * this.how.quick); this.bank = ap(this.bank, this.turn, 1.1 * this.how.quick);
    this.h += this.turn * dt; this.x += cos(this.h) * this.speed * dt; this.z -= sin(this.h) * this.speed * dt;
    const t = this.clock % this.how.round; this.flap = ap(this.flap, t < this.how.busy && this.act.under < 0.5 ? 1 : 0, (1.4 + 2 * this.act.under) * this.how.quick); this.phase = this.wrap(this.phase + dt / this.how.beat); // some beats (four slow ones for the Pteranodon), then a glide
    this.look.y = ap(this.look.y, clamp(cmd.lookYaw ?? 0, -0.8, 0.8), 1.4); this.look.p = ap(this.look.p, clamp(cmd.lookPitch ?? 0, -0.3, 0.3), 1.4); this.look.j = ap(this.look.j, min(cmd.jaw ?? 0, 0.3), 5);
    this.blink = max(0, this.blink - dt); this.nextBlink -= dt; if (this.nextBlink <= 0) { this.blink = 0.3; this.nextBlink = 2.6 + 2.2 * (1 + this.drift(9)); }
  }

  protected pose(cmd: Command) {
    const { names: N, joints: J, how } = this, k_ = how.size, [s0, s1, s2, s3, s4] = how.swing, id = cmd.idle ?? 1, f = smooth(0, 1, this.fold), air = 1 - f, u = this.phase, beat = (lag: number) => sin(TAU * (u - lag)) * this.flap * air, P = (n: string) => J[N[n]].pos;
    const br = sin((this.time * TAU) / 3.6) * id;
    // on the wing the root is its balance point, just behind the shoulders; standing it is under the hips
    const pitch = lerp(3 * D + 1.2 * D * id * this.drift(3) + 1.5 * D * beat(0.25), PITCH + 0.6 * D * br, f), lean = how.lean * this.bank * air + 0.05 * id * air * this.drift(2);
    this.q[N.pelvis] = qmul(RZ(pitch + this.act.bow), RX(this.act.roll - lean)); const mid = rot(this.q[N.pelvis], how.mid); this.t[N.pelvis] = [lerp(-mid[0], 0, f), lerp(-mid[1] - 0.05 * k_ * beat(0.2), HIPS + 0.004 * br, f), 0];
    // neck: drawn back a little in flight, raised in standing; the beak points where it is going
    const y = this.look.y * lerp(0.45, 1, f) + 0.9 * this.bank * air + 0.10 * id * this.drift(5), p = this.look.p + 0.05 * id * this.drift(7), up = [lerp(4, 20, f), lerp(2, 6, f), lerp(-1, -14, f), lerp(-4, -22, f)].map((v) => v * D), yaw = [0.16, 0.20, 0.22, 0.20];
    up.forEach((a, i) => this.set(`neck${i + 1}`, qmul(RY(yaw[i] * y), RZ(a + 0.15 * p)))); this.set('head', qmul(RY(0.22 * y), RZ(lerp(-1, -9, f) * D - pitch - up.reduce((a, b) => a + b, 0) - 0.4 * p + p)));
    this.set('jaw', RZ(-this.look.j - 0.5 * D * (1 + br) * f)); const shut = (this.blink > 0 ? sin(PI * clamp(this.blink / 0.3, 0, 1)) : 0) * 92 * D, gz = clamp((cmd.lookYaw ?? 0) - this.look.y, -0.25, 0.25);
    (['L', 'R'] as const).forEach((e, i) => { const s = sin((shut * (i ? 1 : -1)) / 2); this.set('lid' + e, [cos(8 * D) * s, -sin(8 * D) * s, 0, cos(shut / 2)]); this.set('eye' + e, qmul(RY(gz), RZ(0.05 * id * this.drift(8)))); });
    for (let i = 1; N['tail' + i] !== undefined; i++) this.set('tail' + i, qmul(RY(0.045 * id * this.drift(10) - 0.05 * this.bank), RZ((i === 1 ? -0.6 * pitch : 0) + 0.02 * id * this.drift(11) - 0.012 * beat(0.35 + i * 0.05)))); // stiffened by rods of bone: it only sways
    this.fk(); const down: V[] = [], fw = f * (1 - this.act.open); // folded wings may be held half open
    (['L', 'R'] as const).forEach((s, i) => {
      const side = i ? 1 : -1, lift = (a: number) => RX(-side * a), sweep = (a: number) => RY(-side * a), turnTo = (a: V, n: V, b: V, m: V): Q => { const z0 = norm(sub(n, mul(norm(a), n[0] * norm(a)[0] + n[1] * norm(a)[1] + n[2] * norm(a)[2]))), z1 = norm(sub(m, mul(norm(b), m[0] * norm(b)[0] + m[1] * norm(b)[1] + m[2] * norm(b)[2]))); return qmul(basis(norm(b), z1), qinv(basis(norm(a), z0))); };
      // ---- in the air: slow deep beats from the shoulder; the elbow and wrist give a little on the way up
      const inner = 0.10 * this.bank * side, rise = max(0, sin(TAU * (u + 0.25))) * this.flap, qa: Q[] = [qmul(lift(0.07 + inner + s0 * beat(0)), RZ(-0.12 * beat(0.25))), qmul(lift(-0.05 + s1 * beat(0.10)), sweep(0.14 * how.tuck * rise)), qmul(lift(-0.04 + s2 * beat(0.16)), sweep(-0.16 * how.tuck * rise)), qmul(lift(0.02 + s3 * beat(0.22)), sweep(0.16 * how.tuck * rise))];
      let q = qa;
      if (fw > 0) { // ---- on the ground: the knuckle stands under the shoulder, the long finger folds up behind
        const wa = this.wq[N.pelvis], S0 = this.wp[N['arm' + s]], at: V = [S0[0] + 0.13, 0, side * 0.27], K: V = [at[0], HAND + this.rise(at), at[2]], W: V = add(K, mul(norm([-0.16, 1, -side * 0.04]), 0.53)), [a, b] = solve(this.arms[i], S0, W, [-1, -0.35, side * 0.6]);
        down.push(at); const h = turnTo(sub(P('wing1' + s), P('hand' + s)), [0, 1, 0], sub(K, W), [-0.10, 0.05, side]), ql: Q[] = [qmul(qinv(wa), a), qmul(qinv(a), b), qmul(qinv(b), h), qmul(sweep(FOLD), lift(0.05))]; q = qa.map((x, k) => mix(x, ql[k], fw));
      }
      ['arm', 'fore', 'hand', 'wing1'].forEach((n, k) => this.set(n + s, q[k])); [2, 3, 4].forEach((k) => this.set(`wing${k}${s}`, qmul(lift(air * (0.02 + s4 * beat(0.20 + k * 0.05))), sweep(fw * 4 * D))));
      { // the front sheet folds flat against the arm: its edge draws in from the neck to the shoulder, and from the wrist rod to the forearm
        const A = P('arm' + s), E = P('fore' + s), F = P('front1' + s), G = P('front2' + s), along = norm(sub(P('hand' + s), E)), g = sub(G, E), run = g[0] * along[0] + g[1] * along[1] + g[2] * along[2], near = mul(along, run), qa_ = this.q[N['arm' + s]], base = P('pelvis');
        this.set('front1' + s, part(qa_, fw)); this.t[N['front1' + s]] = add(sub(A, base), rot(part(qa_, fw), mul(sub(F, A), lerp(1, 0.35, fw)))); this.t[N['front2' + s]] = add(near, mul(sub(g, near), lerp(1, 0.2, fw)));
      }
      this.set('rod' + s, sweep(-36 * D * fw)); this.set('claws' + s, RZ(0)); // the back edge: each point turns half-way with its joint, and is drawn in towards the bone as the wing folds
      EDGE.forEach(([e, n, bend], k) => { const b = e + s, L = P(n + s), par = P(J[J[N[b]].parent].name), half = part(this.q[N[n + s]], bend || (how.stands ? 0 : e.endsWith('b') ? -0.5 : 0.5)); this.set(b, half); this.t[N[b]] = add(sub(L, par), rot(half, add(mul(sub(P(b), L), lerp(1, DRAWN[k], fw)), [0, k_ * air * (0.015 * sin(TAU * (this.time * 0.9 - (Number(e[4]) - 1) * 0.13)) * id - 0.10 * beat(0.07 + Number(e[4]) * 0.05)), 0]))); });
      // ---- legs: trailed behind in flight, flat-footed under the hips on the ground
      let qt: Q = qmul(lift(0.05 * beat(0.3)), RZ(0)), qs: Q = [0, 0, 0, 1], qf: Q = RZ(0.06 * id * this.drift(4 + i));
      if (f > 0) { const wa = this.wq[N.pelvis], H = this.wp[N['thigh' + s]], at: V = [H[0] - 0.03, 0, side * 0.15], A: V = [at[0], 0.02 + this.rise(at), at[2]], [a, b] = solve(this.legs[i], H, A, [1, 0.15, side * 0.55]), g = turnTo([-1, 0, side * 0.15], [0, 1, 0], [1, -0.13, side * 0.22], [0, -1, 0]); down.push(add(at, [0.1, 0, 0])); qt = mix(qt, qmul(qinv(wa), a), f); qs = mix(qs, qmul(qinv(a), b), f); qf = mix(qf, qmul(qinv(b), g), f); }
      this.set('thigh' + s, qt); this.set('shin' + s, qs); this.set('foot' + s, qf);
    });
    this.fk(); this.feet = f < 1 ? [] : down.map((p) => ({ ball: this.toWorld(p), yaw: this.h, swing: false, u: 0, age: 9 }));
  }
}
