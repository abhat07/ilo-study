// Who walks where: each animal follows its own loop, keeps its place in a herd, or stands on its spot. No drawing code. The routes in use never cross, so only animals on the same loop need to watch each other.
import { act, ask, Doing, play, settle, visit, wants } from './doings';
import { clamp, Mover, type Command } from './motion';
import { beside, bodyOf, FINISHED, lengthOf, PLACES, random, ROUTES, STANDINS, swing, WAYS } from './world';
import type { Place, Plant } from './river';

/** A place and its fixed number, which decides that animal's stride and habits, so it behaves the same whoever else is there. */
export type Home = Place & { y?: number; n?: number };
export const numbered = (places: Home[] = PLACES): Home[] => places.map((p, n) => ({ ...p, n }));
/** Homes for this many of each kind, as far as the valley has room. Never filter PLACES itself: the plants leave room by it. */
export function homesFor(count: (kind: string) => number): Home[] { const used: Record<string, number> = {}; return numbered().filter((p) => (used[p.kind] = (used[p.kind] ?? 0) + 1) <= count(p.kind)); }

const { atan2, cos, hypot, sin } = Math;
/** Speeds the walks were tuned at, from the stage 3 handover. */
const GAIT: Record<string, { walk: number; slow: number; bend: number; turn: number; gap: number; yaw: number; pitch: number; jaw: number }> = {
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
export interface Member { kind: string; walker: Mover; route: number; s: number; rnd: () => number; mood: 'walk' | 'slow' | 'stand'; until: number; held: boolean; y: number; look: { yaw: number; pitch: number; jaw: number; next: number }; /** in a herd: its side of the route, how far behind the leader it belongs, and the lag that sets it off again */ lane?: number; back: number; slack: number; doing: Doing }
export class Herd {
  members: Member[] = []; time = 0; /** the one the camera follows: it does more */ watched?: Member; /** plants they may eat */ green?: Plant[];
  /** `places`: who and where. Left out, it is the whole valley's usual herd. */
  constructor(count: number, make: (kind: string, seed: number) => Mover, places: Home[] = PLACES) {
    places.slice(0, count).forEach((p, i) => {
      const rnd = random(100 + (p.n ?? i) * 17), walker = make(p.kind, (p.n ?? i) + 1), route = p.route ?? -1, s = typeof p.at === 'number' ? p.at : 0;
      if (route >= 0) { const [x, z] = beside(ROUTES[route], s, p.lane), [a, b] = beside(ROUTES[route], s + 0.5, p.lane); walker.place(x, z, atan2(z - b, a - x)); } else { const [x, z, h] = p.at as [number, number, number]; walker.place(x, z, h); }
      this.members.push({ kind: p.kind, walker, route, s, rnd, mood: route >= 0 ? 'walk' : 'stand', until: 15 + rnd() * 45, held: false, y: p.y ?? ROUTES[route]?.y ?? 0, look: { yaw: 0, pitch: 0, jaw: 0, next: rnd() * 3 }, lane: p.lane, back: 0, slack: 1.5 + ((p.n ?? i) * 1.7) % 3, doing: new Doing(p.n ?? i) });
    });
    for (const m of this.members) m.back = this.leader(m).s - m.s;
    for (let i = 0; i < 180; i++) this.step(1 / 60); // already moving when first seen
  }
  step(dt: number) { this.time += dt; for (const m of this.members) { const cmd = this.command(m); cmd.act = settle(m, dt, act(this, m, dt)); if (m.doing.busy) cmd.lookYaw = cmd.lookPitch = cmd.jaw = 0; m.walker.step(dt, cmd); } }
  /** Follow this one, or nobody: it soon shows what only its kind does. */
  watch(m?: Member) { if (m === this.watched) return; this.watched = m; if (m && this.time > 15) ask(this, m); }
  /** Asks for an act by name, as soon as the animal can; without a name, its own. */
  perform(m: Member, name?: string) { ask(this, m, name); }
  /** The first of its herd; itself if it isn't in one. */
  private leader(m: Member) { return m.lane === undefined ? m : this.members.find((o) => o.route === m.route && o.lane !== undefined)!; }
  /** How fast a herd animal goes: the leader below full pace, so that the others can catch up. Each sets off and stops in its own time. */
  private pace(m: Member, r: () => number): number {
    const g = GAIT[m.kind], lead = this.leader(m), behind = lead.s - m.back - m.s, top = m.y ? g.walk * 1.12 : g.walk;
    if (m.y) return m === lead ? g.walk : clamp(lead.walker.speed + behind * 0.25, g.walk * 0.85, top); // on the wing nobody stops
    if (m === lead) {
      const lag = Math.max(0, ...this.members.filter((o) => o.lane !== undefined && o.route === m.route && !o.held).map((o) => m.s - o.back - o.s));
      m.held = lag > (m.held ? 3 : 8); // waits for the last ones, but not for one that is itself waiting behind another: then nobody would ever move
      if (this.time > m.until) { m.mood = m.mood === 'stand' ? 'walk' : 'stand'; m.until = this.time + (m.mood === 'stand' ? 14 + r() * 20 : 35 + r() * 50); }
      return m.held || m.mood === 'stand' ? 0 : g.walk * 0.8;
    }
    m.held = false; const b = bodyOf(m.kind), r0 = ROUTES[m.route].r;
    // right behind another, or where its tail swings out in a bend. Measured straight, as the inside of a bend is shorter
    for (const o of this.members) { const in_ = o.lane! - m.lane!; if (o !== m && o.route === m.route && o.s > m.s && in_ > -2 * b.wide - 0.6 && in_ < 2 * b.wide + 1 + swing(r0 - o.lane!, b.back) && hypot(o.walker.x - m.walker.x, o.walker.z - m.walker.z) < b.front + b.back + 2) { m.held = true; return 0; } }
    if (m.mood === 'stand' ? behind > m.slack : behind < 0) { m.mood = m.mood === 'stand' ? 'walk' : 'stand'; m.slack = 1 + r() * 4; }
    return m.mood === 'stand' ? 0 : clamp(g.walk * 0.7 + behind * 0.15, g.slow, top);
  }
  private command(m: Member): Command {
    const g = GAIT[m.kind], w = m.walker, l = m.look, r = m.rnd; let speed = 0, turn = 0;
    const away = m.doing.busy ? (m.doing.trip || m.doing.game ? { speed: 0, turn: 0 } : undefined) : play(this, m, g.slow, g.walk) ?? visit(this, m, g), mate = m.doing.game && !m.doing.game.front; // off its loop, or with a friend
    if (away) { speed = away.speed; turn = away.turn; } else if (m.route >= 0) {
      const R = ROUTES[m.route], L = lengthOf(R);
      for (let i = 0; i < 8; i++) { const [x, z] = beside(R, m.s + 0.1, m.lane); if ((x - w.x) * cos(w.h) - (z - w.z) * sin(w.h) > 0) break; m.s += 0.1; }
      if (!m.y && wants(this, m) && (m.lane === undefined || m === this.leader(m)) && m.mood !== 'stand') { m.mood = 'stand'; m.until = this.time + 6 + m.doing.plan!.habit.for; }
      let pace = m.doing.busy ? 0 : mate ? g.walk : m.lane === undefined ? undefined : this.pace(m, r); const go = m.doing.now?.habit.go;
      if (go) { pace = (pace ?? g.walk) * go(m.doing.now!.t); if (m.lane !== undefined) for (const o of this.members) if (o.route === m.route && o.s > m.s && hypot(o.walker.x - w.x, o.walker.z - w.z) < bodyOf(m.kind).front + bodyOf(m.kind).back + 2) pace = Math.min(pace, o.walker.speed); } // never into the one ahead
      const step = ((w.phase % 1) + 1) % 1, ease = pace === 0 && (!m.held || m === this.leader(m)) && w.speed > g.slow * 0.8 && (w.speed > g.slow * 1.05 || step > 0.72 || step < 0.05);
      if (ease) pace = g.slow; // slows down first, and never stops in the last part of a stride: that can leave a Diplodocus's front foot out of reach
      if (pace === undefined && this.time > m.until && !m.y) { const u = r(); m.mood = m.mood === 'stand' ? 'walk' : u < 0.45 ? 'stand' : u < 0.65 ? 'slow' : 'walk'; m.until = this.time + (m.mood === 'stand' ? 7 + r() * 12 : 20 + r() * 40); }
      if (pace === undefined) { let gap = L; for (const o of this.members) if (o !== m && o.route === m.route) gap = Math.min(gap, (((o.s - m.s) % L) + L) % L);
      m.held = gap < g.gap + (m.held ? 4 : 0); } // wait for the one in front, then let it get well clear
      if (pace ?? (!m.held && m.mood !== 'stand')) {
        const [x, z] = beside(R, m.s + Math.max(3.2, 1.6 * g.walk), m.lane), off = atan2(-(z - w.z), x - w.x) - w.h, err = atan2(sin(off), cos(off)); turn = clamp(err * 0.62, -g.turn, g.turn);
        speed = pace !== undefined ? Math.min(pace, Math.abs(turn) > 0.03 && (go || !m.y) ? (go ? Math.max(g.walk, 0.8 * g.turn * R.r) : Math.min(g.bend, 0.8 * g.turn * (R.r - (m.lane ?? 0)))) : pace) : m.mood === 'slow' ? g.slow : Math.abs(turn) > 0.03 ? g.bend : g.walk;
      }
    }
    if (this.time > l.next) { const still = speed === 0; l.yaw = (r() * 2 - 1) * (still ? 1 : 1 / 3) * g.yaw; l.pitch = (r() * 2 - 1) * (still ? 1 : 0.3) * g.pitch; l.jaw = still && r() < 0.35 ? g.jaw : 0; l.next = this.time + (l.jaw ? 1.3 : 3.5 + r() * 4); }
    return { speed, turn, lookYaw: l.yaw, lookPitch: l.pitch, jaw: l.jaw };
  }
}
/** Metres off its route: for tests. */
export const astray = (m: Member) => { if (m.route < 0) return 0; const off = (p: number[][]) => Math.min(...p.map(([x, z]) => hypot(x - m.walker.x, z - m.walker.z))), t = m.doing.trip; if (t) return Math.min(off(WAYS[t.v].out), off(WAYS[t.v].back ?? [[1e9, 0]])); return off([beside(ROUTES[m.route], m.s, m.lane)]); };
