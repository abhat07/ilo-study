// Who walks where: each animal follows its own loop, keeps its place in a herd, or stands on its spot. No drawing code. The routes in use never cross, so only animals on the same loop need to watch each other.
import { Crawler } from './crawl';
import { act, ask, Doing, due, FIRST, landOf, measure, noticed, pastRejoin, play, settle, toWater, visit, wants } from './doings';
import { build, lifeOf } from './life';
import { quiet, under } from './quiet';
import { Drama } from './scenes';
import { choose, DRIFT, face, homeward, laneOf } from './stays';
import { clamp, Mover, type Command } from './motion';
import { Swimmer } from './swim';
import { Walker } from './walk';
import { Walker4 } from './walk4';
import { beside, bodyOf, FINISHED, lengthOf, PLACES, random, ROUTES, STANDINS, swing, VISITS, WATER, WAYS } from './world';
import type { Place, Plant } from './river';

/** A place and its fixed number, which decides that animal's stride and habits, so it behaves the same whoever else is there. */
export type Home = Place & { y?: number; afloat?: number; n?: number };
export const numbered = (places: Home[] = PLACES): Home[] => places.map((p, n) => ({ ...p, n }));
/** Homes for this many of each kind, as far as the valley has room. Never filter PLACES itself: the plants leave room by it. */
export function homesFor(count: (kind: string) => number): Home[] { const used: Record<string, number> = {}; return numbered().filter((p) => (used[p.kind] = (used[p.kind] ?? 0) + 1) <= count(p.kind)); }

const { atan2, cos, hypot, sin } = Math;
/** Faster than its walk by this much when it hurries: more, and the feet no longer reach. */
const TROT = 1.4;
/** How long it stays where it has stopped, and how long it walks before it stops again: far enough for a new place, but not much more, since all they do on the way is walk and look about. */
const stay = (r: () => number) => 36 + r() * 20, leg = (m: Member, r: () => number) => ((m.lane === undefined ? 12 : 48) + r() * 8) / (GAIT[m.kind].walk * 0.8);
/** Speeds the walks were tuned at, from the stage 3 handover. */
export const GAIT: Record<string, { walk: number; slow: number; bend: number; turn: number; gap: number; yaw: number; pitch: number; jaw: number }> = {
  baryonyx: { walk: 1.3, slow: 0.6, bend: 1.1, turn: 0.35, gap: 13.5, yaw: 0.75, pitch: 0.2, jaw: 0.3 }, triceratops: { walk: 1, slow: 0.5, bend: 0.9, turn: 0.18, gap: 12.5, yaw: 0.6, pitch: 0.24, jaw: 0.14 },
};
for (const [k, s] of Object.entries(STANDINS)) GAIT[k] = { walk: s.walk, slow: s.walk / 2, bend: s.walk * 0.9, turn: s.turn, gap: s.gap, ...(FINISHED[k] ?? { yaw: 0, pitch: 0, jaw: 0 }) };
/** Moves a stand-in along its route: no legs, just pace and turning. */
export class Glider extends Mover {
  constructor() { super([], 0); }
  place(x: number, z: number, h: number) { this.x = x; this.z = z; this.h = h; }
  protected move(dt: number, c: Command) { const k = 1 - Math.exp(-dt * 1.5); this.speed += (c.speed - this.speed) * k; this.turn += (c.turn - this.turn) * k * 2; this.h += this.turn * dt; this.x += cos(this.h) * this.speed * dt; this.z -= sin(this.h) * this.speed * dt; }
  protected pose() {}
}
export interface Member { kind: string; walker: Mover; route: number; s: number; rnd: () => number; mood: 'walk' | 'slow' | 'stand'; until: number; held: boolean; /** metres it has drifted in from its lane, and how far it means to; the way it faces while it stands, if not along its path */ inset: number; want: number; face?: number; faced: number; y: number; look: { yaw: number; pitch: number; jaw: number; next: number }; /** in a herd: its side of the route, how far behind the leader it belongs, and the lag that sets it off again */ lane?: number; back: number; slack: number; doing: Doing }
export class Herd {
  members: Member[] = []; time = 0; /** the one the camera follows: it does more */ watched?: Member; /** plants they may eat */ green?: Plant[]; /** 0 by day, 1 by night */ night = 0; readonly begun = new Map<string, number>(); readonly drama = new Drama();
  /** `places`: who and where. Left out, it is the whole valley's usual herd. */
  constructor(count: number, make: (kind: string, seed: number) => Mover, places: Home[] = PLACES) {
    places.slice(0, count).forEach((p, i) => {
      const rnd = random(100 + (p.n ?? i) * 17), walker = make(p.kind, (p.n ?? i) + 1), route = p.route ?? -1, s = typeof p.at === 'number' ? p.at : 0;
      if (route >= 0) { const [x, z] = beside(ROUTES[route], s, p.lane), [a, b] = beside(ROUTES[route], s + 0.5, p.lane); walker.place(x, z, atan2(z - b, a - x)); } else { const [x, z, h] = p.at as [number, number, number]; walker.place(x, z, h); }
      if (!p.y && !ROUTES[route]?.y && (walker instanceof Walker || walker instanceof Walker4 || walker instanceof Crawler)) walker.land = landOf(p.kind);
      if (walker instanceof Swimmer) walker.dive = ROUTES[route]?.dive ?? 0;
      this.members.push({ kind: p.kind, walker, route, s, rnd, mood: route >= 0 ? 'walk' : 'stand', until: 15 + rnd() * 45, held: false, inset: 0, want: 0, faced: 0, y: p.y ?? ROUTES[route]?.y ?? 0, look: { yaw: 0, pitch: 0, jaw: 0, next: rnd() * 3 }, lane: p.lane, back: 0, slack: 1.5 + ((p.n ?? i) * 1.7) % 3, doing: new Doing(p.n ?? i, build(p.kind, walker.joints, (p.y ?? ROUTES[route]?.y ?? 0) < 0)) });
    });
    places.slice(0, count).forEach((p, i) => { // already out swimming when the valley opens
      const v = p.afloat === undefined ? -1 : VISITS.findIndex((x) => x.route === p.route); if (v < 0) return; const { walker: w, doing } = this.members[i], [x, z] = WAYS[v].out[p.afloat! * 4], [a, b] = WAYS[v].out[p.afloat! * 4 + 2];
      w.place(x, z, atan2(z - b, a - x)); w.base = WATER - lifeOf(p.kind).floats!.draught; doing.trip = { v, back: false, d: p.afloat!, stop: 0 };
    });
    for (const m of this.members) m.back = this.leader(m).s - m.s;
    for (let i = 0; i < 180; i++) this.step(1 / 60); // already moving when first seen
  }
  step(dt: number) { this.time += dt; if (this.time > FIRST) this.drama.step(this); for (const m of this.members) { const cmd = this.command(m); const doing = act(this, m, dt); cmd.act = settle(m, dt, this.time < FIRST ? doing : under(doing, m.doing.watching(this.time)?.still ? {} : quiet(m, this.time))); if (this.time > m.doing.look) { m.doing.look = this.time + 0.4; measure(this, m); } if (cmd.act?.wag) cmd.act.wag *= m.doing.swing; if (cmd.act?.turn && !m.doing.game) cmd.act.turn *= m.doing.sway; if (m.doing.busy) cmd.lookYaw = cmd.lookPitch = cmd.jaw = 0; m.walker.step(dt, cmd); if (m.inset !== m.want) m.inset += clamp(m.want - m.inset, -1, 1) * Math.min(Math.abs(m.want - m.inset), DRIFT * m.walker.speed * dt); } }
  /** Follow this one, or nobody: it soon shows what only its kind does. */
  watch(m?: Member) { if (m === this.watched) return; this.watched = m; if (m && this.time > FIRST) noticed(this, m); }
  /** Asks for an act by name, as soon as the animal can; without a name, its own. */
  perform(m: Member, name?: string) { ask(this, m, name); }
  /** The first of its herd; itself if it isn't in one. */
  private leader(m: Member) { return m.lane === undefined ? m : this.members.find((o) => o.route === m.route && o.lane !== undefined)!; }
  /** About to stop where a plant stands close to its tail: a few steps more, but not for ever. */
  private goOn(m: Member) { if (m.mood !== 'stand' && this.time > m.until && this.time < m.until + 0.6 && !m.doing.roomy && m.doing.on < 60) { m.until += 0.5; m.doing.on++; } else if (m.mood === 'stand') m.doing.on = 0; }
  /** Stops, or sets off for the next place. */
  private turnOver(m: Member) {
    const r = m.rnd, g = GAIT[m.kind]; m.mood = m.mood === 'stand' ? 'walk' : 'stand'; if (m.mood === 'stand') { m.until = this.time + stay(r); return; }
    const t = leg(m, r); m.until = this.time + t; m.doing.going = this.time + 14; if (this.time < FIRST) return; const group = m.lane === undefined ? [m] : this.members.filter((o) => o.route === m.route && o.lane !== undefined); if (due(this, m)) m.want = 0; else choose(this, m, group, t * g.walk, Math.max(1.5, (1.7 * g.walk) / g.turn));
  }
  /** Turns on the spot where it stands, and back again before it goes. Gives the turn, or nothing when it faces the way it should. */
  private stand(m: Member, going: boolean): number | undefined {
    const w = m.walker, top = (m.doing.duel ? 0.55 : 0.4) * GAIT[m.kind].turn, off = (h: number) => atan2(sin(h - w.h), cos(h - w.h));
    if (going && m.face !== undefined) { const e = off(homeward(m)); if (Math.abs(e) > 0.12) return clamp(e, -top, top); m.face = undefined; }
    if (going || m.y || m.route < 0 || m.doing.trip || m.doing.game || m.doing.busy || this.time < FIRST) return;
    if (this.time > m.faced && m.doing.still > 1.5 && m.mood === 'stand' && this.leader(m).until - this.time > 12) { m.faced = this.time + 18 + m.rnd() * 16; if (m.rnd() < 0.8) m.face = face(this, m) ?? m.face; }
    if (m.face !== undefined) { const e = off(m.face); if (Math.abs(e) > 0.04) return clamp(e, -top, top); }
  }
  /** How fast a herd animal goes: the leader below full pace, so that the others can catch up. Each sets off and stops in its own time. */
  private pace(m: Member, r: () => number): number {
    const g = GAIT[m.kind], lead = this.leader(m), behind = lead.s - m.back - m.s, trot = m.doing.hurry > this.time ? TROT : 1, top = m.y ? g.walk * 1.12 : g.walk * trot;
    if (m.y) return m === lead ? g.walk : clamp(lead.walker.speed + behind * 0.25, 0.85 * Math.min(g.walk, lead.walker.speed), top); // on the wing nobody stops
    if (m === lead) {
      this.goOn(m);
      const lag = Math.max(0, ...this.members.filter((o) => o.lane !== undefined && o.route === m.route && !o.held).map((o) => m.s - o.back - o.s));
      m.held = lag > (m.held ? 3 : 8); // waits for the last ones, but not for one that is itself waiting behind another: then nobody would ever move
      if (this.time > m.until) this.turnOver(m);
      return m.held || m.mood === 'stand' ? 0 : g.walk * (trot > 1 ? 0.92 * trot : 0.8);
    }
    m.held = false; const b = bodyOf(m.kind), r0 = ROUTES[m.route].r;
    // right behind another, or where its tail swings out in a bend. Measured straight, as the inside of a bend is shorter
    for (const o of this.members) { const in_ = laneOf(o) - laneOf(m); if (o !== m && o.route === m.route && o.s > m.s && in_ > -2 * b.wide - 0.6 && in_ < 2 * b.wide + 1 + swing(r0 - laneOf(o), b.back) + (o.face === undefined ? 0 : 0.6 * b.back) /* it has turned where it stands, so its tail lies across */ && hypot(o.walker.x - m.walker.x, o.walker.z - m.walker.z) < b.front + b.back + 2) { m.held = true; return 0; } }
    if (m.mood === 'stand' ? behind > (lead.held ? 1 : m.slack) /* it is being waited for: both would wait for ever */ : behind < 0) { m.mood = m.mood === 'stand' ? 'walk' : 'stand'; m.slack = 1 + r() * 4; }
    return m.mood === 'stand' ? 0 : clamp(g.walk * 0.7 * trot + behind * 0.15, g.slow, top);
  }
  private command(m: Member): Command {
    const g = GAIT[m.kind], w = m.walker, l = m.look, r = m.rnd; let speed = 0, turn = 0;
    const away = m.doing.busy ? (m.doing.trip || m.doing.game ? { speed: 0, turn: 0 } : undefined) : play(this, m, g.slow, g.walk) ?? visit(this, m, g), mate = m.doing.game && !m.doing.game.front; // off its loop, or with a friend
    if (away) { speed = away.speed; turn = away.turn; } else if (m.route >= 0) {
      const R = ROUTES[m.route], L = lengthOf(R);
      for (let i = 0; i < 8; i++) { if (m.face !== undefined || m.doing.duel) break; const [x, z] = beside(R, m.s + 0.1, laneOf(m)); if ((x - w.x) * cos(w.h) - (z - w.z) * sin(w.h) > 0) break; m.s += 0.1; }
      if (!m.y && wants(this, m) && m.mood !== 'stand' && this.time > this.leader(m).doing.going) { const lead = this.leader(m); for (const o of new Set([m, lead])) { o.mood = 'stand'; o.until = Math.max(lead.until, this.time + 8 + m.doing.plan!.habit.for); } }
      const alone = m.lane === undefined || !this.members.some((o) => o !== m && o.route === m.route);
      if (!m.y && alone && m.mood !== 'stand' && toWater(this, m) < 14) { m.want = 0; m.until = Math.max(m.until, this.time + 1); }
      if (m.doing.tripped === -999 && alone && m.mood === 'stand' && !m.doing.busy) m.mood = 'walk'; // asked to go to the water
      let pace = m.doing.busy || m.doing.duel || (!m.y && m.doing.watching(this.time)?.still) ? 0 : mate ? g.walk : m.lane === undefined ? undefined : this.pace(m, r); const go = m.doing.now?.habit.go;
      if (go) { pace = (pace ?? g.walk) * go(m.doing.now!.t); if (m.lane !== undefined) for (const o of this.members) if (o.route === m.route && o.s > m.s && hypot(o.walker.x - w.x, o.walker.z - w.z) < bodyOf(m.kind).front + bodyOf(m.kind).back + 2) pace = Math.min(pace, o.walker.speed); } // never into the one ahead
      const step = ((w.phase % 1) + 1) % 1, ease = pace === 0 && (!m.held || m === this.leader(m)) && w.speed > g.slow * 0.8 && (w.speed > g.slow * 1.05 || step > 0.72 || step < 0.05);
      if (ease) pace = g.slow; // slows down first, and never stops in the last part of a stride: that can leave a Diplodocus's front foot out of reach
      if (pace === undefined && !m.y) this.goOn(m);
      if (pace === undefined && this.time > m.until && !m.y) this.turnOver(m);
      if (pace === undefined) { let gap = L; for (const o of this.members) if (o !== m && o.route === m.route) { gap = Math.min(gap, (((o.s - m.s) % L) + L) % L); if (o.doing.trip?.back) { const e = -pastRejoin(m, o.doing.trip.v), b = bodyOf(m.kind); if (e > b.front + b.back + 2 && e < b.front + b.back + 8) gap = 0; } } // one is about to come back in front of it
      m.held = gap < g.gap + (m.held ? 4 : 0); } // wait for the one in front, then let it get well clear
      if (pace ?? (!m.held && m.mood !== 'stand')) {
        const [x, z] = beside(R, m.s + Math.max(3.2, 1.6 * g.walk), laneOf(m)), off = atan2(-(z - w.z), x - w.x) - w.h, err = atan2(sin(off), cos(off)); turn = clamp(err * 0.62, -g.turn, g.turn) * (m.y ? 1 : Math.min(1, w.speed / (0.5 * g.walk))); // it gets going before it turns, or the feet still down twist
        speed = pace !== undefined ? Math.min(pace, Math.abs(turn) > 0.03 && (go || !m.y) ? (go ? Math.max(g.walk, 0.8 * g.turn * R.r) : Math.min(g.bend, 0.65 * g.turn * (R.r - laneOf(m)))) : pace) : m.mood === 'slow' ? g.slow : Math.abs(turn) > 0.03 ? g.bend : g.walk;
      }
    }
    if (!away && m.route >= 0 && !m.y) { const spin = this.stand(m, speed > 0); if (m.face !== undefined) { speed = 0; turn = spin ?? 0; } if (m.doing.step) { speed = g.slow; turn = 0; } }
    if (this.time > l.next) { const still = speed === 0; l.yaw = (r() * 2 - 1) * (still ? 1 : 1 / 3) * g.yaw; l.pitch = (r() * 2 - 1) * (still ? 1 : 0.3) * g.pitch; l.jaw = still && r() < 0.35 ? g.jaw : 0; l.next = this.time + (l.jaw ? 1.3 : 3.5 + r() * 4); }
    return { speed, turn, lookYaw: l.yaw, lookPitch: l.pitch, jaw: l.jaw };
  }
}
/** Metres off its route: for tests. */
export const astray = (m: Member) => { if (m.route < 0) return 0; const off = (p: number[][]) => Math.min(...p.map(([x, z]) => hypot(x - m.walker.x, z - m.walker.z))), t = m.doing.trip; if (t) return Math.min(off(WAYS[t.v].out), off(WAYS[t.v].back ?? [[1e9, 0]])); return off([beside(ROUTES[m.route], m.s, laneOf(m))]); };
