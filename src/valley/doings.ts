// When each animal does what habits.ts lists: picks the next act, holds the animal still for it, lets others answer, brings two together to play, and sends some to the water and back. No drawing code. herd.ts asks it each step.
import { Crawler } from './crawl';
import { Swimmer } from './swim';
import { Walker } from './walk';
import { footing, MOUTH, type Habit, type Pastime, type Stage } from './habits';
import { actsOf, fears, lifeOf, wayOf, type Build } from './life';
import { clamp, qmul, RX, RZ, smooth, type Act, type Command, type Q } from './motion';
import { beside, bodyOf, height, lengthOf, random, REACH, ROUTES, straight as straightOn, VISITS, WATER, WAYS, type P, type Plant } from './world';
import { around, laneOf } from './stays';
import type { Member } from './herd';

const { abs, atan, atan2, cos, floor, hypot, max, min, sin } = Math;
const wrap = (a: number) => atan2(sin(a), cos(a)), apart = (a: Member, b: Member) => hypot(a.walker.x - b.walker.x, a.walker.z - b.walker.z);
/** Radians to the left of where it faces. */
const bearing = (m: Member, x: number, z: number) => wrap(atan2(-(z - m.walker.z), x - m.walker.x) - m.walker.h);
/** Nobody starts anything before this many seconds: a valley opened with "reduce motion" on stays as it is after three. */
export const FIRST = 15;
/** How much of the ground's slope the body takes, along and across it, on two legs and on four: the legs make up the rest. */
const TWO = [0.6, 0.5], FOUR = [1, 0.5];
/** Metres of a swimming animal under the water: its back just clear. */
const draught = (m: Member) => lifeOf(m.kind).floats?.draught ?? 9;
/** With a mate that takes turns, only when that one is in or nearly home, and has been since this one was. */
const myTurn = (p: Party, m: Member) => !lifeOf(m.kind).turns || !p.members.some((o) => o !== m && o.kind === m.kind && (o.doing.trip ? WAYS[o.doing.trip.v].out.length / 4 - o.doing.trip.d > HOMING : o.doing.tripped < m.doing.tripped));
/** Metres from home at which the other may set off: the last of its swim, and the slow way up the sand. */
const HOMING = 40;

/** What one animal is up to besides its walk. */
export class Doing {
  /** The act going on now. */
  now?: { habit: Habit; t: number; stage: Stage; /** metres it goes down */ dip: number };
  /** Asked for, or an answer to another: waits for the right moment until `by`. */
  plan?: { habit: Habit; by: number; asked?: boolean; answer?: boolean }; next: number; last?: Habit; still = 0; /** how freely its tail can swing, looked at twice a second */ swing = 1; sway = 1; look = 0; roomy = true; room = 9; /** half-seconds it has walked on to find room for its tail */ on = 0; /** when it last did what only its kind does */ shown = -999;
  /** Lying down: how far down, 0 to 1, until when, and its last stir. `asleep`: with its head down. */
  rest?: { low: number; until: number; side: number; stir: number; n: number; asleep: boolean };
  /** Seconds spent on each pastime, and when each act was last begun: the one furthest behind its share of the day comes next. */
  readonly spent: Record<Pastime, number> = { feed: 0, rest: 0, watch: 0, groom: 0, social: 0 }; private readonly did = new Map<Habit, number>();
  /** On its way to the water: which visit, how far along which way. */
  trip?: { v: number; back: boolean; d: number; stop: number }; tripped = 0; gone = 0;
  /** Playing with another: `wait` for it to come up, `turn` to face it, `play`, and turn `back`. */
  game?: { mate: Member; front: boolean; at: 'wait' | 'turn' | 'play' | 'back'; until: number; habit: Habit }; games = 0;
  /** what one near by has just done, and when it will do the same */ copy?: { habit: Habit; at: number };
  /** has set off and goes on at least until then, or one act after another would keep it on one spot */ going = 0;
  /** Watching something: another animal, or a place. `still`: stops dead for it. */
  heed?: { at: { x: number; z: number }; from: number; until: number; still: boolean }; /** seconds until which it takes no notice again, trots, and when it will run from what it saw */ wary = FIRST; hurry = 0; flee = 0; /** face to face with another, in a scene */ duel = false; /** walks straight on, slowly, to meet it */ step = false;
  readonly rnd: () => number;
  constructor(readonly seed: number, readonly body: Build) { this.rnd = random(9000 + seed * 31); this.next = FIRST + this.rnd() * 5; this.games = 25 + this.rnd() * 20; this.tripped = FIRST; for (const k in this.spent) this.spent[k as Pastime] = -40 * this.rnd(); }
  /** Must it stand still for this? */
  get busy() { return !!this.rest || (!!this.now && !this.now.habit.any && !this.now.habit.go); }
  /** Watching something at this moment? */
  watching(time: number) { const h = this.heed; return h && time > h.from && time < h.until ? h : undefined; }
  began(h: Habit, time: number) { this.did.set(h, time); this.last = h; }
  since(h: Habit, time: number) { return time - (this.did.get(h) ?? -300); }
}

export interface Party { members: Member[]; time: number; /** the animal the camera follows */ watched?: Member; /** what there is to eat; left out, they nose the ground */ green?: Plant[]; /** 0 by day, 1 by night */ night: number; /** when each act was last begun in each group: no two begin together */ begun: Map<string, number> }
export const moving = (m: Member) => !!m.y && m.route >= 0;
export const mine = (m: Member) => actsOf(m.kind, m.doing.body.tempo);
const nearest = (p: Party, m: Member, ok: (o: Member) => boolean, r: number) => { let best: Member | undefined, d = r; for (const o of p.members) if (o !== m && ok(o)) { const e = apart(m, o); if (e < d) { d = e; best = o; } } return best; };
/** Metres of straight route ahead. */
const straight = (m: Member) => straightOn(ROUTES[m.route], m.s);
const leading = (p: Party, m: Member) => (m.lane === undefined || m.route < 0 ? m : p.members.find((o) => o.route === m.route && o.lane !== undefined)!);
/** Metres a swimmer may go down from its usual depth, and a flyer from its usual height, over the next `far` metres. */
const rooms = new WeakMap<Member, { at: number; far: number; r: number }>();
function room(m: Member, far: number) {
  const at = floor(m.s), was = rooms.get(m); if (was?.at === at && was.far === far) return was.r; const b = bodyOf(m.kind) as { front: number; back: number; tall?: number }, tall = b.tall ?? 1; let r = 9; const L = ROUTES[m.route];
  for (let s = -b.back; s <= far + b.front; s += 2) for (const w of [-1, 0, 1]) { const [x, z] = beside(L, m.s + s, laneOf(m) + w * bodyOf(m.kind).wide), y = height(x, z); r = min(r, m.y < 0 ? m.y - (L.dive ?? 0) - tall / 2 - y - (b.front + b.back < 3 ? 1 : 2.5) : (m.y - max(y, WATER)) * 0.3 - 0.5); }
  r = clamp(r, 0, 3); rooms.set(m, { at, far, r }); return r;
}

const long = (m: Member) => bodyOf(m.kind).front + bodyOf(m.kind).back, leaps = new WeakMap<Habit, number>();
/** Metres an act carries it forward. */
function leap(h: Habit) { let far = leaps.get(h); if (far === undefined) { far = 0; const stage: Stage = { side: 1, toward: 0, water: -1, v: 1, first: true }; for (let t = 0; t < h.for; t += 0.1) far = max(far, h.act(t, stage).fwd ?? 0); leaps.set(h, far); } return far; }

/** Does it lift the animal, so that a swimmer has to be at its usual depth for it and not farther down? */
const lifts = new WeakMap<Habit, boolean>();
function surfaces(h?: Habit) { if (!h) return false; let up = lifts.get(h); if (up === undefined) { const c: Stage = { side: 1, toward: 0, water: -1, v: 1, first: true }; up = false; for (let t = 0; t < h.for; t += 0.1) if ((h.act(t, c).up ?? 0) > 0.05) up = true; lifts.set(h, up); } return up; }

function able(p: Party, m: Member, h: Habit, water = false) {
  return !h.pair && !!h.water === water && !!h.go === moving(m) && (!h.near || !!nearest(p, m, (o) => h.near![0].includes(o.kind), h.near[1])) && (!h.mate || !!nearest(p, m, (o) => o.kind === m.kind, h.mate * long(m))) && (!h.deep || room(m, 20) > h.deep) && (!!h.go || !leap(h) || !nearest(p, m, () => true, leap(h) + 1.5 * long(m)));
}
/** Seconds it will still stand here: the first of a herd decides for all, or the others would for ever be waiting for somebody. */
const stays = (p: Party, m: Member) => { if (m.route < 0) return 999; if (m.doing.trip) return 0; const lead = leading(p, m); return lead.mood === 'stand' ? lead.until - p.time : 0; };
/** Has it the ground or the water this needs, where it is and all along the way it goes meanwhile? */
function grounded(m: Member, h: Habit) {
  const on = footing(h), w = m.walker, t = m.doing.trip; if (on === 'any' || h.go) return true; const tip = MOUTH[m.kind]?.tip[0] ?? 2, wet = ([x, z]: P) => height(x, z) < WATER;
  const under: P[] = [[w.x + cos(w.h) * tip, w.z - sin(w.h) * tip]]; if (on === 'land') under.push([w.x, w.z]);
  if (t && h.any) { const way = t.back ? WAYS[t.v].back! : WAYS[t.v].out, n = way.length - 1, [a, b] = way[n], [c, e] = way[n - 1], pace = 1.5 * ((bodyOf(m.kind) as { walk?: number }).walk ?? 1.3); for (let i = floor((t.d + (on === 'water' ? tip : 0)) * 4), end = (t.d + tip + pace * h.for) * 4; i <= min(end, n + tip * 4); i += 2) under.push(way[i] ?? [a + (i - n) * (a - c), b + (i - n) * (b - e)]); } // its mouth reaches past the end of the way
  return under.every((p) => wet(p) === (on === 'water'));
}
/** Is this the moment? Swimmers and flyers need a straight way ahead for the bold ones, a swimmer that isn't breathing, and some flyers the water below them. */
function ready(p: Party, m: Member, h: Habit) {
  const w = m.walker, d = m.doing, group = `${m.kind}${m.route}${h.name}`; if (p.time - (p.begun.get(group) ?? -9) < 0.45 || !grounded(m, h)) return false;
  if (!h.go) return h.any ? !d.trip?.stop : d.still > 0.6 && (!!d.trip || p.watched === m || stays(p, m) > h.for - 4);
  if (w instanceof Swimmer && w.deep > 0.2 && surfaces(h)) return false; if ((w as unknown as { up?: number }).up && !h.breath) return false; if (h.solo && nearest(p, m, (o) => !!o.doing.now?.habit.solo && o.y < 0, 3 * long(m) + 4)) return false;
  if (h.over) for (let t = h.over[0]; t <= h.over[1]; t += 0.4) { const [x, z] = beside(ROUTES[m.route], m.s + w.speed * t, laneOf(m)); if (height(x, z) > WATER - 0.12) return false; }
  if (h.bends) return true; let far = 0; for (let t = 0; t < h.for; t += 0.25) far += h.go(t) * w.speed * 0.25; if (straight(m) < min(far * 0.6, ROUTES[m.route].l * 1.5)) return false;
  return true;
}
/** Room round its tail and its head where they are now: how freely the tail may swing and the head turn, 0 to 1, and whether this is a place to stop. Measured from the joints to the plants and to every joint of those near by. */
export function measure(p: Party, m: Member) {
  const d = m.doing, w = m.walker, js = w.joints, b = bodyOf(m.kind); if (!p.green || m.y || m.route < 0) { d.swing = d.sway = 1; d.roomy = true; return; }
  const green = around(p.green, w.x, w.z, max(b.front, b.back) + 4), others: number[][] = [], keep = 1 + 1.1 * b.wide; let swing = 1, sway = 1, head = 9;
  for (const o of p.members) if (o !== m && !o.y && hypot(o.walker.x - w.x, o.walker.z - w.z) < long(m) + long(o)) { const c = cos(o.walker.h), s = sin(o.walker.h), shy = o.kind === m.kind ? 0 : 0.9; for (const q of o.walker.wp) others.push([o.walker.x + q[0] * c + q[2] * s, o.walker.z - q[0] * s + q[2] * c, shy]); } // another kind passing swings its own tail too
  for (let i = 0; i < js.length; i++) {
    const tail = js[i].name.startsWith('tail'); if (!tail && js[i].name !== 'head') continue; const q = w.toWorld(w.wp[i]); let gap = 9, near = 9;
    if (tail && !js[i + 1]?.name.startsWith('tail')) { const r = w.toWorld(w.wp[i - 1]); for (const k of [0, 2]) q[k] += q[k] - r[k]; } // the tip lies about as far beyond the last joint
    const out = hypot(q[0] - w.x, q[2] - w.z);
    for (const g of green) gap = min(gap, hypot(g.x - q[0], g.z - q[2]) - REACH[g.kind] * g.size);
    for (const o of others) near = min(near, hypot(o[0] - q[0], o[1] - q[2]) - o[2]);
    if (tail) swing = min(swing, (gap - (b.back > 3.5 ? 0.65 : 0.45)) / (0.12 + 0.3 * out), (near - keep) / (0.2 + (b.back > 6 ? 0.6 : 0.15) * out)); else { head = gap; sway = (near - keep) / (0.2 + 0.15 * out); }
  }
  d.swing = clamp(swing, 0, 1); d.sway = clamp(sway, 0, 1); d.room = swing > 0.9 && head > 0.6 ? d.room + 1 : 0; d.roomy = d.room > 3;
}
/** Small things run into one another: the last of one and the first of the next are lost in the easing. */
const small = (h: Habit) => !!(h.any || h.breath) && !h.pair;
export function begin(p: Party, m: Member, habit: Habit, first = true) {
  const d = m.doing, w = m.walker, b = d.body, o = d.game?.mate ?? nearest(p, m, () => true, 22), to = o ? bearing(m, o.walker.x, o.walker.z) : 0, tip = MOUTH[m.kind]?.tip[0] ?? 2; const close = o && apart(m, o) < 0.75 * (long(m) + long(o)) ? 0.45 : 1; let food: Stage['food'], tight = 1; // side by side they swing less
  if (p.green && !habit.go && (habit.is === 'feed' || habit.is === 'groom')) { let best = 0.75; for (const g of around(p.green, w.x, w.z, tip + 2)) if (g.kind === 'fern') { const e = hypot(g.x - w.x, g.z - w.z), a = bearing(m, g.x, g.z); if (abs(a) < best && abs(e - tip * 0.92) < 0.25 * tip) { best = abs(a); food = { turn: clamp(a * 1.5, -0.8, 0.8) * (close < 1 ? 0.6 : 1), y: 0.22 * g.size }; } } }
  if (p.green && !habit.go && habit.any) { const far = bodyOf(m.kind).front + 2 + w.speed * habit.for; if (around(p.green, w.x, w.z, far).some((g) => g.kind !== 'fern' && hypot(g.x - w.x, g.z - w.z) < far && abs(bearing(m, g.x, g.z)) < 1.2)) tight = 0.35; } // reeds and trunks ahead: it keeps its head in line
  const side = o ? Math.sign(to) || 1 : d.rnd() < 0.5 ? -1 : 1;
  d.now = { habit, t: small(habit) ? 0.2 : 0, dip: 0, stage: { side: close < 1 && !d.game ? -side : side, toward: clamp(to, -0.9, 0.9) * (close < 1 && !d.game ? 0.35 : 1), water: WATER - m.y, v: w.speed, food, first, long: b.long * tight * (habit.go ? close : close < 1 ? 0.6 : 1), tail: b.tail * close, low: b.low, ...(habit.go && { tall: (bodyOf(m.kind) as { tall?: number }).tall ?? 1, room: room(m, habit.for * w.speed * 1.3) }) } };
  if (m.y < 0) for (let t = 0; t < habit.for; t += 0.2) d.now.dip = max(d.now.dip, -(habit.act(t, d.now.stage).up ?? 0));
  if (!d.plan?.asked || d.plan.habit === habit) d.plan = undefined; d.began(habit, p.time); d.spent[habit.is ?? 'social'] += habit.for; p.begun.set(`${m.kind}${m.route}${habit.name}`, p.time); if (habit === mine(m)[0]) d.shown = p.time;
}
/** Others of its kind near by do the same, one after another. */
function spread(p: Party, m: Member) {
  const h = m.doing.now!.habit; if (!h.answer) return; let n = 0;
  for (const o of p.members.filter((o) => o !== m && o.kind === m.kind && moving(o) === moving(m) && apart(o, m) < h.answer!).sort((a, b) => apart(a, m) - apart(b, m))) if (!o.doing.busy && !o.doing.trip && !o.doing.game && o.doing.since(h, p.time) > 60) { n++; o.doing.now = undefined; o.doing.plan = { habit: h, by: p.time + 6, answer: true }; o.doing.next = p.time + n * (h.go ? 0.55 : 0.9) + (h.go ? 0 : o.doing.rnd()); }
}

/** What one does another near by may do soon after, one time in three: never at once, which looks like clockwork. */
function copied(p: Party, m: Member, h?: Habit) {
  const o = nearest(p, m, (x) => x.kind === m.kind && !x.y === !m.y, 12); if (!o || o.doing.plan || o.doing.trip || o.doing.game || o.doing.rest || m.doing.rnd() > 0.34) return; const d = o.doing;
  if (h) d.copy = { habit: h, at: p.time + 3 + 5 * d.rnd() }; else d.spent.rest -= 40;
}

// ---- lying down
/** How much of the day each pastime should take now: by night a third more rest for those that sleep, and a third less for those that are awake then. */
const share = (p: Party, m: Member, k: Pastime) => { const l = lifeOf(m.kind), s = l.day?.[k] ?? wayOf(m.kind).day[k]; return s * (k === 'rest' ? 1 + 0.33 * p.night : 1); };
/** At most three in ten of those near by sleep at once, and one of every group stays awake. */
function maySleep(p: Party, m: Member) { if (p.night < 0.5) return false; const by = p.members.filter((o) => apart(o, m) < 120), group = p.members.filter((o) => o.kind === m.kind && o.route === m.route), out = (o: Member) => !!o.doing.rest?.asleep; return by.filter(out).length + 1 <= 0.3 * by.length && (group.length < 2 || group.filter(out).length < group.length - 1) && m.doing.rnd() < 0.7; }
export function lieDown(p: Party, m: Member, seconds: number) { const d = m.doing; d.now = d.plan = undefined; d.rest = { low: 0, until: p.time + seconds, side: d.rnd() < 0.5 ? -1 : 1, stir: p.time + 5 + d.rnd() * 5, n: floor(d.rnd() * 4), asleep: maySleep(p, m) }; d.spent.rest += seconds + 4; d.last = undefined; p.begun.set(`${m.kind}${m.route}rests`, p.time); }
/** Sinks on folded legs, stirs now and then, and gets up again in its own time. */
function lying(p: Party, m: Member, dt: number): Act | undefined {
  const d = m.doing, r = d.rest, b = d.body, l = lifeOf(m.kind); if (!r) return; const up = p.time > r.until; r.low = clamp(r.low + ((up ? -1 : 1) * dt) / (3.6 * b.tempo), 0, 1);
  if (up && !r.low) { d.rest = undefined; d.next = p.time + 0.4 + d.rnd(); return; }
  if (p.time > r.stir + 3.4) { r.stir = p.time + (r.asleep ? 6 : 4) + d.rnd() * 3; r.n++; }
  const k = smooth(0, 1, r.low), rise = 4 * r.low * (1 - r.low), u = p.time - r.stir, s = u > 0 && u < 3.4 ? sin((Math.PI * u) / 3.4) ** 2 : 0, what = r.n % 4, head = k * (r.asleep ? 1 : 0.25);
  return { drop: (l.sink ?? 0.3) * b.hip * k, lift: 0.35 * k + 0.1 * rise, arms: (l.arms ?? 0) * k, bow: (up ? -0.05 : 0.03) * rise, // hind end up first
    neck: b.long * (0.55 * b.low * head * (1 - s) + 0.30 * s * (what < 2 ? 1 : 0.3)), head: -0.06 * head + 0.22 * s, turn: b.long * r.side * (0.28 * k + s * (what === 0 ? -0.9 : what === 1 ? 0.4 : 0)), wag: what === 2 ? 1.1 * b.tail * s * sin(u * 4) : 0, jaw: what === 3 ? 0.35 * s : 0, tilt: what === 3 ? 0.2 * r.side * s : 0 };
}

/** Chooses, starts and ends acts. Gives what the animal does now; `m.doing.busy` says whether it must stand still for it. */
export function act(p: Party, m: Member, dt: number): Act | undefined {
  const d = m.doing, w = m.walker, seen = p.watched === m, habits = mine(m); if (w instanceof Swimmer) w.top = surfaces(d.now?.habit) || surfaces(d.plan?.habit);
  d.still = !m.y || m.route < 0 ? (w.speed < 0.02 && abs(w.turn) < 0.02 && !(w as unknown as { feet?: { swing: boolean }[] }).feet?.some((f) => f.swing) ? d.still + dt : 0) : 0;
  const rest = lying(p, m, dt); if (rest) return rest;
  const h = d.watching(p.time); if (h && !d.game && !d.trip?.stop && (!d.now || small(d.now.habit))) { d.now = undefined; const b = bearing(m, h.at.x, h.at.z); return { turn: 0.9 * d.body.long * clamp(b, -1, 1) * (m.y ? 0.5 : 1), neck: 0.28 * d.body.long, head: 0.13, lift: h.still ? 0.2 : 0 }; }
  if (d.now) {
    d.now.t += dt; const { habit, t, stage } = d.now; stage.v = w.speed; if (!m.y) stage.water = WATER - w.base - sin(2 * atan2(w.lay[2], w.lay[3])) * (MOUTH[m.kind]?.tip[0] ?? 0);
    if (t < habit.for - (small(habit) ? 0.35 : 0)) { const a = habit.act(t, stage); if (m.y < 0 && (a.up ?? 0) < 0) a.up! *= min(1, (stage.room ?? 0) / d.now.dip); /* never down to the bed */ if (a.mouth === undefined) return a; if (d.body.dip) return { ...MOUTH[m.kind], ...a }; const { mouth: _, ...rest } = a; return { ...rest, neck: (a.neck ?? 0) + d.body.low }; }
    d.now = undefined; d.next = p.time + (0.02 + d.rnd() * 0.3) * max(0.6, d.body.tempo);
  }
  if (p.time < FIRST) return; const g = d.game;
  if (g && g.at !== 'wait') return g.at === 'play' ? undefined : { wag: 0.7 * d.body.tail * sin(p.time * 5 + d.seed), head: 0.13 + 0.05 * sin(p.time * 3.1 + d.seed), turn: 0.35 * d.body.long * clamp(bearing(m, g.mate.walker.x, g.mate.walker.z), -1, 1), jaw: 0.06 }; // turning to or from the other, it can't keep still
  if (d.copy && p.time > d.copy.at) { if (!d.plan) { d.plan = { habit: d.copy.habit, by: p.time + 6, answer: true }; d.next = p.time; } d.copy = undefined; }
  if (d.plan) {
    if (p.time > d.plan.by) { d.plan = undefined; d.next = p.time; } else if (p.time > d.next && ready(p, m, d.plan.habit)) { const answers = d.plan.answer; begin(p, m, d.plan.habit); if (!answers) spread(p, m); return; }
    if (!d.plan || d.trip?.stop || p.time < d.next + (seen ? 2 : d.plan.asked ? 4 : 2.5) && (!d.plan.asked || p.time > d.plan.by - 88)) return; // while it has to wait, small things go on
  }
  if (p.time > d.next && !d.trip?.stop && !d.duel) choose(p, m, habits, seen);
}
/** The pastime furthest behind its share of the day, and in it what it has not done for longest. */
function choose(p: Party, m: Member, habits: Habit[], seen: boolean) {
  const d = m.doing, own = habits[0], long = p.time - FIRST + 60, left = stays(p, m), first = leading(p, m) === m, follows = moving(m) && m.lane !== undefined && !first, asked = !!d.plan;
  const may = habits.filter((h) => h !== d.last && able(p, m, h) && (!asked || ((h.any || h.breath || h.go) && h.for < 14)) && (!d.game || h.any) && !(follows && h.answer) && (h !== own || p.time - d.shown > 200 + 13 * (d.seed % 7)) && (!h.answer || d.since(h, p.time) > 90) && ready(p, m, h)), fresh = may.filter((h) => d.since(h, p.time) > h.for + (h.is === 'feed' ? 12 : h.name === 'yawns' ? 100 : 40)), can = fresh.length ? fresh : may; // the same thing again only after a while
  const mates = moving(m) || m.route < 0 ? [] : p.members.filter((o) => o.kind === m.kind && o.route === m.route), lookout = mates.length > 2 && mates[floor(p.time / 28) % mates.length] === m; // one of every group has its head up, in turns
  const lies = !asked && !(mates.length > 2 && mates.every((o) => o === m || o.doing.rest)) /* never all of them */ && !d.game && !m.y && wayOf(m.kind).rest !== 'none' && (lifeOf(m.kind).rest ?? wayOf(m.kind).rest) === 'lie' && d.still > 0.6 && left > 22 && !nearest(p, m, (o) => fears(m.kind, o.kind), d.body.long + 22) /* not with a hunter in sight */ && !(d.games < p.time + 30 && habits.some((h) => h.pair) && nearest(p, m, (o) => o.kind === m.kind && o.route === m.route, 99)) && !(seen && d.shown < p.time - 60);
  let best: Habit | 'lie' | undefined, top = -1e9; const kinds: Pastime[] = ['feed', 'rest', 'watch', 'groom', 'social'];
  for (const k of kinds) { const of = can.filter((h) => (h.is ?? 'social') === k); if (!of.length && !(k === 'rest' && lies)) continue; const s = (share(p, m, k) / 100) * long - d.spent[k] + d.rnd() * 14 + (lookout ? (k === 'watch' ? 25 : k === 'rest' ? -25 : 0) : 0); if (s <= top) continue; top = s; best = k === 'rest' && lies && d.since(own, p.time) > 0 ? 'lie' : of.reduce((a, b) => (d.since(b, p.time) * (0.6 + 0.4 * d.rnd()) * (b.any && left > 12 ? 0.5 : 1) > d.since(a, p.time) ? b : a)); }
  if (best === 'lie') { if (p.time - (p.begun.get(`${m.kind}${m.route}rests`) ?? -9) > 3) { lieDown(p, m, min(left - 6, 24 + d.rnd() * 34)); copied(p, m); return; } best = can.find((h) => h.any); }
  if (best) { begin(p, m, best); if (!asked) { spread(p, m); if (best.is === 'groom' || best.is === 'rest') copied(p, m, best); } } else d.next = p.time + 0.25;
}
/** Is a visit to the water due by the time it gets there? Then it keeps to the middle of its path. */
export const due = (p: Party, m: Member) => VISITS.some((v) => v.route === m.route) && p.time > m.doing.tripped + 20 && myTurn(p, m);
/** Metres on to where it leaves its loop for the water, when a visit is due. */
export function toWater(p: Party, m: Member) { const v = due(p, m) && !m.doing.trip && VISITS.find((x) => x.route === m.route), L = v && lengthOf(ROUTES[m.route]); return v && L ? (((v.from - m.s) % L) + L) % L : 1e9; }
/** Would like to stop: for an act that is done standing, when it was asked for. */
export const wants = (p: Party, m: Member) => { const h = m.doing.plan?.habit; return !!h && !h.any && !h.go && !h.water; };
/** Asks one animal for an act now, or as soon as it can: for the camera, films and tests. */
export function ask(p: Party, m: Member, name?: string) {
  const d = m.doing, all = mine(m), h = all.find((x) => x.name === name) ?? all[0]; if (d.now?.habit === h || d.plan?.habit === h || d.trip || d.game) return; if (d.rest) d.rest.until = min(d.rest.until, p.time);
  if (h.water) { d.tripped = -999; d.gone = all.filter((x) => x.water).indexOf(h); return; } if (h.pair && nearest(p, m, (o) => o.kind === m.kind && o.route === m.route, 99)) { d.games = 0; return; }
  if (able(p, m, h)) { if (d.now) { d.now = undefined; } d.plan = { habit: h, by: p.time + 90, asked: true }; d.next = p.time; }
}
/** The camera has come to it. At rest it is left alone a little while; walking, it does something small at once; then comes what only its kind does. */
export function noticed(p: Party, m: Member) {
  const d = m.doing, late = d.rest ? 8 : 0; if (d.rest) { d.rest.until = min(d.rest.until, p.time + late); d.rest.stir = min(d.rest.stir, p.time + 1); d.next = d.rest.until; }
  const now = d.now; if (p.time - d.shown > 40) ask(p, m); if (now && now.habit !== d.plan?.habit && now.t < now.habit.for - 1) d.now = now; else if (!d.rest && !d.now && !d.game) d.next = p.time;
}

// ---- two that play
/** Brings the one behind up to the one in front, turns that one round, and lets them play. Gives the order for this step, or nothing when the animal is on its own. */
export function play(p: Party, m: Member, slow: number, walk: number): Command | undefined {
  const d = m.doing, habit = mine(m).find((h) => h.pair), w = m.walker; if (!habit) return;
  if (!d.game) {
    if (p.time < d.games || p.time < FIRST || d.busy || d.trip) return; const mate = p.members.find((o) => o !== m && o.kind === m.kind && o.route === m.route); if (!mate || apart(m, mate) > 45) return; const e = mate.doing, L = lengthOf(ROUTES[m.route]), gap = (((m.s - mate.s) % L) + L) % L;
    if (e.busy || e.trip || gap > L / 2 + 1 || straight(m) < 1 || straight(m) > ROUTES[m.route].l * 2 - 1) return; // this one is in front, on a straight
    if (p.green?.some((g) => hypot(g.x - w.x, g.z - w.z) < bodyOf(m.kind).back + 0.6 + REACH[g.kind] * g.size)) { d.games = p.time + 0.7; return; } // it turns right round here: not among plants
    d.plan = e.plan = d.now = e.now = undefined; const until = p.time + 60; d.game = { mate, front: true, at: 'wait', until, habit }; e.game = { mate: m, front: false, at: 'wait', until, habit };
  }
  const g = d.game!, o = g.mate, near = apart(m, o), room = 2 * bodyOf(m.kind).front + 0.16 + 0.35 * bodyOf(m.kind).front, over = () => { for (const x of [m, o]) { x.doing.game = undefined; x.doing.now = undefined; x.doing.games = p.time + 45 + d.rnd() * 55; x.doing.next = p.time + x.doing.rnd() * 2; } o.held = m.held = false; const [a, b] = g.front ? [m, o] : [o, m]; a.mood = 'walk'; a.until = p.time + 16; b.mood = 'stand'; b.until = p.time + 14 + d.rnd() * 10; }; // the one in front goes on first, or they would stay nose to nose
  if (p.time > g.until && g.at !== 'play') { over(); return; }
  if (!g.front) return g.at === 'wait' && near > room + w.speed ** 2 / 1.5 ? undefined : { speed: 0, turn: clamp(bearing(m, o.walker.x, o.walker.z) * 1.2, -0.5, 0.5) * (g.at === 'play' || abs(bearing(m, o.walker.x, o.walker.z)) < 0.12 ? 0 : 1) };
  if (g.at === 'wait') { if (near < room + 0.4 && w.speed < 0.02 && o.walker.speed < 0.02) { g.at = o.doing.game!.at = 'turn'; d.now = o.doing.now = undefined; } return { speed: 0, turn: 0 }; }
  const [x, z] = beside(ROUTES[m.route], m.s + max(1, walk), laneOf(m)), err = g.at === 'back' ? bearing(m, x, z) : bearing(m, o.walker.x, o.walker.z);
  if (g.at === 'turn' && abs(err) < 0.12 && abs(w.turn) < 0.1) { g.at = o.doing.game!.at = 'play'; begin(p, m, g.habit); begin(p, o, g.habit, false); g.until = p.time + g.habit.for; }
  if (g.at === 'play') { if (p.time > g.until) { g.at = 'back'; g.until += 20; } return { speed: 0, turn: 0 }; }
  if (g.at === 'back' && abs(err) < 0.5) { over(); return { speed: slow, turn: 0 }; }
  return { speed: 0, turn: clamp(err * 1.4, -0.75, 0.75) };
}

// ---- to the water and back
/** Sets off when it passes the place, follows the way, and does what it came for. Gives the order for this step while it is away. */
/** How far along its loop it is past the place where this way comes back to it; behind it, less than 0. */
export const pastRejoin = (o: Member, v: number) => { const L = lengthOf(ROUTES[o.route]), e = o.s - VISITS[v].to; return e - L * Math.round(e / L); };
export function visit(p: Party, m: Member, g: { slow: number; walk: number; turn: number }): Command | undefined {
  const d = m.doing, w = m.walker; if (m.route < 0 || m.y) return;
  if (!d.trip) {
    const v = VISITS.findIndex((x) => x.route === m.route); if (v < 0 || p.time < FIRST || d.busy || d.game || p.time < d.tripped + (p.watched === m ? 20 : 70) || !myTurn(p, m) || (VISITS[v].back && !mine(m).some((h) => h.water)) /* nothing to do there */) return;
    const L = lengthOf(ROUTES[m.route]), past = (((m.s - VISITS[v].from) % L) + L) % L; if (past > 1.2 || abs(m.inset) > 0.4 || p.members.some((o) => o !== m && o.route === m.route && o.s < m.s)) return;
    m.inset = m.want = 0; m.face = undefined; d.plan = d.now = undefined; d.next = p.time + 1; d.trip = { v, back: false, d: 4, stop: 0 }; // aims a little ahead: a long animal would circle round a point beside it
  }
  const t = d.trip, way = t.back ? WAYS[t.v].back! : WAYS[t.v].out, end = (way.length - 1) / 4, at = (s: number): P => way[clamp(Math.round(s * 4), 0, way.length - 1)], ahead = (s: number) => { const [x, z] = at(s); return (x - w.x) * cos(w.h) - (z - w.z) * sin(w.h); };
  if (t.stop) { // at the edge: first what it came for, now and then a drink after it
    if (d.now?.habit.any) d.now = undefined; if (d.now || d.plan) return { speed: 0, turn: 0 }; const wet = mine(m).filter((h) => h.water);
    if (t.stop === 1 || (t.stop === 2 && wet.length > 1 && d.rnd() < 0.5)) { d.plan = { habit: wet[(d.gone++) % wet.length], by: p.time + 12 }; d.next = p.time; t.stop++; return { speed: 0, turn: 0 }; }
    t.stop = 0; t.back = true; t.d = 0; return { speed: 0, turn: 0 };
  }
  for (let i = 0; i < 12 && t.d < end; i++) { if (t.d > 0.5 && ahead(t.d) > 0) break; const [x, z] = at(t.d); if (hypot(x - w.x, z - w.z) > 3 && ahead(t.d) > 0) break; t.d += 0.25; }
  if (t.back && m.lane === undefined && end - t.d < 9 + long(m)) { // someone where it comes back to its loop: it waits a little way off, and the other gets up and goes
    const o = p.members.find((o) => { if (o === m || o.route !== m.route || o.doing.trip) return false; const gap = pastRejoin(o, t.v); return gap > -long(m) - 2 && gap < long(m) + 5; });
    if (o) { if (o.mood === 'stand') { o.mood = 'walk'; o.until = p.time + 14; if (o.doing.rest) o.doing.rest.until = min(o.doing.rest.until, p.time); } return { speed: 0, turn: 0 }; }
  }
  if (t.d >= end - (t.back || !WAYS[t.v].back ? 4 : 0.4)) { if (!t.back && WAYS[t.v].back) { t.stop = 1; return { speed: 0, turn: 0 }; } const L = lengthOf(ROUTES[m.route]), was = m.s; m.s = VISITS[t.v].to; while (m.s < was) m.s += L; d.trip = undefined; m.inset = -(m.lane ?? 0); /* the way back ends in the middle of the path: from there it drifts to its lane, or it would circle round a point beside it */ const mate = nearest(p, m, (o) => o.kind === m.kind, 14); if (mate) for (const [a, b] of [[m, mate], [mate, m]]) a.doing.heed = { at: b.walker, from: p.time + 1.5 * d.rnd(), until: p.time + 4.5, still: false }; /* back among them: a look at each other */ d.tripped = p.time; d.next = p.time + d.rnd(); m.until = max(m.until, p.time + 12); return; }
  const f = lifeOf(m.kind).floats, swims = w.base < WATER - draught(m) + 0.12, [x, z] = at(min(end, t.d + max(2.4, 1.6 * g.walk))), err = bearing(m, x, z), top = swims ? f?.turn ?? g.turn * 1.7 : g.turn, turn = clamp(err * 0.8, -top, top), stopping = !t.back && !!WAYS[t.v].back && end - t.d < 2.5;
  return { speed: (stopping ? g.slow : swims ? f?.pace ?? g.walk * 1.5 : abs(err) > 0.35 ? g.slow : g.walk) * clamp(1.75 - abs(err), 0.12, 1), turn };
}
/** The ground an animal walks on: `height`, but never lower than it floats. Today's trails are level to within a few millimetres, and count as flat. */
export const landOf = (kind: string) => { const line = WATER - (lifeOf(kind).floats?.draught ?? 9); return (x: number, z: number) => { const y = height(x, z); return abs(y) < 0.008 ? 0 : max(y, line); }; };
const felt = new WeakMap<Member, { x: number; z: number; h: number; y: number[] }>();
/** Keeps an animal on the ground, or afloat: at the height of the land under it, and tipped with it. Its feet find their own places (`tread` in motion.ts). Gives what swimming adds to its pose. */
export function settle(m: Member, dt: number, a?: Act): Act | undefined {
  const w = m.walker, d = m.doing, land = w.land; if (!land) return a; const b = bodyOf(m.kind), f = b.front * 0.32, k = b.back * 0.25, side = b.wide * 0.8, float = lifeOf(m.kind).floats, line = WATER - draught(m);
  let at = felt.get(m); if (!at || hypot(w.x - at.x, w.z - at.z) > 0.15 || abs(w.h - at.h) > 0.05) { // a little ahead, as the body follows a quarter of a second late
    const s = w.speed * 0.25, up = (x: number, z: number) => { const p = w.toWorld([x + s, 0, z]); return land(p[0], p[2]); }; felt.set(m, at = { x: w.x, z: w.z, h: w.h, y: [up(f, 0), up(-k, 0), up(0, side), up(0, -side)] });
  }
  const { y } = at; if (!w.base && !y.some(Boolean)) return a;
  const ease = 1 - Math.exp(-4 * dt), [tip, lean] = d.trip ? [1, 1] : w instanceof Walker ? TWO : FOUR, up = (y[0] - y[1]) / (f + k), over = (y[2] - y[3]) / (2 * side), pitch = atan(up * tip), roll = -atan(over * lean), near = (a: Q, b: Q) => { const c = a.map((v, i) => v + (b[i] - v) * ease), n = hypot(...c); return c.map((v) => v / n) as Q; };
  w.base += ((y[0] * k + y[1] * f) / (f + k) - w.base) * ease; w.lay = near(w.lay, qmul(RZ(pitch), RX(roll))); w.bed = near(w.bed, qmul(RZ(atan(up)), RX(-atan(over)))); if (!y.some(Boolean) && abs(w.base) < 1e-4) { w.base = 0; w.lay = [0, 0, 0, 1]; w.bed = [0, 0, 0, 1]; }
  if (!float) return a; const p = w.toWorld([0, 0, 0]), deep = smooth(line + 0.10, line - 0.12, height(p[0], p[2])); if (!d.trip || deep <= 0) return a;
  if (w instanceof Crawler) return { ...a, float: deep }; // it rows, and needs no help from its tail
  const beat = 2.1 * w.time; return { ...a, float: deep, wag: (a?.wag ?? 0) + 1.15 * deep * sin(beat), turn: (a?.turn ?? 0) - 0.10 * deep * sin(beat - 0.6), neck: (a?.neck ?? 0) + 0.05 * deep }; // the tail does the work
}
