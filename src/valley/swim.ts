// Animals that swim near the surface and come up to breathe: the Elasmosaurus, the Plesiosaurus and the Liopleurodon row with four flippers, the Mosasaurus, the Ichthyosaurus, the Shonisaurus and the Metriorhynchus drive with the tail. The herd keeps each at one depth; the rise, tilt and breath happen here. No drawing code.
import { D, Mover, RX, RY, RZ, TAU, add, clamp, qmul, smooth, sub, type Command, type Joint, type V } from './motion.ts';

const { sin, cos, max, min, PI, exp } = Math;
/** `mid`: modelled height of the body's middle, which is put at the herd's depth. `rise`, `nose`: metres and radians it comes up to breathe. `flap`: how far fore and hind flippers beat, up and down. `wave`: sideways swing of each spine joint, and how far down the beat it comes. `arch`: radians the whole neck curves up, at depth and while it breathes. `level`: how far the head stays level as the body tilts. `recoil`: radians the body swings against the tail. `lid`: tilt of the skull, for the eyelids. `curl`: how far each tail joint bends into a turn; left out, a long tail's. `shut`: degrees that close the mouth from how it was modelled; left out, 1.2. `lean`: how far it banks into a turn; left out, 1.1. `glide`: how much smaller the beat gets while it breathes; left out, 0.35. */
export interface Stroke { mid: number; cycle: number; pace: number; rise: number; nose: number; every: number; flap: [number, number]; droop: [number, number]; twist: number; tuck: [number, number]; behind: number; heave: number; wave: Record<string, [number, number]>; neck: number[]; steer: number; arch: [number, number]; level: number; recoil: number; lid: number; curl?: number; shut?: number; lean?: number; glide?: number }
/** Four wings under water: the hind pair beat a third of a stroke after the front pair, in the water those have left. The neck stays nearly straight: its joints allowed little. */
export const ELASMOSAURUS: Stroke = { mid: 2, cycle: 3.4, pace: 1.2, rise: 0.5, nose: 2.6 * D, every: 21, flap: [0.37, 0.32], droop: [0.10, 0.07], twist: 0.34, tuck: [0, 0], behind: 0.33, heave: 0.03, wave: { tail1: [0.02, 0.1], tail2: [0.03, 0.2], tail3: [0.04, 0.3] }, neck: [0.10, 0.10, 0.09, 0.08, 0.08, 0.08, 0.08, 0.08, 0.09, 0.10, 0.12], steer: 2.2, arch: [-0.07, 0.17], level: 1, recoil: 0, lid: 4 * D };

/** Driven by the end of its tail, like a shark: the beat runs down the backbone and grows, the head hardly swings, and the paddles only steer. */
export const MOSASAURUS: Stroke = { mid: 2, cycle: 4.4, pace: 1.6, rise: 0.62, nose: 4.2 * D, every: 24, flap: [0.07, 0.05], droop: [0.05, 0.05], twist: 0.10, tuck: [0, 0], behind: 0.3, heave: 0.015,
  wave: { neck1: [0.012, 0.55], neck2: [0.014, 0.5], head: [0.016, 0.45], tail1: [0.035, 0.05], tail2: [0.05, 0.10], tail3: [0.06, 0.16], tail4: [0.07, 0.22], tail5: [0.08, 0.28], tail6: [0.09, 0.34], tail7: [0.10, 0.40], tail8: [0.11, 0.46], tail9: [0.12, 0.52] },
  neck: [0.30, 0.30, 0.40], steer: 1.4, arch: [0, 0.13], level: 0, recoil: 0.022, lid: 1 * D };

/** Built like a tuna: the front stays stiff and nearly all the swing is in the narrow end of the tail. Smaller, so the beat is quicker and it comes up more often. */
export const ICHTHYOSAURUS: Stroke = { mid: 2 / 3, cycle: 1.5, pace: 1.4, rise: 0.6, nose: 10 * D, every: 15, flap: [0.06, 0.04], droop: [0.05, 0.05], twist: 0.08, tuck: [0, 0], behind: 0.3, heave: 0.006,
  wave: { neck1: [0.006, 0.55], neck2: [0.008, 0.5], head: [0.012, 0.45], tail1: [0.02, 0.03], tail2: [0.03, 0.06], tail3: [0.04, 0.09], tail4: [0.055, 0.13], tail5: [0.07, 0.17], tail6: [0.08, 0.21], tail7: [0.085, 0.25], tail8: [0.075, 0.29], tail9: [0.03, 0.32] },
  neck: [0.15, 0.20, 0.40], steer: 0.6, arch: [0, 0.04], level: 0, recoil: 0.025, lid: 3 * D, curl: 0.18, shut: 1.7 };

/** A long tail with a low fluke: slow, wide sweeps that begin in the middle of the trunk and run its whole length, not the quick flick of the Ichthyosaurus. Its four long flippers barely move and hold it level. It rises like a whale, back awash. */
export const SHONISAURUS: Stroke = { mid: 3, cycle: 5.6, pace: 1.5, rise: 1, nose: 5.5 * D, every: 28, flap: [0.08, 0.06], droop: [0.04, 0.04], twist: 0.10, tuck: [0, 0], behind: 0.3, heave: 0.03,
  wave: { neck1: [0.008, 0.55], neck2: [0.010, 0.5], head: [0.014, 0.45], tail1: [0.047, 0.04], tail2: [0.068, 0.10], tail3: [0.088, 0.16], tail4: [0.108, 0.22], tail5: [0.121, 0.28], tail6: [0.128, 0.33], tail7: [0.121, 0.37], tail8: [0.095, 0.40], tail9: [0.054, 0.43] },
  neck: [0.12, 0.16, 0.24], steer: 0.7, arch: [0, 0.04], level: 0, recoil: 0.03, lid: 0, curl: 0.30, shut: 1.6, lean: 0.6 };

/** A crocodile's long tail with a fluke on the end: the chest and head stay steady, the swing starts at the hips and grows all the way back. The big hind paddles do the steering. */
export const METRIORHYNCHUS: Stroke = { mid: 2 / 3, cycle: 2, pace: 1.2, rise: 0.56, nose: 8 * D, every: 19, flap: [0.05, 0.07], droop: [0.04, 0.03], twist: 0.13, tuck: [0, 0], behind: 0.3, heave: 0.006,
  wave: { neck1: [0.008, 0.55], neck2: [0.010, 0.5], head: [0.014, 0.45], tail1: [0.03, 0.03], tail2: [0.05, 0.08], tail3: [0.07, 0.14], tail4: [0.09, 0.20], tail5: [0.105, 0.26], tail6: [0.115, 0.32], tail7: [0.115, 0.37], tail8: [0.10, 0.42], tail9: [0.06, 0.46] },
  neck: [0.15, 0.20, 0.35], steer: 0.7, arch: [0, 0.04], level: 0, recoil: 0.028, lid: 3 * D, curl: 0.24, shut: 2.1, lean: 0.6 };

/** Four wings again, but small and quick: a faster, deeper beat than the Elasmosaurus, and a shorter neck held almost straight. To breathe it floats up nearly level and glides, back awash and head just clear. */
export const PLESIOSAURUS: Stroke = { mid: 2 / 3, cycle: 2.1, pace: 1.1, rise: 0.28, nose: 6.3 * D, every: 17, flap: [0.42, 0.345], droop: [0.14, 0.105], twist: 0.36, tuck: [0, 0], behind: 0.33, heave: 0.014, wave: { tail1: [0.02, 0.1], tail2: [0.03, 0.18], tail3: [0.04, 0.26], tail4: [0.05, 0.34] }, neck: [0.12, 0.12, 0.11, 0.11, 0.11, 0.12, 0.13, 0.14], steer: 1.3, arch: [-0.04, 0.08], level: 1, recoil: 0, lid: 4 * D, shut: 1.8, lean: 0.4, glide: 0.75 };

/** Four wings on a heavy body: a slow, strong beat with the longer hind pair working as hard as the front. The neck is short and carries a head a quarter of the animal's length, so the head turns little and late. */
export const LIOPLEURODON: Stroke = { mid: 2, cycle: 2.9, pace: 1.15, rise: 0.42, nose: 7.4 * D, every: 18, flap: [0.36, 0.34], droop: [0.10, 0.08], twist: 0.34, tuck: [0, 0], behind: 0.33, heave: 0.022, wave: { tail1: [0.02, 0.1], tail2: [0.03, 0.18], tail3: [0.04, 0.26], tail4: [0.05, 0.34] }, neck: [0.16, 0.18, 0.20, 0.24], steer: 1.3, arch: [-0.02, 0.06], level: 0.6, recoil: 0, lid: 2 * D, shut: 2.8, lean: 0.35, glide: 0.6 };

export class Swimmer extends Mover {
  /** 0 at its usual depth, 1 with its back and head out of the water. */
  up = 0; readonly feet: never[] = []; // none on the ground: the shared measuring scripts ask
  /** Metres below its usual depth it keeps between breaths, and how far down it is now. `top`: it is wanted at the surface, for an act that breaks it. */
  dive = 0; deep = 0; top = false; private sink = 0;
  private g: Stroke; private neck: string[]; private spine: string[]; private look = { y: 0, p: 0, j: 0 }; private bend = 0; private blink = 0; private nextBlink = 2; private clock: number;

  constructor(joints: Joint[], seed: number, gait: Stroke) {
    super(joints, seed); this.g = gait; this.phase = this.wrap(seed * 0.37); this.clock = this.wrap(seed * 0.61) * gait.every;
    this.neck = [...gait.neck.slice(1).map((_, i) => `neck${i + 1}`), 'head']; this.spine = Object.keys(gait.wave); this.pose({ speed: 0, turn: 0 });
  }

  place(x: number, z: number, h: number) { this.x = x; this.z = z; this.h = h; }
  step(dt: number, cmd: Command) { super.step(dt, cmd); this.air -= this.deep; }
  /** Seconds it needs to come up; a deeper one takes longer between breaths. */
  private get climb() { return this.dive ? 3 + this.dive / 0.45 : 0; }

  protected move(dt: number, cmd: Command) {
    const ap = (a: number, b: number, r: number) => a + (b - a) * (1 - exp(-r * dt)); this.time += dt; const every = this.g.every + 2 * this.climb, go = dt * (1 - this.act.under), now = this.clock % every; if (now + go < every || this.deep < 0.12) this.clock += go; // no breath before it is up
    if (this.dive) { const up = this.top || now < 12.5 /* long enough after a breath to begin an act up here */ || now > every - this.climb; this.sink += (clamp(((up ? 0 : this.dive) - this.deep) * 0.8, -0.55, 0.55) - this.sink) * (1 - exp(-1.1 * dt)); this.deep = max(0, this.deep + this.sink * dt); }
    this.speed = ap(this.speed, cmd.speed, 0.6 + 1.8 * this.act.under); this.turn = ap(this.turn, cmd.turn, 0.9); this.bend = ap(this.bend, this.turn, 0.8);
    this.h += this.turn * dt; this.x += cos(this.h) * this.speed * dt; this.z -= sin(this.h) * this.speed * dt;
    const t = this.clock % every; this.up = smooth(0, 4, t) * smooth(11, 7, t); this.phase = this.wrap(this.phase + (dt / this.g.cycle) * clamp(this.speed / this.g.pace, 0.45, 1.2) * (1 - 0.25 * this.up)); // it glides a little as it breathes
    this.look.y = ap(this.look.y, clamp(cmd.lookYaw ?? 0, -0.4, 0.4), 0.7); this.look.p = ap(this.look.p, clamp(cmd.lookPitch ?? 0, -0.12, 0.12), 0.7); this.look.j = ap(this.look.j, min(cmd.jaw ?? 0, 0.3), 4);
    this.blink = max(0, this.blink - dt); this.nextBlink -= dt; if (this.nextBlink <= 0) { this.blink = 0.35; this.nextBlink = 3 + 2.6 * (1 + this.drift(9)); }
  }

  protected pose(cmd: Command) {
    const { names: N, joints: J, g, phase: u, up, act } = this, id = cmd.idle ?? 1, off = (n: string, d: V) => { this.t[N[n]] = add(sub(J[N[n]].pos, J[J[N[n]].parent].pos), d); }, beat = (lag: number) => sin(TAU * (u - lag)), row = clamp(this.speed / g.pace, 0.35, 1 + 0.5 * act.under) * (1 - (g.glide ?? 0.35) * up);
    const rising = (this.clock % (g.every + 2 * this.climb) < 5.5 ? 4 : -4) * up * (1 - up); // tilts up as it climbs, down as it sinks
    const pitch = g.nose * up + 1.4 * D * rising - clamp(0.75 * Math.atan2(this.sink, max(0.8, this.speed)), -this.deep / 9, this.deep / 9) /* never so steep that the tail breaks the surface */ + 0.5 * D * id * this.drift(3) * (1 - up), P = J[N.pelvis].pos;
    this.q[N.pelvis] = qmul(RZ(pitch + act.bow), RX(-(g.lean ?? 1.1) * this.bend + 0.02 * id * this.drift(2) + act.roll)); this.q[N.pelvis] = qmul(RY(g.recoil * row * beat(0)), this.q[N.pelvis]); this.t[N.pelvis] = [P[0], P[1] - g.mid + g.rise * up - g.heave * row * beat(0.25), 0]; // it leans into a turn
    const y = this.look.y + g.steer * this.bend + 0.16 * id * this.drift(5), p = this.look.p * (1 - 0.5 * up) + 0.02 * id * this.drift(7), n = this.neck.length, arch = g.arch[0] + (g.arch[1] - g.arch[0]) * up;
    this.neck.forEach((k, i) => { const w = g.wave[k] ?? [0, 0], s = g.neck[i], tip = i === n - 1; this.set(k, qmul(RY(s * y + 0.30 * s * id * this.drift(12 - i * 0.22) + w[0] * row * beat(w[1])), RZ(tip ? 0.7 * p - (pitch * 0.5 + arch * 0.8) * g.level + arch * (1 - g.level) * s : s * (0.3 * p + arch)))); }); // a slow curve runs down the neck; the head stays level
    for (const k of this.spine) if (!this.neck.includes(k)) this.set(k, RY(g.wave[k][0] * row * beat(g.wave[k][1]) - (g.curl ?? (g.recoil ? 0.55 : 0.35)) * this.bend));
    this.set('jaw', RZ((g.shut ?? 1.2) * D - this.look.j - 3 * D * up)); if (N.throat !== undefined) off('throat', [0, -0.012 * max(0, sin((this.time * TAU) / 2.4)) * id * (0.4 + up), 0]);
    const shut = (this.blink > 0 ? sin(PI * clamp(this.blink / 0.35, 0, 1)) : 0) * 92 * D; (['L', 'R'] as const).forEach((e, i) => { const s = sin((shut * (i ? 1 : -1)) / 2); this.set('lid' + e, [cos(g.lid) * s, -sin(g.lid) * s, 0, cos(shut / 2)]); });
    const gz = clamp((cmd.lookYaw ?? 0) - this.look.y, -0.2, 0.2); for (const e of ['L', 'R']) this.set('eye' + e, qmul(RY(gz), RZ(0.05 * id * this.drift(8))));
    // each flipper sweeps up and down like a wing; its thin end trails, and its front edge points the way it moves, which is what pushes it along
    ([['arm', 'hand', 'fingers'], ['thigh', 'foot', 'toes']] as const).forEach((leg, i) => { for (const [s, side] of [['L', -1], ['R', 1]] as const) {
      const lag = i * g.behind, a = g.flap[i] * row, inner = 1 - 0.8 * this.bend * side * (i ? 0.6 : 1), lift = (w: number) => RX(-side * w), back = RY(side * g.tuck[i]); // the flipper on the inside of a turn beats less
      this.set(leg[0] + s, qmul(back, qmul(lift(g.droop[i] + a * inner * beat(lag)), RZ(g.twist * row * sin(TAU * (u - lag) + PI / 2)))));
      this.set(leg[1] + s, qmul(lift(0.36 * a * beat(lag + 0.17)), RZ(0.30 * g.twist * row * sin(TAU * (u - lag - 0.10) + PI / 2)))); this.set(leg[2] + s, lift(0.42 * a * beat(lag + 0.26)));
    } });
    this.fk();
  }
}
