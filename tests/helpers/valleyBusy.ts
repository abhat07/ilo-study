import type { Herd, Member } from '../../src/valley/herd';
import type { Command, Q, V } from '../../src/valley/motion';
import { bodyOf } from '../../src/valley/world';

const apart = (a: Q, b: Q) => 2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3])));
interface Inside { pose(c: Command): void; act: Record<string, number>; q: Q[]; t: V[]; s: V[]; wq: Q[]; wp: V[]; over: number; reared?: number; speed: number }
const LISTS = ['q', 't', 's', 'wq', 'wp'] as const, SMALL = /^(lid|eye|throat|belly|ribs)/;
/** How the pose differs from the plain walk, stand, stroke or wingbeat it would have at this very moment: how far each joint has turned from that, and how far the hips are above or below it. The animal is put back as it was. */
export function beyond(m: Member) {
  const w = m.walker as unknown as Inside, act = { ...w.act }, keep = LISTS.map((k) => [...w[k]]), { over, reared } = w, hips = m.walker.names.pelvis ?? 0, was = w.q.map((q) => [...q] as Q), high = w.wp[hips][1];
  for (const k in w.act) w.act[k] = 0; w.pose({ speed: w.speed, turn: 0 });
  const joints = was.map((q, i) => (SMALL.test(m.walker.joints[i].name) ? 0 : apart(q, w.q[i]))), up = high - w.wp[hips][1] + m.walker.air;
  Object.assign(w.act, act); LISTS.forEach((k, i) => (w[k] as unknown[]).splice(0, keep[i].length, ...keep[i])); w.over = over; if (reared !== undefined) w.reared = reared;
  return { joints, up };
}
/** What a watcher could see each animal do. "Busy" is measured from the pose and not from what the code says it is doing: a joint at least 0.08 radians or the hips 3% of its length away from the plain pose, or it lies down and has stirred in the last 20 seconds. */
export class Meter {
  readonly seen: { m: Member; n: number; busy: number; gap: number; dull: number; dullAt: number; did: Map<string, number>; pose: number[]; stirred: number; starts: [number, string][]; was?: string }[];
  constructor(private herd: Herd) { this.seen = herd.members.map((m) => ({ m, n: 0, busy: 0, gap: 0, dull: 0, dullAt: 0, did: new Map(), pose: [], stirred: herd.time, starts: [] })); }
  /** What it is doing by name, for the count of different things. */
  static what(m: Member): string | undefined { const d = m.doing as Member['doing'] & { rest?: { low: number } }; return d.now?.habit.name ?? (d.heed ? 'watches' : d.game ? 'plays' : (d.rest?.low ?? 0) > 0.3 ? 'rests' : d.trip ? 'goes to the water' : undefined); }
  static visible(m: Member, r?: { pose: number[]; stirred: number }, time = 0) {
    const { joints, up } = beyond(m), b = bodyOf(m.kind), most = Math.max(...joints), low = !m.y && ((m.doing as { rest?: { low: number } }).rest?.low ?? 0) > 0.3;
    if (r && (!r.pose.length || joints.some((a, i) => Math.abs(a - r.pose[i]) > 0.08))) { r.pose = joints; r.stirred = time; }
    return low ? !r || time - r.stirred < 20 : most > 0.08 || Math.abs(up) > 0.03 * (b.front + b.back);
  }
  /** Call every `dt` seconds. */
  sample(dt: number) {
    for (const s of this.seen) { const on = Meter.visible(s.m, s, this.herd.time), what = Meter.what(s.m); s.n++; if (on) { s.busy++; s.gap = 0; if (what) s.did.set(what, (s.did.get(what) ?? 0) + 1); } else { s.gap += dt; if (s.gap > s.dull) { s.dull = s.gap; s.dullAt = this.herd.time; } } if (what !== s.was) { if (what) s.starts.push([this.herd.time, what]); s.was = what; } }
  }
  /** For each kind: the least busy animal, the longest dull stretch, how many different things the poorest did, and the largest share any one thing took. */
  kinds() {
    const out = new Map<string, { busy: number; mean: number; dull: number; dullAt: number; things: number; most: number; top: string }>();
    for (const s of this.seen) { const busy = s.busy / s.n, top = [...s.did].sort((a, b) => b[1] - a[1])[0] ?? ['nothing', 0], o = out.get(s.m.kind) ?? { busy: 1, mean: 0, dull: 0, dullAt: 0, things: 99, most: 0, top: '' }; o.busy = Math.min(o.busy, busy); o.mean += busy / this.seen.filter((x) => x.m.kind === s.m.kind).length; if (s.dull > o.dull) { o.dull = s.dull; o.dullAt = s.dullAt; } o.things = Math.min(o.things, s.did.size); if (top[1] / s.n > o.most) { o.most = top[1] / s.n; o.top = top[0]; } out.set(s.m.kind, o); }
    return out;
  }
}
