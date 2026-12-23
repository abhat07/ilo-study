// Who walks where: each animal follows its own loop or stands on its spot. No drawing code. The routes in river.ts never cross, so only animals on the same loop need to watch each other.
import { clamp, Mover, type Command } from './motion';
import { FINISHED, lengthOf, on, PLACES, random, ROUTES, STANDINS } from './world';
import type { Place } from './river';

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
export interface Member { kind: string; walker: Mover; route: number; s: number; rnd: () => number; mood: 'walk' | 'slow' | 'stand'; until: number; held: boolean; y: number; look: { yaw: number; pitch: number; jaw: number; next: number } }
export class Herd {
  members: Member[] = []; time = 0;
  /** `places`: who and where. Left out, it is the whole valley's usual herd. */
  constructor(count: number, make: (kind: string, seed: number) => Mover, places: Home[] = PLACES) {
    places.slice(0, count).forEach((p, i) => {
      const rnd = random(100 + (p.n ?? i) * 17), walker = make(p.kind, (p.n ?? i) + 1), route = p.route ?? -1, s = typeof p.at === 'number' ? p.at : 0;
      if (route >= 0) { const [x, z] = on(ROUTES[route], s), [a, b] = on(ROUTES[route], s + 0.5); walker.place(x, z, atan2(z - b, a - x)); } else { const [x, z, h] = p.at as [number, number, number]; walker.place(x, z, h); }
      this.members.push({ kind: p.kind, walker, route, s, rnd, mood: route >= 0 ? 'walk' : 'stand', until: 15 + rnd() * 45, held: false, y: p.y ?? ROUTES[route]?.y ?? 0, look: { yaw: 0, pitch: 0, jaw: 0, next: rnd() * 3 } });
    });
    for (let i = 0; i < 180; i++) this.step(1 / 60); // already moving when first seen
  }
  step(dt: number) { this.time += dt; for (const m of this.members) m.walker.step(dt, this.command(m)); }
  private command(m: Member): Command {
    const g = GAIT[m.kind], w = m.walker, l = m.look, r = m.rnd; let speed = 0, turn = 0;
    if (m.route >= 0) {
      const R = ROUTES[m.route], L = lengthOf(R);
      for (let i = 0; i < 8; i++) { const [x, z] = on(R, m.s + 0.1); if ((x - w.x) * cos(w.h) - (z - w.z) * sin(w.h) > 0) break; m.s += 0.1; }
      if (this.time > m.until && !m.y) { const u = r(); m.mood = m.mood === 'stand' ? 'walk' : u < 0.45 ? 'stand' : u < 0.65 ? 'slow' : 'walk'; m.until = this.time + (m.mood === 'stand' ? 7 + r() * 12 : 20 + r() * 40); }
      let gap = L; for (const o of this.members) if (o !== m && o.route === m.route) gap = Math.min(gap, (((o.s - m.s) % L) + L) % L);
      m.held = gap < g.gap + (m.held ? 4 : 0); // wait for the one in front, then let it get well clear
      if (!m.held && m.mood !== 'stand') {
        const [x, z] = on(R, m.s + Math.max(3.2, 1.6 * g.walk)), off = atan2(-(z - w.z), x - w.x) - w.h, err = atan2(sin(off), cos(off)); turn = clamp(err * 0.62, -g.turn, g.turn);
        speed = m.mood === 'slow' ? g.slow : Math.abs(turn) > 0.03 ? g.bend : g.walk;
      }
    }
    if (this.time > l.next) { const still = speed === 0; l.yaw = (r() * 2 - 1) * (still ? 1 : 1 / 3) * g.yaw; l.pitch = (r() * 2 - 1) * (still ? 1 : 0.3) * g.pitch; l.jaw = still && r() < 0.35 ? g.jaw : 0; l.next = this.time + (l.jaw ? 1.3 : 3.5 + r() * 4); }
    return { speed, turn, lookYaw: l.yaw, lookPitch: l.pitch, jaw: l.jaw };
  }
}
/** Metres off its route: for tests. */
export const astray = (m: Member) => { if (m.route < 0) return 0; const [x, z] = on(ROUTES[m.route], m.s); return hypot(x - m.walker.x, z - m.walker.z); };
