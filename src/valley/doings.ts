// When each animal does what habits.ts lists: picks the next act, holds the animal still for it, lets others answer, brings two together to play, and sends some to the water and back. No drawing code. herd.ts asks it each step.
import { HABITS, MOUTH, type Habit, type Stage } from './habits';
import { clamp, qmul, RX, RZ, smooth, type Act, type Command, type Q } from './motion';
import { beside, bodyOf, height, lengthOf, random, REACH, ROUTES, VISITS, WATER, WAYS, type P, type Plant } from './world';
import type { Member } from './herd';

const { abs, atan, atan2, cos, hypot, max, min, sin } = Math;
const wrap = (a: number) => atan2(sin(a), cos(a)), apart = (a: Member, b: Member) => hypot(a.walker.x - b.walker.x, a.walker.z - b.walker.z);
/** Radians to the left of where it faces. */
const bearing = (m: Member, x: number, z: number) => wrap(atan2(-(z - m.walker.z), x - m.walker.x) - m.walker.h);
/** Nobody starts anything before this many seconds: a valley opened with "reduce motion" on stays as it is after three. */
const FIRST = 15;
/** How far down a Sarcosuchus floats: its back just clear. */
const AFLOAT = 0.98;

/** What one animal is up to besides its walk. */
export class Doing {
  /** The act going on now. */
  now?: { habit: Habit; t: number; stage: Stage };
  /** Chosen, and waiting for the right moment until `by`. */
  plan?: { habit: Habit; by: number }; next: number; /** may stop its walk for an act again from this time */ halt = 0; last?: Habit; still = 0; shown = false;
  /** On its way to the water: which visit, how far along which way. */
  trip?: { v: number; back: boolean; d: number; stop: number }; tripped = 0; gone = 0;
  /** Playing with another: `wait` for it to come up, `turn` to face it, `play`, and turn `back`. */
  game?: { mate: Member; front: boolean; at: 'wait' | 'turn' | 'play' | 'back'; until: number; habit: Habit }; games = 0;
  readonly rnd: () => number;
  constructor(seed: number) { this.rnd = random(9000 + seed * 31); this.next = FIRST + this.rnd() * 14; this.games = 25 + this.rnd() * 20; this.tripped = FIRST; }
  /** Must it stand still for this? */
  get busy() { return !!this.now && !this.now.habit.any && !this.now.habit.go; }
}

/** The animal the camera follows: it does more, and its own act first. */
export interface Party { members: Member[]; time: number; watched?: Member; /** what there is to eat; left out, they nose the ground */ green?: Plant[] }
const moving = (m: Member) => !!m.y && m.route >= 0;
const nearest = (p: Party, m: Member, ok: (o: Member) => boolean, r: number) => { let best: Member | undefined, d = r; for (const o of p.members) if (o !== m && ok(o)) { const e = apart(m, o); if (e < d) { d = e; best = o; } } return best; };
/** Metres of straight route ahead. */
function straight(m: Member) { const r = ROUTES[m.route], L = lengthOf(r), t = ((m.s % L) + L) % L, half = L / 2, u = t % half; return u < 2 * r.l ? 2 * r.l - u : 0; }

function able(p: Party, m: Member, h: Habit, water = false) {
  return !h.pair && !!h.water === water && !!h.go === moving(m) && (!h.near || !!nearest(p, m, (o) => h.near![0].includes(o.kind), h.near[1]));
}
/** In a herd, only while the first one rests and for long enough: or the others would for ever be waiting for somebody. */
function rests(p: Party, m: Member, h: Habit) { if (m.lane === undefined || m.route < 0 || p.watched === m) return true; const lead = p.members.find((o) => o.route === m.route && o.lane !== undefined)!; return lead.mood === 'stand' && lead.until - p.time > h.for - 3; }
/** Is this the moment? Swimmers and flyers need a straight way ahead, a swimmer that isn't breathing, and some flyers the water below them. */
function ready(p: Party, m: Member, h: Habit) {
  const w = m.walker, d = m.doing; if (!h.go) return h.any ? !d.trip : d.still > 0.8 && (!!d.trip || rests(p, m, h));
  if ((w as unknown as { up?: number }).up) return false; let far = 0; for (let t = 0; t < h.for; t += 0.25) far += h.go(t) * w.speed * 0.25; if (straight(m) < min(far * 0.6, ROUTES[m.route].l * 1.5)) return false;
  if (h.over) for (let t = h.over[0]; t <= h.over[1]; t += 0.4) { const [x, z] = beside(ROUTES[m.route], m.s + w.speed * t, m.lane); if (height(x, z) > WATER - 0.12) return false; }
  return true;
}
function begin(p: Party, m: Member, habit: Habit, first = true) {
  const d = m.doing, w = m.walker, o = d.game?.mate ?? nearest(p, m, () => true, 22), b = o ? bearing(m, o.walker.x, o.walker.z) : 0, tip = MOUTH[m.kind]?.tip[0] ?? 2; let food: Stage['food'];
  if (p.green && !habit.go) { let best = 0.75; for (const g of p.green) if (g.kind === 'fern' && abs(g.x - w.x) < tip + 2 && abs(g.z - w.z) < tip + 2) { const e = hypot(g.x - w.x, g.z - w.z), a = bearing(m, g.x, g.z); if (abs(a) < best && abs(e - tip * 0.92) < 0.25 * tip) { best = abs(a); food = { turn: clamp(a * 1.5, -0.8, 0.8), y: 0.22 * g.size }; } } }
  d.now = { habit, t: 0, stage: { side: o ? Math.sign(b) || 1 : d.rnd() < 0.5 ? -1 : 1, toward: clamp(b, -0.9, 0.9), water: WATER - m.y, v: w.speed, food, first } }; d.plan = undefined; d.last = habit; d.halt = p.time + habit.for + (p.watched === m ? 8 : 40 + d.rnd() * 40); if (habit === HABITS[m.kind][0]) d.shown = true;
}
/** Others of its kind near by do the same, one after another. */
function spread(p: Party, m: Member) {
  const h = m.doing.now!.habit; if (!h.answer) return; let n = 0;
  for (const o of p.members.filter((o) => o !== m && o.kind === m.kind && moving(o) === moving(m) && apart(o, m) < h.answer!).sort((a, b) => apart(a, m) - apart(b, m))) if (!o.doing.now && !o.doing.trip && !o.doing.game) { n++; o.doing.plan = { habit: h, by: p.time + 6 }; o.doing.next = p.time + n * (h.go ? 0.55 : 0.9) + (h.go ? 0 : o.doing.rnd()); }
}

/** Chooses, starts and ends acts. Gives what the animal does now; `m.doing.busy` says whether it must stand still for it. */
export function act(p: Party, m: Member, dt: number): Act | undefined {
  const d = m.doing, w = m.walker, habits = HABITS[m.kind]; if (!habits) return; const seen = p.watched === m;
  d.still = !m.y || m.route < 0 ? (w.speed < 0.02 && abs(w.turn) < 0.02 && !(w as unknown as { feet?: { swing: boolean }[] }).feet?.some((f) => f.swing) ? d.still + dt : 0) : 0;
  if (d.now) {
    d.now.t += dt; const { habit, t, stage } = d.now; stage.v = w.speed; if (!m.y) stage.water = WATER - w.base - sin(2 * atan2(w.lay[2], w.lay[3])) * (MOUTH[m.kind]?.tip[0] ?? 0);
    if (t < habit.for) { const a = habit.act(t, stage); return a.mouth === undefined ? a : { ...MOUTH[m.kind], ...a }; }
    d.now = undefined; d.next = p.time + (seen ? 4 + d.rnd() * 6 : moving(m) ? 18 + d.rnd() * 30 : 9 + d.rnd() * 22);
  }
  if (p.time < FIRST && !d.plan) return; if (d.game || (d.trip && !d.plan)) return;
  if (d.plan) { if (p.time > d.plan.by) { d.plan = undefined; d.next = p.time + 3; } else if (p.time > d.next && ready(p, m, d.plan.habit)) { begin(p, m, d.plan.habit); spread(p, m); } return; }
  if (p.time > d.next) {
    if (moving(m) && m.lane !== undefined && !seen && p.members.find((o) => o.route === m.route && o.lane !== undefined) !== m && habits[0].answer) { d.next = p.time + 20; return; } // in a pod the first one begins, so that nobody swims into the next
    const can = habits.filter((h) => able(p, m, h)), own = can[0] === habits[0] ? can[0] : undefined, rest = can.filter((h) => h !== d.last), h = own && (!d.shown || (d.last !== own && d.rnd() < 0.4)) ? own : rest[Math.floor(d.rnd() * rest.length)] ?? can[0];
    if (h) d.plan = { habit: h, by: p.time + 45 }; else d.next = p.time + 10;
  }
}
/** Would like to stop: for an act that is done standing. */
export const wants = (p: Party, m: Member) => { const h = m.doing.plan?.habit; return !!h && !h.any && !h.go && p.time > m.doing.next && p.time > m.doing.halt; };
/** Asks one animal for an act now, or as soon as it can: for the camera, films and tests. */
export function ask(p: Party, m: Member, name?: string) {
  const d = m.doing, all = HABITS[m.kind], h = all.find((x) => x.name === name) ?? all[0]; if (d.now?.habit === h || d.plan?.habit === h || d.trip || d.game) return;
  if (h.water) { d.tripped = -999; d.gone = all.filter((x) => x.water).indexOf(h); return; } if (h.pair && nearest(p, m, (o) => o.kind === m.kind && o.route === m.route, 99)) { d.games = 0; return; }
  if (able(p, m, h)) { if (d.now) { d.now = undefined; } d.plan = { habit: h, by: p.time + 90 }; d.next = d.halt = p.time; }
}

// ---- two that play
/** Brings the one behind up to the one in front, turns that one round, and lets them play. Gives the order for this step, or nothing when the animal is on its own. */
export function play(p: Party, m: Member, slow: number, walk: number): Command | undefined {
  const d = m.doing, habit = HABITS[m.kind]?.find((h) => h.pair), w = m.walker; if (!habit) return;
  if (!d.game) {
    if (p.time < d.games || p.time < FIRST || d.now || d.plan) return; const mate = p.members.find((o) => o !== m && o.kind === m.kind && o.route === m.route); if (!mate) return; const e = mate.doing, L = lengthOf(ROUTES[m.route]), gap = (((m.s - mate.s) % L) + L) % L;
    if (e.now || gap > L / 2 + 1 || straight(m) < 1 || straight(m) > ROUTES[m.route].l * 2 - 1) return; // this one is in front, on a straight
    if (p.green?.some((g) => hypot(g.x - w.x, g.z - w.z) < bodyOf(m.kind).back + 0.6 + REACH[g.kind] * g.size)) { d.games = p.time + 0.7; return; } // it turns right round here: not among plants
    e.plan = undefined; const until = p.time + 60; d.game = { mate, front: true, at: 'wait', until, habit }; e.game = { mate: m, front: false, at: 'wait', until, habit };
  }
  const g = d.game!, o = g.mate, near = apart(m, o), room = 2 * bodyOf(m.kind).front + 0.16 + 0.35 * bodyOf(m.kind).front, over = () => { for (const x of [m, o]) { x.doing.game = undefined; x.doing.now = undefined; x.doing.games = p.time + 45 + d.rnd() * 60; x.doing.next = p.time + 8 + x.doing.rnd() * 12; } o.held = m.held = false; };
  if (p.time > g.until && g.at !== 'play') { over(); return; }
  if (!g.front) return g.at === 'wait' && near > room + w.speed ** 2 / 1.5 ? undefined : { speed: 0, turn: clamp(bearing(m, o.walker.x, o.walker.z) * 1.2, -0.5, 0.5) * (g.at === 'play' || abs(bearing(m, o.walker.x, o.walker.z)) < 0.12 ? 0 : 1) };
  if (g.at === 'wait') { if (near < room + 0.4 && w.speed < 0.02 && o.walker.speed < 0.02) { g.at = o.doing.game!.at = 'turn'; } return { speed: 0, turn: 0 }; }
  const [x, z] = beside(ROUTES[m.route], m.s + max(1, walk), m.lane), err = g.at === 'back' ? bearing(m, x, z) : bearing(m, o.walker.x, o.walker.z);
  if (g.at === 'turn' && abs(err) < 0.12 && abs(w.turn) < 0.1) { g.at = o.doing.game!.at = 'play'; begin(p, m, g.habit); begin(p, o, g.habit, false); g.until = p.time + g.habit.for; }
  if (g.at === 'play') { if (p.time > g.until) { g.at = 'back'; g.until += 20; } return { speed: 0, turn: 0 }; }
  if (g.at === 'back' && abs(err) < 0.5) { over(); return { speed: slow, turn: 0 }; }
  return { speed: 0, turn: clamp(err * 1.4, -0.75, 0.75) };
}

// ---- to the water and back
/** Sets off when it passes the place, follows the way, and does what it came for. Gives the order for this step while it is away. */
export function visit(p: Party, m: Member, g: { slow: number; walk: number; turn: number }): Command | undefined {
  const d = m.doing, w = m.walker; if (m.route < 0 || m.y) return;
  if (!d.trip) {
    const v = VISITS.findIndex((x) => x.route === m.route); if (v < 0 || p.time < FIRST || d.now || d.game || p.time < d.tripped + (p.watched === m ? 20 : 70)) return;
    const L = lengthOf(ROUTES[m.route]), past = (((m.s - VISITS[v].from) % L) + L) % L; if (past > 1.2 || p.members.some((o) => o !== m && o.route === m.route && o.s < m.s)) return;
    d.plan = undefined; d.trip = { v, back: false, d: 4, stop: 0 }; // aims a little ahead: a long animal would circle round a point beside it
  }
  const t = d.trip, way = t.back ? WAYS[t.v].back! : WAYS[t.v].out, end = (way.length - 1) / 4, at = (s: number): P => way[clamp(Math.round(s * 4), 0, way.length - 1)], ahead = (s: number) => { const [x, z] = at(s); return (x - w.x) * cos(w.h) - (z - w.z) * sin(w.h); };
  if (t.stop) { // at the edge: first what it came for, now and then a drink after it
    if (d.now || d.plan) return { speed: 0, turn: 0 }; const wet = HABITS[m.kind].filter((h) => h.water);
    if (t.stop === 1 || (t.stop === 2 && wet.length > 1 && d.rnd() < 0.5)) { d.plan = { habit: wet[(d.gone++) % wet.length], by: p.time + 12 }; d.next = p.time; t.stop++; return { speed: 0, turn: 0 }; }
    t.stop = 0; t.back = true; t.d = 0; return { speed: 0, turn: 0 };
  }
  for (let i = 0; i < 12 && t.d < end; i++) { if (t.d > 0.5 && ahead(t.d) > 0) break; const [x, z] = at(t.d); if (hypot(x - w.x, z - w.z) > 3 && ahead(t.d) > 0) break; t.d += 0.25; }
  if (t.d >= end - (t.back || !WAYS[t.v].back ? 4 : 0.4)) { if (!t.back && WAYS[t.v].back) { t.stop = 1; return { speed: 0, turn: 0 }; } const L = lengthOf(ROUTES[m.route]), was = m.s; m.s = VISITS[t.v].to; while (m.s < was) m.s += L; d.trip = undefined; d.tripped = p.time; d.next = p.time + 6 + d.rnd() * 10; m.until = max(m.until, p.time + 12); return; }
  const swims = w.base < WATER - AFLOAT + 0.12, [x, z] = at(min(end, t.d + max(2.4, 1.6 * g.walk))), err = bearing(m, x, z), top = g.turn * (swims ? 1.7 : 1), turn = clamp(err * 0.8, -top, top), stopping = !t.back && !!WAYS[t.v].back && end - t.d < 2.5;
  return { speed: (stopping ? g.slow : swims ? g.walk * 1.5 : abs(err) > 0.35 ? g.slow : g.walk) * clamp(1.75 - abs(err), 0.12, 1), turn };
}
/** Keeps an animal on the ground, or afloat, while it is off its level loop. Gives what swimming adds to its pose. */
export function settle(m: Member, dt: number, a?: Act): Act | undefined {
  const w = m.walker, d = m.doing; if (!d.trip && !w.base) return a; const b = bodyOf(m.kind), f = b.front * 0.32, k = b.back * 0.25, side = b.wide * 0.8, floats = m.kind === 'sarcosuchus', up = (x: number, z: number) => { const p = w.toWorld([x, 0, z]), y = height(p[0], p[2]); return floats ? max(y, WATER - AFLOAT) : y; };
  const y = d.trip ? [up(f, 0), up(-k, 0), up(0, side), up(0, -side)] : [0, 0, 0, 0], ease = 1 - Math.exp(-4 * dt), pitch = atan((y[0] - y[1]) / (f + k)), roll = -atan((y[2] - y[3]) / (2 * side)), q: Q = qmul(RZ(pitch), RX(roll));
  w.base += ((y[0] * k + y[1] * f) / (f + k) - w.base) * ease; if (!d.trip && abs(w.base) < 1e-4) w.base = 0; w.lay = w.base ? w.lay.map((v, i) => v + (q[i] - v) * ease) as Q : [0, 0, 0, 1]; const n = hypot(...w.lay); w.lay = w.lay.map((v) => v / n) as Q;
  if (!floats) return a; const p = w.toWorld([0, 0, 0]), deep = smooth(WATER - AFLOAT + 0.10, WATER - AFLOAT - 0.12, height(p[0], p[2])); if (!d.trip || deep <= 0) return a;
  const beat = 2.1 * w.time; return { ...a, float: deep, wag: (a?.wag ?? 0) + 1.15 * deep * sin(beat), turn: (a?.turn ?? 0) - 0.10 * deep * sin(beat - 0.6), neck: (a?.neck ?? 0) + 0.05 * deep }; // the tail does the work
}
