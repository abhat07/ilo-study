// Who walks where: each animal follows its own loop or stands on its spot. No drawing code. The routes in river.ts never cross, so only animals on the same loop need to watch each other.
import { clamp, type Command, type Mover } from './motion';
import { lengthOf, on, PLACES, random, ROUTES } from './river';

const { atan2, cos, hypot, sin } = Math;
/** Speeds the walks were tuned at, from the stage 3 handover. */
const GAIT: Record<string, { walk: number; slow: number; bend: number; turn: number; gap: number; yaw: number; pitch: number; jaw: number }> = {
  baryonyx: { walk: 1.3, slow: 0.6, bend: 1.1, turn: 0.35, gap: 13.5, yaw: 0.75, pitch: 0.2, jaw: 0.3 }, triceratops: { walk: 1, slow: 0.5, bend: 0.9, turn: 0.18, gap: 12.5, yaw: 0.6, pitch: 0.24, jaw: 0.14 },
};
export interface Member { kind: string; walker: Mover; route: number; s: number; rnd: () => number; mood: 'walk' | 'slow' | 'stand'; until: number; held: boolean; look: { yaw: number; pitch: number; jaw: number; next: number } }
export class Herd {
  members: Member[] = []; time = 0;
  constructor(count: number, make: (kind: string, seed: number) => Mover) {
    PLACES.slice(0, count).forEach((p, i) => {
      const rnd = random(100 + i * 17), walker = make(p.kind, i + 1), route = p.route ?? -1, s = typeof p.at === 'number' ? p.at : 0;
      if (route >= 0) { const [x, z] = on(ROUTES[route], s), [a, b] = on(ROUTES[route], s + 0.5); walker.place(x, z, atan2(z - b, a - x)); } else { const [x, z, h] = p.at as [number, number, number]; walker.place(x, z, h); }
      this.members.push({ kind: p.kind, walker, route, s, rnd, mood: route >= 0 ? 'walk' : 'stand', until: 15 + rnd() * 45, held: false, look: { yaw: 0, pitch: 0, jaw: 0, next: rnd() * 3 } });
    });
    for (let i = 0; i < 180; i++) this.step(1 / 60); // already moving when first seen
  }
  step(dt: number) { this.time += dt; for (const m of this.members) m.walker.step(dt, this.command(m)); }
  private command(m: Member): Command {
    const g = GAIT[m.kind], w = m.walker, l = m.look, r = m.rnd; let speed = 0, turn = 0;
    if (m.route >= 0) {
      const R = ROUTES[m.route], L = lengthOf(R);
      for (let i = 0; i < 8; i++) { const [x, z] = on(R, m.s + 0.1); if ((x - w.x) * cos(w.h) - (z - w.z) * sin(w.h) > 0) break; m.s += 0.1; }
      if (this.time > m.until) { const u = r(); m.mood = m.mood === 'stand' ? 'walk' : u < 0.45 ? 'stand' : u < 0.65 ? 'slow' : 'walk'; m.until = this.time + (m.mood === 'stand' ? 7 + r() * 12 : 20 + r() * 40); }
      let gap = L; for (const o of this.members) if (o !== m && o.route === m.route) gap = Math.min(gap, (((o.s - m.s) % L) + L) % L);
      m.held = gap < g.gap + (m.held ? 4 : 0); // wait for the one in front, then let it get well clear
      if (!m.held && m.mood !== 'stand') {
        const [x, z] = on(R, m.s + 3.2), off = atan2(-(z - w.z), x - w.x) - w.h, err = atan2(sin(off), cos(off)); turn = clamp(err * 0.62, -g.turn, g.turn);
        speed = m.mood === 'slow' ? g.slow : Math.abs(turn) > 0.03 ? g.bend : g.walk;
      }
    }
    if (this.time > l.next) { const still = speed === 0; l.yaw = (r() * 2 - 1) * (still ? 1 : 1 / 3) * g.yaw; l.pitch = (r() * 2 - 1) * (still ? 1 : 0.3) * g.pitch; l.jaw = still && r() < 0.35 ? g.jaw : 0; l.next = this.time + (l.jaw ? 1.3 : 3.5 + r() * 4); }
    return { speed, turn, lookYaw: l.yaw, lookPitch: l.pitch, jaw: l.jaw };
  }
}
/** Metres off its route: for tests. */
export const astray = (m: Member) => { if (m.route < 0) return 0; const [x, z] = on(ROUTES[m.route], m.s); return hypot(x - m.walker.x, z - m.walker.z); };
