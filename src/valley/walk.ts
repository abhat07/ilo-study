// Two-legged walking: the Baryonyx. Frame and shared maths are in motion.ts.
// Feet are fixed to the ground in world space while they carry weight; everything above is solved to fit them.

import { D, Mover, RX, RY, RZ, TAU, add, clamp, keys, lerp, limb, part, qinv, qmul, rot, smooth, solve, sub, type Command, type Joint, type Limb, type Q, type V } from './motion.ts';
export type { Command, Joint } from './motion.ts';

const { sin, cos, abs, min, max, PI, exp, atan2, hypot } = Math;

/** Everything that changes for another two-legged animal. The numbers here are the approved Baryonyx: same.sh checks they still give the same walk to the last digit. */
export const GAIT = {
  size: 1, // scales every small length below that has no setting of its own: about hip height over the Baryonyx's
  speed: 1.3, stride: 2.05, duty: 0.62, reach: 0.44, // reach: share of the planted distance that lies ahead of the hip
  fore: 0, // how far ahead of the hip joint the feet stand: a front-heavy animal needs them under its belly
  track: 0.155, stand: 0.25, crouch: 0.005, bob: 0.03, sway: 0.065, roll: 5 * D, yaw: 4.2 * D,
  // long foot: degrees leaning back from upright, by how far the ball of the foot is ahead of the hip
  lean: [[-0.80, -13], [-0.45, 3], [-0.1, 15], [0.2, 21], [0.58, 32]] as [number, number][],
  peel: [[-0.80, -42], [-0.62, -22], [-0.40, 0]] as [number, number][], // heel pad and ball lifting off, toes still down
  // foot in the air, by share of the swing
  airLean: [[0, -13], [0.26, -34], [0.52, -8], [0.8, 30], [1, 32]] as [number, number][],
  airToe: [[0, -42], [0.16, -46], [0.42, -20], [0.72, 5], [1, 9]] as [number, number][],
  airCurl: [[0, 42], [0.32, -12], [0.58, -14], [0.82, 0], [1, 0]] as [number, number][],
  late: 0.86, span: 1.5, // a foot left this far behind the hip steps early; a step this long gets the full swing
  sole: { heel: 0.05, rise: 0.085, ball: 0.095, pad: 0.05, knuckle: 0.125, toe: 0.131, claw: 0.31 }, // the foot under the ankle: lengths along it from the ball, and the ball's height when flat
  tip: 'toe3b', toes: [2, 3, 4], held: [] as number[], // toes that carry weight, and toes kept off the ground
  dip: [[0.28, 0.08], [0.28, 0.08], [0, 0], [0.28, 0.08]] as [number, number][], // toes 1 to 4, as the foot peels off: how much a shorter toe bends down at its root, and back up at its middle, so it stays on the ground with the long one
  neck: [0.12, 0.19, 0.22, 0.17, 0.12], head: 0.18, // share of a look taken by each neck joint and by the head
  jaw: 15, lid: [0.956, -0.292] as [number, number], arms: 1, tail: 1, // degrees that close the mouth from how it was modelled; the lid's hinge; how far arms and tail swing
};

interface Foot { side: number; ball: V; yaw: number; swing: boolean; u: number; q: number; age: number; from: V; lean0: number; toe0: number; curl0: number; yaw0: number; span: number; lean: number; toe: number; curl: number; at: V; load: number }

export class Walker extends Mover {
  feet: Foot[] = [];
  private tail: { y: number; p: number; vy: number; vp: number }[] = [];
  protected free = true;
  private look = { y: 0, p: 0, j: 0 }; private belly = { o: 0, v: 0, y: 0, vy: 0 };
  private still = 1; private push = 0; private over1 = 0; private blink = 0; private nextBlink = 1.5; private started = false;
  private leg: (Limb & { B: V; T: V; nm: string })[] = [];
  readonly gait: typeof GAIT;

  constructor(joints: Joint[], seed = 1, gait = GAIT) {
    super(joints, seed); this.gait = gait;
    for (const nm of ['L', 'R']) {
      const P = (n: string) => joints[this.names[n + nm]].pos;
      this.leg.push({ ...limb(P('thigh'), P('shin'), P('foot')), B: P('toes'), T: P(gait.tip), nm });
    }
    for (let i = 0; this.names[`tail${i + 1}`] !== undefined; i++) this.tail.push({ y: 0, p: 0, vy: 0, vp: 0 });
    this.place(0, 0, 0);
  }

  place(x: number, z: number, h: number) {
    this.x = x; this.z = z; this.h = h; this.speed = this.turn = this.walk = 0; this.started = false; this.still = 1;
    this.feet = this.leg.map((l, i) => {
      const b = this.toWorld(this.home(i)); return { side: i ? 1 : -1, ball: b, yaw: h, swing: false, u: 0, q: 0, age: 1, from: b, lean0: 0, toe0: 0, curl0: 0, yaw0: h, span: 0, lean: this.rest(l), toe: 0, curl: 0, at: b, load: 1 };
    });
    this.tail.forEach((s) => { s.y = h; s.p = s.vy = s.vp = 0; });
  }

  private rest(l: { A: V; B: V }) { return atan2(l.B[0] - l.A[0], l.A[1] - l.B[1]); }
  private home(i: number): V { return [(i ? 0.32 * this.gait.size : 0.0) + this.gait.fore, this.leg[i].B[1], (i ? 1 : -1) * this.gait.stand]; }

  private strideAt(v: number) { return max(0.75 * this.gait.size, this.gait.stride * (max(v, 0.05) / this.gait.speed) ** 0.55); }

  protected move(dt: number, cmd: Command) {
    const g = this.gait, z = g.size, ap = (a: number, b: number, r: number) => a + (b - a) * (1 - exp(-r * dt));
    this.time += dt; const v0 = this.speed;
    this.speed += clamp((cmd.speed - this.speed) * 2.2, -0.95, 0.75) * dt; if (cmd.speed === 0 && this.speed < 0.015) this.speed = 0;
    this.turn += clamp((cmd.turn - this.turn) * 2.5, -0.5, 0.5) * dt; if (cmd.turn === 0 && abs(this.turn) < 0.004) this.turn = 0;
    const v = this.speed, moving = cmd.speed > 0.02 || v > 0.12 || abs(this.turn) > 0.04;
    this.push = ap(this.push, clamp((v - v0) / dt, -1, 1), 3.2); // body tips back when setting off, forward when pulling up
    this.h += this.turn * dt; this.x += cos(this.h) * v * dt; this.z -= sin(this.h) * v * dt;
    this.walk = ap(this.walk, clamp(v / (g.speed * 0.8) + (moving ? abs(this.turn) * 1.4 : 0), 0, 1), 5); this.still = ap(this.still, moving ? 0 : 1, 1.6);
    this.look.y = ap(this.look.y, cmd.lookYaw ?? 0, 2.6); this.look.p = ap(this.look.p, cmd.lookPitch ?? 0, 2.6); this.look.j = ap(this.look.j, cmd.jaw ?? 0, 5);
    this.blink = max(0, this.blink - dt); this.nextBlink -= dt; if (this.nextBlink <= 0) { this.blink = 0.26; this.nextBlink = 2.6 + 2.2 * (1 + this.drift(9)); }

    this.over1 = ap(this.over1, (this.feet[1].load - this.feet[0].load) * (1 - this.walk), 5);
    const stride = this.strideAt(v), planted = stride * g.duty, fr = this.feet.map((f) => this.toRoot(f.ball));
    if (moving && !this.started) { // set off with whichever foot is further back, so the clock fits the feet
      const i = abs(this.turn) > 0.15 ? (this.turn > 0 ? 0 : 1) : fr[0][0] < fr[1][0] ? 0 : 1; this.phase = g.duty - 0.03 - i * 0.5; this.started = true; this.feet.forEach((f, k) => { f.q = this.wrap(this.phase + k * 0.5); });
    }
    if (!moving) this.started = false;
    const dp = (v * dt) / stride + (moving ? max(0, abs(this.turn) - v * 0.5) * dt * 1.15 : 0); this.phase += dp;
    this.feet.forEach((f, i) => {
      const o = this.feet[1 - i], side = f.side, l = this.leg[i], r = fr[i], q = this.wrap(this.phase + i * 0.5), due = q >= g.duty && f.q < g.duty; f.q = q;
      const hm = this.home(i), astray = !moving && v < 0.25 && hypot(r[0] - hm[0], r[2] - hm[2]) > 0.13 * z && abs(o.u - 0) < 1e-9;
      const late = moving && r[0] - g.fore < -g.late; // left too far behind: go early
      if (!f.swing && ((moving && due) || late || astray) && (!o.swing || (moving && o.u > 0.8))) {
        f.swing = true; f.u = 0; f.from = [...f.at]; f.lean0 = f.lean; f.toe0 = f.toe; f.curl0 = f.curl; f.yaw0 = f.yaw; f.span = 0;
      }
      if (f.swing) {
        const rate = max(dp / (1 - g.duty), dt / (moving ? 1.1 : 0.85)); f.u = min(1, f.u + rate); const left = (1 - f.u) * dt / rate;
        const w = moving ? smooth(0, 0.7, v) : 0, ahead = moving ? planted * g.reach * smooth(0, 0.4, v) + (hm[0] - g.fore) * (1 - smooth(0, 0.6, v)) + g.fore : hm[0];
        const h2 = this.h + this.turn * left, hm2 = h2 + this.turn * 0.35 * smooth(0, 0.3, abs(this.turn)), vx = v * left, tr = lerp(g.stand + 0.05 * z * min(1, abs(this.turn) * 2), g.track + 0.07 * z * min(1, abs(this.turn) * 2), w);
        const c = cos(h2), s = sin(h2), mh = (this.h + h2) / 2, X = this.x + cos(mh) * vx, Z = this.z - sin(mh) * vx;
        const to: V = [X + ahead * c + side * tr * s, l.B[1], Z - ahead * s + side * tr * c]; if (f.span === 0) f.span = hypot(to[0] - f.from[0], to[2] - f.from[2]);
        const a = clamp(f.span / g.span, 0.2, 1), u = f.u, e = smooth(0, 1, lerp(u, u * u * (3 - 2 * u), 0.25)), fade = 1 - smooth(0, 0.5, u), rs = this.rest(l);
        const arc = (k: [number, number][], base: number) => lerp(base, keys(k, u) * D, a);
        f.lean = arc(g.airLean, rs) + (f.lean0 - arc0(g.airLean, rs, a)) * fade; f.toe = arc(g.airToe, 0) + (f.toe0 - arc0(g.airToe, 0, a)) * fade; f.curl = arc(g.airCurl, 0) + (f.curl0 - arc0(g.airCurl, 0, a)) * fade;
        f.yaw = lerp(f.yaw0, hm2, smooth(0.05, 0.95, u));
        // swing wide of the standing leg, and land with the toe lifted a little so the heel pad touches first
        const out = side * z * (0.06 * a + 0.12 * min(1, abs(this.turn) * 2)) * sin(PI * u), land = l.B[1] + this.heel(f.toe);
        const y = lerp(f.from[1], land, smooth(0, 0.9, u)) + 0.09 * z * a * sin(PI * u ** 0.85) ** 1.2;
        f.at = [lerp(f.from[0], to[0], e) + out * s, max(y, this.clear(f.toe, f.curl) + 0.03 * z * sin(PI * u)), lerp(f.from[2], to[2], e) + out * c]; f.load = 0;
        if (u >= 1) { f.swing = false; f.u = 0; f.ball = to; f.ball[1] = l.B[1]; f.age = 0; f.toe0 = f.toe; }
      }
      if (!f.swing) {
        f.age += dp + dt * 0.12; f.load = smooth(0, 0.12, f.age);
        const p = this.toRoot(f.ball); p[0] -= g.fore; const peel = keys(g.peel, p[0]) * D, set = f.toe0 * (1 - smooth(0, 0.09, f.age)); f.lean = lerp(f.lean, keys(g.lean, p[0]) * D, 1 - exp(-30 * dt)); f.toe = peel + set; f.curl = -peel;
        // pivots stay put on the ground: the heel pad while the foot comes down, the toes while it peels off
        const piv: V = peel < 0 ? sub(l.T, l.B) : [-g.sole.pad, -l.B[1], 0], w = sub(piv, rot(RZ(f.toe), piv)), c = cos(f.yaw), s = sin(f.yaw);
        f.at = [f.ball[0] + w[0] * c, l.B[1] + w[1], f.ball[2] - w[0] * s];
      }
    });

    // tail: each piece chases the one before it, a little late, so swings travel down it
    const c = this.cycle(), base = this.h + c.yaw * 0.25 + c.tail + this.still * 0.05 * this.drift(3); let y = base, p = c.pitch * -1.8 + c.push * -0.6;
    this.tail.forEach((s, i) => {
      const w = lerp(15, 10.5, i / (this.tail.length - 1)), bend = this.still * (0.055 * this.drift(4 + i * 0.12) - 0.03) + this.turn * -0.05, sag = 0.012 * this.still * this.drift(11 + i * 0.15);
      s.vy += (w * w * (y + bend + c.tail * 0.16 - s.y) - 2 * 0.52 * w * s.vy) * dt; s.y += s.vy * dt; s.vp += (w * w * (p + sag - s.p) - 2 * 0.7 * w * s.vp) * dt; s.p += s.vp * dt; y = s.y; p = s.p;
    });
    const b = this.belly, vy = (c.bob - b.y) / dt, acc = clamp((vy - b.vy) / dt, -6 * z, 6 * z); b.y = c.bob; b.vy = vy; b.v += (-13 * 13 * b.o - 2 * 0.35 * 13 * b.v - acc) * dt; b.o = clamp(b.o + b.v * dt, -0.025 * z, 0.025 * z);
  }

  private heel(toe: number) { const o = this.gait.sole; return toe > 0 ? o.heel * sin(toe) + o.rise * (cos(toe) - 1) : 0; }
  /** Lowest the ball of the foot may be without the toes going through the ground. */
  private clear(toe: number, curl: number) {
    const o = this.gait.sole, a = toe + this.knuckle(curl), b = a + curl, claw = o.knuckle * sin(toe) + o.toe * sin(a), pad = -o.pad * sin(toe); // pad behind the ball, claw tip in front of it
    return o.ball - min(0, claw, claw + o.claw * sin(b), pad);
  }
  /** Share of the toe curl taken by the first knuckle: only when curling under. Eased so nothing snaps at zero. */
  private knuckle(c: number) { const k = 0.18; return 0.6 * (c > 0 ? 0 : c < -k ? c + k / 2 : -(c * c) / (2 * k)); }

  /** Body movement that follows the steps. Left foot lands at 0, right at 0.5. */
  private cycle() {
    const g = this.gait, z = g.size, w = this.walk, a = this.phase * TAU, m = (g.duty / 2) * TAU, sl = this.still, lean = sl * Math.tanh(2.4 * this.drift(1)); // rests on one leg, then moves over to the other
    return {
      bob: g.bob * cos(2 * (a - m)) * w - g.crouch * lerp(0.35, 1, w) - 0.014 * z * abs(lean) - 0.018 * z * abs(this.push), sway: -(g.sway * cos(a - m) * w + 0.075 * z * lean) + 0.07 * z * this.over1,
      roll: g.roll * cos(a - m + 0.25) * w + 0.04 * lean, yaw: -g.yaw * cos(a - 0.2) * w + 0.02 * sl * this.drift(2), pitch: 0.9 * D * cos(2 * (a - m) + 1.1) * w,
      surge: 0.012 * z * cos(2 * (a - m) - 1.4) * w, push: 3.2 * D * this.push, tail: -2.6 * g.tail * D * cos(a - 0.45 * TAU) * w, a, m,
    };
  }


  protected pose(cmd: Command) {
    const { names: N, leg, walk: w, still: sl, gait: g } = this, z = g.size, c = this.cycle(), J = this.joints, breath = sin(this.time * TAU / lerp(4.6, 3.1, w)), id = (cmd.idle ?? 1) * sl;
    const { bow, drop, roll } = this.act; this.t[N.pelvis] = this.upright([c.surge, J[N.pelvis].pos[1] + c.bob - drop, c.sway]); this.q[N.pelvis] = qmul(RY(c.yaw), qmul(RZ(c.pitch + c.push + bow), RX(c.roll + roll)));
    // trunk undoes most of the hip movement by the time it reaches the chest
    const ty = -c.yaw * 1.3, tn = this.turn * 0.05, tr = -c.roll * 0.85 / 3, tp = -c.pitch / 3 - 0.004 * breath;
    ['spine1', 'spine2', 'spine3'].forEach((n, i) => this.set(n, qmul(RY(ty * [0.85, 0.15, 0][i] + tn), qmul(RZ(tp), RX(tr)))));
    const br = 0.5 + 0.5 * breath, k = lerp(0.022, 0.017, w); this.s[N.ribs] = [1 + k * 0.25 * br, 1 + k * br, 1 + k * 1.5 * br]; this.t[N.belly] = add(sub(J[N.belly].pos, J[J[N.belly].parent].pos), [0, this.belly.o - 0.006 * z * br, 0]);
    this.t[N.throat] = add(sub(J[N.throat].pos, J[J[N.throat].parent].pos), [0, -0.007 * z * max(0, sin(this.time * TAU / 1.9 + 1)) * lerp(1, 0.5, w), 0]);

    // neck: aim it, then cancel what the hips and chest are doing so the head holds steady
    const ly = this.look.y + this.turn * 0.55 + id * 0.3 * this.drift(5) + 0.03 * w * this.drift(6), lp = this.look.p + id * 0.05 * this.drift(7), sh = g.neck, hd = g.head, neck = sh.map((_, i) => `neck${i + 1}`), n4 = N[neck[sh.length - 2]], n5 = N[neck[sh.length - 1]];
    const aim = (dy: number, dp: number) => { neck.forEach((n, i) => { const e = i < 3 ? 1 / 3 : 0; this.set(n, qmul(RY(ly * sh[i] + dy * e), RZ(lp * sh[i] * 0.8 + dp * e))); }); this.set('head', qmul(RY(ly * hd), RZ(lp * 0.3))); };
    const keep: [number, V, Q][] = [N.pelvis, N.spine1, N.spine2, N.spine3].map((i) => [i, this.t[i], this.q[i]]);
    this.t[N.pelvis] = this.upright([0, J[N.pelvis].pos[1] - g.crouch * lerp(0.35, 1, w) - drop, 0]); for (const [i] of keep) this.q[i] = i === N.pelvis ? RZ(bow) : [0, 0, 0, 1]; this.set('spine2', RY(this.turn * 0.15)); aim(0, 0); this.fk(); const goal = this.wp[N.head], face = this.wq[N.head];
    for (const [i, t, q] of keep) { this.t[i] = t; this.q[i] = q; }
    let dy = 0, dp = 0; for (let i = 0; i < 3; i++) { aim(dy, dp); this.fk(); const e = sub(goal, this.wp[N.head]), r = sub(this.wp[N.head], this.wp[N.neck2]); dp += (e[1] * 0.9) / max(0.4 * z, r[0]); dy -= (e[2] * 0.9) / max(0.4 * z, r[0]); }
    aim(dy, dp); this.fk();
    { const want = qmul(qmul(RZ(0.012 * w * cos(2 * (c.a - c.m) + 0.6)), face), [0, 0, 0, 1]), cur = this.wq[N.head], fix = qmul(qinv(this.wq[n4]), qmul(qmul(want, qinv(cur)), this.wq[n4])); this.q[n5] = qmul(part(fix, 0.5), this.q[n5]); this.fk(n5); this.q[N.head] = qmul(qinv(this.wq[n5]), want); }
    // the model was made with its mouth open; 15 degrees tighter the lips meet and the front teeth interlock
    const jaw = this.look.j + 1.6 * D * (0.5 + 0.5 * sin(this.time * TAU / lerp(4.6, 3.1, w) - 0.7)); this.set('jaw', RZ(g.jaw * D - jaw));
    const shut = this.blink > 0 ? sin(PI * clamp(this.blink / 0.26, 0, 1)) : 0; const tuck = shut * 80 * D; (['L', 'R'] as const).forEach((e, i) => { const s = sin((tuck * (i ? 1 : -1)) / 2); this.set('lid' + e, [g.lid[0] * s, g.lid[1] * s, 0, cos(tuck / 2)]); }); // swings down round the skull's long axis
    const gz = clamp(cmd.lookYaw ?? 0, -0.5, 0.5) - this.look.y; for (const e of ['L', 'R']) this.set('eye' + e, qmul(RY(clamp(gz, -0.2, 0.2)), RZ(0.05 * id * this.drift(8))));

    // legs
    this.over = 0;
    this.feet.forEach((f, i) => {
      const l = leg[i], nm = l.nm, up = i ? 0 : this.act.paw, { at: on, tip } = this.onto(f), at = add(on, [i ? 0 : this.act.rake, up * 0.32 * z, 0]), yaw = f.yaw - this.h, pw = this.wq[N.pelvis], H = add(this.wp[N.pelvis], rot(pw, sub(l.H, J[N.pelvis].pos)));
      const tilt = atan2(H[2] - at[2], H[1] - at[1]) * 0.75, met = qmul(RY(yaw), qmul(RX(tilt), RZ(f.lean - this.rest(l) - 0.5 * up))), A = add(at, rot(met, sub(l.A, l.B)));
      const [th, shn, over] = solve(l, H, A, rot(qmul(pw, RY((yaw - c.yaw) * 0.5)), l.p0)), toe = qmul(tip, qmul(RY(yaw), RZ(f.toe - 0.7 * up))); this.over = max(this.over, over);
      const lt = qmul(qinv(pw), th), ls = qmul(qinv(th), shn), lf = qmul(qinv(shn), met);
      this.set('thigh' + nm, lt); this.set('hipA' + nm, part(lt, 1 / 3)); this.set('hipB' + nm, part(lt, 2 / 3)); this.set('shin' + nm, ls); this.set('kneeH' + nm, part(ls, 0.5)); this.set('foot' + nm, lf); this.set('ankleH' + nm, part(lf, 0.5)); this.set('toes' + nm, qmul(qinv(met), toe));
      const air = f.swing ? sin(PI * clamp(f.u, 0, 1)) : 0, spread = (2 * f.load - 9 * air) * D * f.side, kn = this.knuckle(f.curl), pe = max(0, f.curl); // pe: the part of the curl that lifts the toe
      for (const k2 of g.toes) this.set(`toe${k2}a` + nm, k2 === 3 ? RZ(kn) : qmul(RY(k2 < 3 ? spread : -spread), RZ(kn - pe * g.dip[k2 - 1][0])));
      for (const k2 of g.toes) this.set(`toe${k2}b` + nm, RZ(f.curl + (k2 === 3 ? 0 : pe * g.dip[k2 - 1][1])));
      for (const k2 of g.held) this.set(`toe${k2}a` + nm, RZ(-f.toe * 0.6 + (6 * air - 3 * f.load) * D)); // stays up while the foot peels away under it
      // arms hang loose and answer the opposite leg
      const sw = -f.side * cos(c.a - 0.5) * w, idl = id * this.drift(12 + i); this.set('arm' + nm, qmul(RX(-f.side * (0.02 + 0.02 * idl)), RZ((1 + 8 * g.arms * sw) * D + 0.035 * idl + 0.008 * breath))); const el = (13 * g.arms * w - 6 * g.arms * f.side * cos(c.a - 1.1) * w) * D + 0.04 * idl; this.set('fore' + nm, RZ(el)); this.set('elbowH' + nm, RZ(el / 2)); this.set('hand' + nm, RZ((-4 * g.arms * w - 3 * g.arms * f.side * -cos(c.a - 1.7) * w) * D + 0.05 * id * this.drift(14 + i)));
      for (const k2 of [1, 2, 3]) this.set(`fin${k2}` + nm, RZ(-(0.05 * w + 0.07 * id * (0.5 + 0.5 * this.drift(16 + i + k2 * 0.4)))));
    });
    let up = this.wq[N.pelvis]; this.tail.forEach((s, i) => { const want = qmul(RY(s.y - this.h), qmul(RZ(s.p + bow * follow(i)), RX((c.roll + roll) * 0.8 * (1 - (i + 1) / this.tail.length)))); this.set(`tail${i + 1}`, qmul(qinv(up), want)); up = want; });
    this.fk();
  }
}

/** How much of a bow each tail joint still has: the bend is shared by the first five, and the end stays level. */
export const follow = (i: number) => 0.85 * max(0, 1 - (i + 0.5) / 5);
const arc0 = (k: [number, number][], base: number, a: number) => lerp(base, k[0][1] * D, a);
