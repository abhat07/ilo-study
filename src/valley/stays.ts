// Where an animal stops: a little inside its loop, a different distance each time, and turned its own way. It never leaves the open ground beside its path, so there is no path-finding. No drawing code.
import type { Member } from './herd';
import type { Party } from './doings';
import { wayOf } from './life';
import { clamp } from './motion';
import type { Plant } from './river';
import { beside, bodyOf, height, lengthOf, NESTS, REACH, ROUTES, stones } from './world';

const { abs, asin, ceil, cos, floor, hypot, min, sin } = Math;
/** Metres inside the middle of its loop it walks now: its place in the herd, and how far in it has drifted. */
export const laneOf = (m: Member) => (m.lane ?? 0) + m.inset;

/** Plants in squares of 6 m: going through every plant in the valley each time took too long. */
const squares = new WeakMap<object, Map<number, { x: number; z: number }[]>>(), SIDE = 6, key = (i: number, j: number) => i * 4096 + j;
export function around<T extends { x: number; z: number }>(all: T[], x: number, z: number, r: number): T[] {
  let g = squares.get(all) as Map<number, T[]> | undefined; if (!g) { squares.set(all, g = new Map()); for (const p of all) { const k = key(floor(p.x / SIDE), floor(p.z / SIDE)), at = g.get(k); if (at) at.push(p); else g.set(k, [p]); } }
  const out: T[] = []; for (let i = floor((x - r) / SIDE); i <= floor((x + r) / SIDE); i++) for (let j = floor((z - r) / SIDE); j <= floor((z + r) / SIDE); j++) { const at = g.get(key(i, j)); if (at) out.push(...at); } return out;
}
let hard: { x: number; z: number; r: number }[] | undefined;
/** Is there room for the whole animal here, from snout to tail tip, on level or very gentle ground and clear of plants, rocks and nests? */
export function free(green: Plant[], kind: string, x: number, z: number, h: number) {
  hard ??= [...stones().map((s) => ({ x: s.x, z: s.z, r: s.size })), ...NESTS.map(([a, b, r]) => ({ x: a, z: b, r: r * 1.75 }))];
  const b = bodyOf(kind), mid = (b.front - b.back) / 2, reach = (b.front + b.back) / 2 + 3, cx = x + mid * cos(h), cz = z - mid * sin(h), near = [...around(green, cx, cz, reach).map((g) => ({ x: g.x, z: g.z, r: REACH[g.kind] * g.size })), ...around(hard, cx, cz, reach + 3)], n = ceil((b.front + b.back) / 0.6), y = height(x, z), level = abs(y) < 0.005;
  for (let i = 0; i <= n; i++) { const f = -b.back + (i / n) * (b.front + b.back), w = f < -0.3 * b.back ? b.wide * 0.4 + 0.22 * min(abs(f), 7) : b.wide + 0.2 * Math.max(0, f - b.wide), a = x + f * cos(h), c = z - f * sin(h); if (abs(height(a, c) - (level ? 0 : y)) > (level ? 0.005 : 0.02 + 0.03 * abs(f))) return false; for (const g of near) if (hypot(g.x - a, g.z - c) < g.r + w + 0.5) return false; }
  return true;
}
/** The way its loop runs where it is. */
const along = (m: Member, s = m.s, lane = laneOf(m)) => { const R = ROUTES[m.route], [x, z] = beside(R, s, lane), [a, b] = beside(R, s + 0.4, lane); return { x, z, h: Math.atan2(z - b, a - x) }; };
/** Longer than this it keeps to its path and faces along it: its tail would sweep half the clearing. */
const LONG = 14;
/** Metres it drifts in or out for each metre it walks. */
export const DRIFT = 0.2;
/** Sets off: how far inside the loop the next stop is, `far` metres on. All of a herd drift together, so they keep their places. */
export function choose(p: Party, m: Member, group: Member[], far: number, room: number) {
  if (!p.green || bodyOf(m.kind).front + bodyOf(m.kind).back > LONG) return; const r = m.rnd; let to = 0;
  for (const want of [0.6 + 2.4 * r(), 0.4 + 1.2 * r()]) if (group.every((o) => { for (let s = 1; s < far + 14; s += 1.2) { const inset = o.inset + clamp(want - o.inset, -DRIFT * s, DRIFT * s), at = along(o, o.s + s, (o.lane ?? 0) + inset); if (ROUTES[o.route].r - (o.lane ?? 0) - inset < room || !free(p.green!, o.kind, at.x, at.z, at.h)) return false; } return true; })) { to = want; break; }
  for (const o of group) o.want = to;
}
/** Does another loop that is in use run through where it would stand facing this way? Whoever walks there needs the room. */
export function crossed(p: Party, m: Member, h: number) {
  const b = bodyOf(m.kind), w = m.walker, ways = [...new Set(p.members.map((o) => o.route))].filter((r) => r >= 0 && r !== m.route && !ROUTES[r].y).flatMap((r) => (dots[r] ??= Array.from({ length: ceil(lengthOf(ROUTES[r])) }, (_, i) => beside(ROUTES[r], i)))).filter(([x, z]) => hypot(x - w.x, z - w.z) < b.front + b.back + 4);
  for (let f = -b.back; f <= b.front; f += 0.6) if (ways.some(([x, z]) => hypot(x - w.x - f * cos(h), z - w.z + f * sin(h)) < b.wide + 3.4)) return true; return false;
}
const dots: Record<number, [number, number][]> = {};
/** Has stopped: which way to face, turned from the way of the path but not into a plant, or across the place of another in its herd. */
export function face(p: Party, m: Member): number | undefined {
  const b = bodyOf(m.kind), w = m.walker, at = along(m); if (!p.green || b.front + b.back > LONG || wayOf(m.kind).sprawls) return;
  for (let i = 0; i < 4; i++) {
    let u = (m.rnd() < 0.5 ? -1 : 1) * (0.25 + 0.5 * m.rnd());
    for (const o of p.members) if (o !== m && o.route === m.route && m.route >= 0) { const lat = -(o.walker.x - w.x) * sin(at.h) - (o.walker.z - w.z) * cos(at.h), head = lat * u > 0, spare = abs(lat) / 2 - b.wide - 0.85; if (abs(o.s - m.s) > 1.3 * (b.front + b.back)) continue; u = clamp(u, -1, 1) * min(1, asin(clamp(spare / (head ? b.front : b.back), 0, 1)) / abs(u)); }
    if (abs(u) > 0.12 && [0.5, 1].every((k) => free(p.green!, m.kind, w.x, w.z, at.h + u * k)) && (m.y || !crossed(p, m, at.h + u)) && !p.members.some((o) => o.route !== m.route && hypot(o.walker.x - w.x, o.walker.z - w.z) < b.front + b.back + 6)) return at.h + u;
  }
}
export const homeward = (m: Member) => along(m).h;
/** It has moved off its line without walking the loop: finds the nearest point on the loop again and how far inside it stands, so that it drifts back instead of cutting across. */
export function takePlace(m: Member) {
  const w = m.walker; let best = 1e9, s = m.s; for (let u = -6; u <= 6; u += 0.1) { const at = along(m, m.s + u, m.lane ?? 0), far = hypot(at.x - w.x, at.z - w.z); if (far < best) { best = far; s = m.s + u; } }
  const at = along(m, s, m.lane ?? 0); m.s = s; m.inset = -(w.x - at.x) * sin(at.h) - (w.z - at.z) * cos(at.h); m.want = clamp(m.inset, 0, 3);
}
