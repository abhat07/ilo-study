// Four-legged walking. The numbers here are the Triceratops's; the others are in gaits.ts. Frame and shared maths are in motion.ts.
// Feet are fixed to the ground in world space while they carry weight. Hips and chest each ride over their own pair of legs, and the trunk joins them.

import { D, Mover, RX, RY, RZ, TAU, add, clamp, keys, lerp, limb, mix, mul, part, qinv, qmul, rot, smooth, solve, sub, type Command, type Joint, type Limb, type V } from './motion.ts';

import { follow } from './walk.ts';

const { sin, cos, abs, min, max, PI, exp, atan2, hypot } = Math;
type Keys = [number, number][];

/** What differs between the back and front legs. Positions in metres from where the foot stands at rest, angles in degrees. */
const HIND = {
  names: ['hipA', 'hipB', 'thigh', 'kneeH', 'shin', 'ankleH', 'foot', 'toes'], heel: -0.33, tip: 0.33, // heel and hoof tips, measured from the toe hinge
  track: 0.93, mid: -0.09, lift: 0.075,
  peel: [[-0.78, -44], [-0.52, -20], [-0.26, 0]] as Keys, // heel lifting off by how far the foot has fallen behind, toes still down
  air: [[0, -38], [0.2, -50], [0.5, -27], [0.82, 3], [1, 5]] as Keys, curl: [[0, 38], [0.36, -6], [0.6, -12], [0.87, 0], [1, 0]] as Keys, // foot in the air, by share of the swing
};
const FORE: typeof HIND = {
  names: ['armA', 'armB', 'arm', 'elbowH', 'fore', 'wristH', 'hand', 'fingers'], heel: -0.24, tip: 0.24,
  track: 0.93, mid: 0.05, lift: 0.085,
  peel: [[-0.70, -42], [-0.46, -20], [-0.20, 0]],
  air: [[0, -36], [0.2, -52], [0.48, -40], [0.82, 0], [1, 4]], curl: [[0, 36], [0.36, -8], [0.6, -17], [0.87, 0], [1, 0]],
};
export const GAIT4 = {
  speed: 1, stride: 1.6, duty: 0.775, reach: 0.48, // reach: share of the planted distance that lies ahead of the foot's resting place
  pivot: 1.0, // turns about a point halfway between hips and shoulders
  crouch: 0.028, bob: 0.013, sway: [0.050, 0.058], roll: [3.4 * D, 2.6 * D], yaw: [3.2 * D, 2.2 * D], // [hips, chest]
  blade: 9.5 * D, nod: 1.5 * D,
  hind: HIND, fore: FORE,
  stand: [-0.13, 0.11, 0.15, -0.12], // resting feet are not quite level, as in the approved relaxed pose
  trunk: 1.9, least: 0.62, clock: 0.72, swing: [1.1, 0.3], astray: 0.16, out: 0.035, span: 1.2, arm: 0.6, spin: 0.2, // hips to chest; shortest stride; most strides a second; longest and shortest time a foot is up; how far off its place a standing foot may be; how far it swings out; a full step for the foot's roll; arm travel that swings the blade fully; how fast turning may change
  neck: { names: ['neck1', 'neck2', 'neck3', 'neck4', 'head'], share: [0.32, 0.28, 0.20, 0.12, 0.08], steady: [0.85, 0.5, 0.1, -0.15, -0.4], rest: [0, 0, 0, 0, 0] }, // where turning happens; how much of the chest's swing each takes out; how far each is raised from the model
  look: { yaw: 0.58, up: 0.10, less: 0.13 }, lid: [0.866, -0.5], jaw: 1.1 * D, flank: [0.03, 0.085, 0.03],
  tail: { quick: [11, 7.5], wander: 0.10, turn: 0.07, wave: 0.012 },
};
/** `stoop`: how much lower it stands than modelled, so that a front leg left far ahead when it stops still reaches the ground. `size`: for a small animal, how much smaller the fixed distances below are (1 if left out). `chew`: 0 for an animal that never chews; `sag`: how much a resting tail rises and sinks, less for one held near the ground (both 1 if left out). */
export type Gait4 = typeof GAIT4 & { stoop?: number; size?: number; chew?: number; sag?: number };
const ORDER = [0, 0.25, 0.5, 0.75]; // left hind, left front, right hind, right front

interface Leg extends Limb { B: V; side: number; front: boolean; nm: string; is: typeof HIND }
interface Foot { ball: V; at: V; from: V; to: V; yaw: number; yaw0: number; swing: boolean; u: number; q: number; age: number; span: number; toe: number; toe0: number; tip: number; tip0: number; load: number; over: number }

export class Walker4 extends Mover {
  /** 1 while the front feet are off the ground. */
  reared = 0;
  feet: Foot[] = []; readonly gait: Gait4; private readonly k: number;
  private leg: Leg[] = []; private tail: { y: number; p: number; vy: number; vp: number }[] = [];
  private look = { y: 0, p: 0, j: 0 }; private belly = { o: 0, v: 0, y: 0, vy: 0 }; private nod = { o: 0, v: 0 };
  private still = 1; private push = 0; private side = [0, 0]; private blink = 0; private nextBlink = 1.5; private started = false;

  constructor(joints: Joint[], seed = 1, gait: Gait4 = GAIT4) {
    super(joints, seed); this.gait = gait; this.k = gait.size ?? 1;
    for (const nm of ['L', 'R']) for (const is of [gait.hind, gait.fore]) {
      const P = (k: number) => joints[this.names[is.names[k] + nm]].pos;
      this.leg.push({ ...limb(P(2), P(4), P(6)), B: P(7), side: nm === 'R' ? 1 : -1, front: is === gait.fore, nm, is });
    }
    for (let i = 0; this.names[`tail${i + 1}`] !== undefined; i++) this.tail.push({ y: 0, p: 0, vy: 0, vp: 0 });
    this.place(0, 0, 0);
  }

  place(x: number, z: number, h: number) {
    this.x = x; this.z = z; this.h = h; this.speed = this.turn = this.walk = 0; this.started = false; this.still = 1;
    this.feet = this.leg.map((_, i) => { const b = this.toWorld(this.home(i, 0)); return { ball: b, at: b, from: b, to: b, yaw: h, yaw0: h, swing: false, u: 0, q: 0, age: 1, span: 0, toe: 0, toe0: 0, tip: 0, tip0: 0, load: 1, over: 0 }; });
    this.tail.forEach((s) => { s.y = h; s.p = s.vy = s.vp = 0; });
  }

  /** Middle of a foot's travel under the body; standing still, its resting place. */
  private home(i: number, w: number): V { const l = this.leg[i]; return [l.B[0] + lerp(this.gait.stand[i], l.is.mid, w), l.B[1], l.B[2] * lerp(1, l.is.track, w)]; }
  /** How the body moves over the ground at a point under it. */
  private flow(p: V): [number, number] { return [this.speed + this.turn * p[2], -this.turn * (p[0] - this.gait.pivot)]; }
  private pace(v: number) { return max(this.gait.least, this.gait.stride * (max(v, 0.02) / this.gait.speed) ** 0.5); }

  protected move(dt: number, cmd: Command) {
    const g = this.gait, ap = (a: number, b: number, r: number) => a + (b - a) * (1 - exp(-r * dt));
    this.time += dt; const v0 = this.speed;
    this.speed += clamp((cmd.speed - this.speed) * 1.8, -0.55, 0.4) * dt; if (cmd.speed === 0 && this.speed < 0.012) this.speed = 0;
    this.turn += clamp((cmd.turn - this.turn) * 2, -g.spin, g.spin) * dt; if (cmd.turn === 0 && abs(this.turn) < 0.003) this.turn = 0;
    const v = this.speed, eff = hypot(v, this.turn * g.pivot), moving = cmd.speed > 0.02 || abs(cmd.turn) > 0.02 || eff > 0.1;
    this.push = ap(this.push, clamp((v - v0) / dt, -1, 1), 2.6);
    const c0 = cos(this.h), s0 = sin(this.h); this.h += this.turn * dt; const c1 = cos(this.h), s1 = sin(this.h);
    this.x += g.pivot * (c0 - c1) + c1 * v * dt; this.z += -g.pivot * (s0 - s1) - s1 * v * dt;
    const go = smooth(0.03, 0.6, eff / g.speed); this.walk = ap(this.walk, moving ? max(0.25, min(1, eff / (g.speed * 0.85))) : 0, 3.5); this.still = ap(this.still, moving ? 0 : 1, 1.4);
    this.look.y = ap(this.look.y, cmd.lookYaw ?? 0, 1.7); this.look.p = ap(this.look.p, cmd.lookPitch ?? 0, 1.7); this.look.j = ap(this.look.j, min(cmd.jaw ?? 0, 0.1), 5);
    this.blink = max(0, this.blink - dt); this.nextBlink -= dt; if (this.nextBlink <= 0) { this.blink = 0.3; this.nextBlink = 3 + 2.4 * (1 + this.drift(9)); }

    const stride = this.pace(eff), duty = lerp(0.85, g.duty, smooth(0.3, 0.95, eff / this.k)), planted = stride * duty;
    // how far each planted foot can still fall behind, and how fast the clock must run so it lifts in time
    const at = this.feet.map((f) => this.toRoot(f.ball)), room = at.map((r, i) => { const m = this.home(i, go), [a, b] = this.flow(m), k = hypot(a, b) || 1; return planted * (1 - g.reach) + ((r[0] - m[0]) * a + (r[2] - m[2]) * b) / k; });
    const need = (phase: number) => max(...this.feet.map((f, i) => { const q = this.wrap(phase - ORDER[i]); return f.swing || q >= duty ? 0 : (duty - q) / max(0.12 * this.k, room[i]); }));
    if (moving && !this.started) { // set off with the foot that leaves the others the most room
      let best = Infinity; ORDER.forEach((o) => { const p = duty - 0.02 + o, n = need(p); if (n < best) { best = n; this.phase = p; } });
      this.started = true; this.feet.forEach((f, i) => { f.q = this.wrap(this.phase - ORDER[i]); });
    }
    if (!moving) this.started = false;
    const rate = moving ? min(g.clock, eff * max(1 / stride, need(this.phase))) : 0, dp = rate * dt; this.phase += dp;

    this.feet.forEach((f, i) => {
      const l = this.leg[i], q = this.wrap(this.phase - ORDER[i]), free = this.feet.every((o) => !o.swing), hm = this.home(i, go);
      if (moving) f.q = q;
      const astray = !moving && v < 0.05 && hypot(at[i][0] - hm[0], at[i][2] - hm[2]) > g.astray;
      if (!f.swing && free && f.age > 0.02 && ((moving && q >= duty && q < 0.97) || astray)) { f.swing = true; f.u = 0; f.from = [...f.at]; f.toe0 = f.toe; f.tip0 = f.tip; f.yaw0 = f.yaw; f.span = 0; }
      if (f.swing) {
        const late = q < 0.5, du = moving ? clamp(late ? dt / g.swing[1] : ((1 - f.u) * dp) / max(1e-3, 1 - q), dt / g.swing[0], dt / g.swing[1]) : dt / 0.8; f.u = min(1, f.u + du);
        const left = ((1 - f.u) * dt) / du, h2 = this.h + this.turn * left, mh = this.h + (this.turn * left) / 2, [a, b] = this.flow(hm), k = hypot(a, b) || 1, ahead = moving ? planted * g.reach * smooth(0, 0.12 * this.k, eff) : 0;
        // where the body will be when the foot comes down
        const px = this.x + g.pivot * cos(this.h) + cos(mh) * v * left - g.pivot * cos(h2), pz = this.z - g.pivot * sin(this.h) - sin(mh) * v * left + g.pivot * sin(h2), tx = hm[0] + (a / k) * ahead, tz = hm[2] + (b / k) * ahead;
        if (f.u < 0.85 || f.span === 0) f.to = [px + tx * cos(h2) + tz * sin(h2), l.B[1], pz - tx * sin(h2) + tz * cos(h2)]; // settled before the foot comes down
        const to = f.to; if (f.span === 0) f.span = max(0.05, hypot(to[0] - f.from[0], to[2] - f.from[2]));
        const u = f.u, big = clamp(f.span / g.span, 0.3, 1), r = min(1, u / 0.95), e = r * r * (3 - 2 * r) + 0.25 * r * (1 - r) ** 2, fade = 1 - smooth(0, 0.45, u), arc = (kk: Keys, now: number, was: number) => lerp(0, keys(kk, u) * D, now) + (was - kk[0][1] * D * now) * fade;
        f.toe = arc(l.is.air, big, f.toe0); f.tip = f.toe + arc(l.is.curl, big, f.tip0 - f.toe0); f.yaw = lerp(f.yaw0, h2, smooth(0.05, 0.95, u));
        const out = l.side * g.out * big * sin(PI * u) ** 2, lift = l.is.lift * lerp(0.6, 1, big) * sin(PI * u ** 0.85) ** 1.1;
        const back = this.heelRoll(l, f.toe) * smooth(0.6, 1, u);
        f.at = [lerp(f.from[0], to[0], e) + out * sin(this.h) + back * cos(f.yaw), l.B[1] + this.clear(l, f.toe, f.tip) + lift, lerp(f.from[2], to[2], e) + out * cos(this.h) - back * sin(f.yaw)];
        if (u >= 1) { f.swing = false; f.u = 0; f.ball = to; f.age = 0; f.toe0 = f.toe; }
      }
      if (!f.swing) {
        f.age += dt; const p = this.toRoot(f.ball), set = f.toe0 * (1 - smooth(0, 0.16, f.age)); // the foot rolls flat, then the heel leaves the ground while the toes stay
        const peel = keys(l.is.peel, p[0] - l.B[0]) * D; f.toe = peel + set; f.tip = set; const back = this.heelRoll(l, set); f.at = [f.ball[0] + back * cos(f.yaw), l.B[1] + this.clear(l, set, set), f.ball[2] - back * sin(f.yaw)];
      }
      f.load = ap(f.load, f.swing ? 0 : 1, f.swing ? 9 : 7);
    });
    // standing, or between steps: lean towards the pair of feet that is carrying more
    for (const e of [0, 1]) this.side[e] = ap(this.side[e], (this.feet[2 + e].load - this.feet[e].load) * (1 - this.walk), 4);

    const c = this.cycle(), base = this.h + c.hips.yaw * 0.6 + this.still * 0.17 * this.drift(3) - this.turn * 0.25; let y = base, p = c.pitch * -1.2 + this.push * -0.05;
    this.tail.forEach((s, i) => { // each piece chases the one before it, a little late
      const w = lerp(g.tail.quick[0], g.tail.quick[1], i / (this.tail.length - 1)), bend = this.still * g.tail.wander * this.drift(4 + i * 0.14) - this.turn * g.tail.turn + g.tail.wave * this.walk * sin(this.phase * TAU - 0.9 - i * 0.25), sag = (g.sag ?? 1) * 0.014 * this.still * this.drift(11 + i * 0.15) + 0.006 * this.walk * cos(2 * this.phase * TAU - 1 - i * 0.3);
      s.vy += (w * w * (y + bend - s.y) - 2 * 0.55 * w * s.vy) * dt; s.y += s.vy * dt; s.vp += (w * w * (p + sag - s.p) - 2 * 0.6 * w * s.vp) * dt; s.p += s.vp * dt; y = s.y; p = s.p;
    });
    const b = this.belly, mid = (c.hips.bob + c.chest.bob) / 2, vy = (mid - b.y) / dt, acc = clamp((vy - b.vy) / dt, -4, 4); b.y = mid; b.vy = vy; b.v += (-100 * b.o - 5 * b.v - acc) * dt; b.o = clamp(b.o + b.v * dt, -0.03 * this.k, 0.03 * this.k);
    const n = this.nod, aim = -g.nod * cos(2 * c.f - 0.9) * this.walk + 0.05 * this.push; n.v += (81 * (aim - n.o) - 2 * 0.6 * 9 * n.v) * dt; n.o += n.v * dt; // the heavy head follows a little late
  }

  /** Lowest the toe hinge may be without heel or hooves going through the ground. */
  private clear(l: Leg, toe: number, tip: number) { const h = l.B[1]; return max(0, -(l.is.heel * sin(toe) - h * cos(toe)) - h, -(l.is.tip * sin(tip) - h * cos(tip)) - h); }

  /** A foot landing toes-up rolls about its heel: how far that puts the toe hinge from where it ends up. */
  private heelRoll(l: Leg, toe: number) { return toe > 0 ? l.is.heel * (1 - cos(toe)) - l.B[1] * sin(toe) : 0; }

  /** Body movement that follows the steps. The left foot of each pair lands at 0, the right half a turn later; the front pair a quarter turn after the back. */
  private cycle() {
    const g = this.gait, w = this.walk, sl = this.still, m = (g.duty / 2) * TAU, lean = sl * Math.tanh(2.2 * this.drift(1)), h = this.phase * TAU, f = h - ORDER[1] * TAU, soft = lerp(0.5, 1, w);
    const end = (a: number, e: 0 | 1) => ({
      bob: g.bob * cos(2 * (a - m)) * w - g.crouch * (e ? 1 : 0.7) * w - (g.stoop ?? 0) * (1 - w) - 0.008 * this.k * abs(lean) - (e ? 0.02 * max(0, -this.push) : 0.02 * max(0, this.push)) * this.k, // weight goes to the front when pulling up
      sway: -g.sway[e] * cos(a - m) * w * soft + (e ? -0.026 : 0.045) * this.k * lean + 0.05 * this.k * this.side[e],
      roll: g.roll[e] * cos(a - m + 0.2) * w * soft - (e ? -0.012 : 0.022) * lean, yaw: -g.yaw[e] * cos(a - 0.25) * w * soft,
    });
    const hips = end(h, 0), chest = end(f, 1), L = g.trunk;
    return { hips, chest, f, h, pitch: (chest.bob - hips.bob) / L, line: atan2(hips.sway - chest.sway, L), bend: this.turn * 0.5 };
  }

  protected pose(cmd: Command) {
    const { names: N, walk: w, still: sl, act } = this, c = this.cycle(), J = this.joints, breath = sin((this.time * TAU) / lerp(5.6, 3.8, w)), id = (cmd.idle ?? 1) * sl;
    // pelvis on the line between hips and chest, plus its own swing; the spine turns that into the chest's swing
    const y0 = c.line + c.hips.yaw - c.bend / 2, y1 = c.line + c.chest.yaw + c.bend / 2, X = (n: string) => J[N[n]].pos[0];
    // the middle of the trunk swings the other way, so that turning the hips does not throw the chest sideways
    const a = X('spine1') - X('pelvis'), b = X('spine3') - X('spine1'), ym = (y0 + y1) / 2 - (c.hips.yaw + c.chest.yaw) / 2 - (c.hips.yaw * a) / b, bends = [ym - y0, (y1 - ym) * 0.55, (y1 - ym) * 0.45], share = [0.42, 0.33, 0.25];
    this.t[N.pelvis] = this.upright([0.010 * this.k * cos(2 * c.h) * w, J[N.pelvis].pos[1] + c.hips.bob - act.drop, c.hips.sway], 0.5, 0.5); this.q[N.pelvis] = qmul(RY(y0), qmul(RZ(c.pitch + act.bow), RX(c.hips.roll + act.roll)));
    ['spine1', 'spine2', 'spine3'].forEach((n, i) => this.set(n, qmul(RY(bends[i]), qmul(RZ(-0.0025 * breath), RX((c.chest.roll - c.hips.roll) * share[i])))));
    const br = 0.5 + 0.5 * breath, k = lerp(0.020, 0.016, w); this.s[N.ribs] = [1 + k * 0.15 * br, 1 + k * 0.5 * br, 1 + k * 1.7 * br]; this.t[N.belly] = add(sub(J[N.belly].pos, J[J[N.belly].parent].pos), [0, this.belly.o - 0.010 * this.k * br, (c.hips.sway + c.chest.sway) * -0.22]);

    // neck and head: the frill stops it looking up far, least of all when turned, and it turns mostly from the base of the neck so that the frill clears the shoulders (frill.py). Shared aim, most of the chest's swing taken out again, and the nod
    const g = this.gait, ly = g.look.yaw * Math.tanh((this.look.y + this.turn * 0.9 + id * 0.24 * Math.tanh(1.8 * this.drift(5)) + 0.02 * w * this.drift(6)) / g.look.yaw), top = g.look.up - g.look.less * abs(ly), lp0 = this.look.p + id * 0.085 * this.drift(7), lp = lp0 > top - 0.06 ? top - 0.06 * exp(-(lp0 - top + 0.06) / 0.06) : lp0, sh = g.neck.share, steady = g.neck.steady, rest = g.neck.rest; // the base of the neck cancels the chest's swing, so the head travels straight
    g.neck.names.forEach((n, i) => this.set(n, qmul(RY(sh[i] * ly - steady[i] * y1), qmul(RZ(sh[i] * (lp - c.pitch * 0.7) + (i > sh.length - 3 ? 0.35 : 0.1) * this.nod.o + rest[i]), RX(-sh[i] * (c.chest.roll * 0.8 + ly * 0.10))))));
    this.t[N.throat] = add(sub(J[N.throat].pos, J[J[N.throat].parent].pos), [0, -0.008 * this.k * max(0, sin((this.time * TAU) / 2.3 + 1)) * lerp(1, 0.5, w), 0]);
    // chewing in bouts while it stands; the jaw is modelled 1.5 degrees open and never shuts further than that
    const chew = (g.chew ?? 1) * id * smooth(0.05, 0.35, this.drift(13)), bite = 0.5 - 0.5 * cos(this.time * TAU * 0.95); this.set('jaw', qmul(RY(0.022 * chew * sin(this.time * TAU * 0.95)), RZ(g.jaw - max(this.look.j, chew * 0.055 * bite) - 0.4 * D * br)));
    const tuck = (this.blink > 0 ? sin(PI * clamp(this.blink / 0.3, 0, 1)) : 0) * 92 * D; (['L', 'R'] as const).forEach((e, i) => { const s = sin((tuck * (i ? 1 : -1)) / 2); this.set('lid' + e, [g.lid[0] * s, g.lid[1] * s, 0, cos(tuck / 2)]); }); // swings down round the skull's long axis
    const gz = clamp((cmd.lookYaw ?? 0) - this.look.y, -0.2, 0.2); for (const e of ['L', 'R']) this.set('eye' + e, qmul(RY(gz), RZ(0.05 * id * this.drift(8))));

    // the shoulder blade swings with the arm, which is most of what lets so short a leg take a long step
    const on = this.feet.map((f) => this.onto(f)), at = on.map((o) => o.at), off = this.reared = smooth(0.05, 0.22, act.bow); // tipped back this far, the front feet are off the ground
    at[1] = add(at[1], [act.rake, act.paw * 0.3 * this.leg[1].H[1] / 1.4, 0]);
    this.leg.forEach((l, i) => { if (!l.front) return; const n = N['blade' + l.nm], f = this.feet[i]; this.q[n] = RZ(this.gait.blade * clamp((at[i][0] - l.B[0]) / this.gait.arm, -1.15, 1.15)); this.t[n] = add(sub(J[n].pos, J[J[n].parent].pos), [0, (0.022 * (f.load - 1) * w + 0.008 * w) * this.k, 0]); });
    this.leg.forEach((l, i) => { if (l.front) return; const n = N['flank' + l.nm], knee = clamp((at[i][0] - l.B[0]) / (0.5 * this.k), 0, 1), elbow = clamp((this.leg[i + 1].B[0] - at[i + 1][0]) / (0.5 * this.k), 0, 1); this.t[n] = add(sub(J[n].pos, J[J[n].parent].pos), [-this.gait.flank[0] * elbow, 0, l.side * (this.gait.flank[1] * elbow + this.gait.flank[2] * knee * elbow)]); });
    this.fk();
    this.over = 0;
    this.feet.forEach((f, i) => {
      const l = this.leg[i], nm = l.nm, n = l.is.names, up = J[N[n[2] + nm]].parent, pw = this.wq[up], H = this.wp[N[n[2] + nm]], yaw = f.yaw - this.h;
      let met = qmul(on[i].tip, qmul(RY(yaw), RZ(f.toe - (i === 1 ? 0.7 * act.paw : 0)))), A = add(at[i], rot(met, sub(l.A, l.B)));
      if (l.front && off > 0) { const hang = qmul(pw, RZ(-0.45 * act.bow)), to = add(H, mul(rot(hang, sub(l.A, l.H)), 0.86)); A = [lerp(A[0], to[0], off), lerp(A[1], to[1], off), lerp(A[2], to[2], off)]; met = mix(met, qmul(hang, RZ(-0.55)), off); } // they hang from the chest, wrists loose
      let [th, shn, over] = solve(l, H, A, rot(qmul(pw, RY(yaw * 0.5)), l.p0));
      if (act.float > 0) { const k = act.float, stroke = 0.16 * sin(this.time * 2.6 + i * 2.4); th = mix(th, qmul(pw, RZ(-1.15 + stroke)), k); shn = mix(shn, qmul(pw, RZ(-1.4 + stroke * 1.3)), k); met = mix(met, qmul(pw, RZ(-1.6 + stroke)), k); over *= 1 - k; } // swimming: legs back along the body
      f.over = over; this.over = max(this.over, over);
      const lt = qmul(qinv(pw), th), ls = qmul(qinv(th), shn), lf = qmul(qinv(shn), met);
      let third = part(lt, 1 / 3), two = part(lt, 2 / 3);
      if (l.front) { // from the chest: arm and blade together
        const s = this.wq[N.spine3], all = qmul(qinv(s), th), j = N[n[0] + nm], rest = sub(J[j].pos, J[N.spine3].pos), moved = sub(rot(qinv(s), sub(H, this.wp[N.spine3])), rest);
        third = part(all, 1 / 3); two = part(all, 2 / 3); this.t[j] = add(rest, mul(moved, 1 / 3)); this.t[j + 1] = add(rest, mul(moved, 2 / 3));
      }
      [third, two, lt, part(ls, 0.5), ls, part(lf, 0.5), lf, qmul(qinv(met), qmul(on[i].tip, qmul(RY(yaw), RZ(f.tip))))].forEach((q, k2) => this.set(n[k2] + nm, q));
    });
    let up = this.wq[N.pelvis]; this.tail.forEach((s, i) => { const want = qmul(RY(s.y - this.h), qmul(RZ(s.p + act.bow * follow(i)), RX((c.hips.roll + act.roll) * 0.7 * (1 - (i + 1) / this.tail.length)))); this.set(`tail${i + 1}`, qmul(qinv(up), want)); up = want; });
    this.fk();
  }
}
