// What animals notice about each other, and the few larger things that happen between kinds: a hunter comes to drink and the herd bunches, two bulls square up. One scene at a time, with a way out of every step. No drawing code. The only place, with habits.ts, where kinds go by name.
import { ask, begin, moving, type Party } from './doings';
import type { Habit } from './habits';
import type { Member } from './herd';
import { fears, lifeOf, wayOf } from './life';
import { crossed, free, homeward, takePlace } from './stays';
import { bodyOf, random, STOPS, VISITS } from './world';

const { atan2, ceil, cos, hypot, max, min, sin } = Math;
interface At { x: number; z: number }
const apart = (a: Member, b: Member) => hypot(a.walker.x - b.walker.x, a.walker.z - b.walker.z), long = (k: string) => bodyOf(k).front + bodyOf(k).back;
const wrap = (a: number) => atan2(sin(a), cos(a)), towards = (a: At, b: At) => atan2(-(b.z - a.z), b.x - a.x);
/** All of a kind on the same loop. */
const group = (p: Party, m: Member) => (m.route < 0 ? [m] : p.members.filter((o) => o.kind === m.kind && o.route === m.route));
const of = (p: Party, kind: string) => p.members.filter((o) => o.kind === kind);

/** Lifts its head and watches something; `still`: stops dead for it. */
export function heed(p: Party, m: Member, at: At, seconds: number, still = false, wait = 0) { const d = m.doing; d.heed = { at, from: p.time + wait, until: p.time + wait + seconds, still }; if (d.rest) d.rest.stir = min(d.rest.stir, p.time + wait); }
/** One after another, never together. */
const ripple = (p: Party, all: Member[], at: At, seconds: number, still = false) => all.forEach((m, i) => heed(p, m, at, seconds + 3 * m.doing.rnd(), still, 0.15 + i * 0.35 + 0.3 * m.doing.rnd()));
/** Gets up and goes on along its loop at a trot, `far` metres, the whole group. */
export function hurry(p: Party, all: Member[], far: number) {
  for (const m of all) { const d = m.doing; if (d.trip || d.game || m.route < 0 || m.y) continue; const t = far / (1.3 * (bodyOf(m.kind) as { walk?: number }).walk! || 1); d.hurry = p.time + t + 5; if (d.rest) d.rest.until = min(d.rest.until, p.time); if (d.busy && d.now) d.now = undefined; d.plan = undefined; d.next = p.time + 1 + d.rnd() * 2; m.mood = 'walk'; m.until = p.time + t + 3; if (m.face !== undefined) m.face = homeward(m); }
}
/** What each does when a hunter comes too near, by its way of life. */
export function alarm(p: Party, m: Member, by: Member) {
  const all = group(p, m), how = lifeOf(m.kind).alarm ?? wayOf(m.kind).alarm, at = by.walker; for (const o of all) o.doing.wary = p.time + 110 + 60 * o.doing.rnd(); if (how === 'ignore') return;
  if (how === 'dive') { ask(p, m, 'dives and comes up again'); return; }
  ripple(p, all, at, how === 'run' ? 2.5 : 5, how !== 'bunch'); if (how === 'run' || how === 'bunch') for (const o of all) o.doing.flee = p.time + 4;
}
/** One animal a step looks up: a hunter too near, or something big going by. */
let turn = 0;
function notice(p: Party) {
  if (!p.members.length) return;
  const m = p.members[turn++ % p.members.length], d = m.doing; if (d.flee && p.time > d.flee) { const all = group(p, m); for (const o of all) o.doing.flee = 0; hurry(p, all, 9); return; }
  if (p.time < d.wary || d.heed || d.game || d.trip || d.busy) return;
  for (const o of p.members) {
    if (o.kind === m.kind || !!o.y !== !!m.y || o.walker.speed < 0.3) continue; const far = apart(m, o); if (far > 26) continue; const L = long(o.kind);
    if (fears(m.kind, o.kind) && far < L + 8) { alarm(p, m, o); return; }
    if (far < 15 && L > 1.4 * long(m.kind)) { d.wary = p.time + 40 + 30 * d.rnd(); heed(p, m, o.walker, 2.5 + 2 * d.rnd()); return; }
  }
}

// ---- scenes
type Run = Generator<undefined, string | void, void>;
/** Waits, but never for ever. Says whether it happened. */
function* until(p: Party, seconds: number, ok: () => boolean = () => false): Generator<undefined, boolean, void> { const end = p.time + seconds; while (p.time < end) { if (ok()) return true; yield; } return false; }
const facing = (T: number, name: string, act: Habit['act']): Habit => ({ name, for: T, act });
const e = (t: number, T: number, a = 1) => min(1, t / a) * min(1, max(0, T - t) / a), soft = (k: number) => k * k * (3 - 2 * k);
/** Heads low, horns swinging, first one way and then the other. */
const SWING = facing(11, 'swings its horns at another', (t, c) => { const k = soft(e(t, 11, 1.4)); return { neck: -0.30 * k, head: -0.16 * k, turn: 0.42 * c.side * sin(t * 1.5) * k, tilt: 0.24 * c.side * sin(t * 1.5 + 0.6) * k, wag: 0.6 * sin(t * 2.2) * k, bow: -0.03 * k }; });
/** Horns together: both lean in, give a little, and lean in again. */
const PUSH = facing(9, 'locks horns and pushes', (t, c) => { const k = soft(e(t, 9, 1.2)), shove = 0.5 + 0.5 * sin(t * 1.7 + (c.side > 0 ? 0 : Math.PI)); return { neck: (-0.34 - 0.05 * shove) * k, head: -0.20 * k, turn: 0.10 * c.side * k, tilt: 0.28 * c.side * k, bow: (-0.02 - 0.025 * shove) * k, wag: 0.45 * sin(t * 3) * k, drop: 0.02 * shove * k }; });

/** Horns reach each other when the two stand at most this much further apart than two heads. */
const CLASH = 0.6;
/** Can it turn round to `to` here without its tail or horns meeting a plant or another animal? */
function turnable(p: Party, m: Member, to: number, but: Member) {
  const w = m.walker, b = bodyOf(m.kind), u = wrap(to - w.h), near = p.members.filter((o) => o !== m && o !== but && apart(o, m) < 14).flatMap((o) => o.walker.wp.map((q) => o.walker.toWorld(q))), n = max(2, ceil(Math.abs(u) / 0.4));
  for (let i = 1; i <= n; i++) { const h = w.h + (u * i) / n; if (!free(p.green ?? [], m.kind, w.x, w.z, h)) return false; for (let f = -b.back; f <= b.front; f += 0.6) if (near.some((q) => hypot(q[0] - w.x - f * cos(h), q[2] - w.z + f * sin(h)) < b.wide + (i === n ? 1.1 : 0.5))) return false; if (crossed(p, m, h)) return false; }
  return true;
}
interface Scene { name: string; /** which view in STOPS */ area: number; /** who is in it, when it can be played now */ cast(p: Party): Member[] | undefined; run(p: Party, cast: Member[]): Run }
/** Sends one to the water, and waits until it has left its loop. */
function* toWater(p: Party, m: Member) { m.doing.tripped = -999; const went = yield* until(p, 100, () => !!m.doing.trip); if (!went) m.doing.tripped = p.time; return went; }
const thirsty = (m?: Member) => !!m && !m.doing.trip && VISITS.some((v) => v.route === m.route);

export const SCENES: Scene[] = [
  { name: 'a hunter comes to drink', area: 2, cast: (p) => { const h = of(p, 'carcharodontosaurus').filter(thirsty)[0], herd = of(p, 'parasaurolophus').filter((m) => m.walker.x > 150 && !m.doing.trip); return h || herd.length ? [...(h ? [h] : []), ...herd] : undefined; },
    *run(p, cast) {
      const hunter = cast.find((m) => m.kind === 'carcharodontosaurus'), herd = cast.filter((m) => m !== hunter), at = hunter?.walker ?? { x: 408, z: 60 }; if (hunter && !(yield* toWater(p, hunter))) return 'it never set out';
      yield* until(p, 9);
      if (herd.length) {
        const first = herd.reduce((a, b) => (hypot(b.walker.x - at.x, b.walker.z - at.z) < hypot(a.walker.x - at.x, a.walker.z - at.z) ? b : a)); heed(p, first, at, 3, true); yield* until(p, 3);
        ask(p, first, 'trumpets, and the herd answers'); yield* until(p, 10, () => !!first.doing.now && !first.doing.now.habit.any); ripple(p, herd.filter((m) => m !== first), at, 6); yield* until(p, 7);
        hurry(p, herd, hunter ? 16 : 10); yield* until(p, 15); for (const m of herd) if (m.doing.rnd() < 0.5) heed(p, m, at, 2 + 2 * m.doing.rnd(), false, 6 * m.doing.rnd());
      }
      if (hunter) yield* until(p, 70, () => !hunter.doing.trip);
    } },
  { name: 'a hunter passes', area: 0, cast: (p) => { const hunter = of(p, 'yutyrannus')[0], small = [...of(p, 'psittacosaurus'), ...of(p, 'sinosauropteryx')].filter((m) => !hunter || apart(m, hunter) < 45); return small.length ? [...(hunter ? [hunter] : []), ...small] : hunter && [hunter]; },
    *run(p, cast) {
      const hunter = cast.find((m) => m.kind === 'yutyrannus'), small = cast.filter((m) => m.kind === 'psittacosaurus'), tiny = cast.filter((m) => m.kind === 'sinosauropteryx'), at = hunter?.walker ?? { x: -326, z: -52 };
      if (hunter) { ask(p, hunter, 'follows a trail'); if (small[0]) yield* until(p, 60, () => apart(hunter, small[0]) < 13); } for (const m of cast) m.doing.wary = p.time + 120;
      ripple(p, small, at, 4, true); ripple(p, tiny, at, 9, true); yield* until(p, 5.5); hurry(p, small, 9); yield* until(p, 11); ripple(p, small, at, 3);
      yield* until(p, 6);
    } },
  { name: 'two square up', area: 1, cast: (p) => {
      const all = of(p, 'triceratops'); if (all.length === 1) return all; const b = bodyOf('triceratops'), fresh = (all.find((m) => m.lane !== undefined)?.until ?? 0) > p.time + 24, /* the herd has only just stopped, or it would stand too long */ idle = !fresh ? [] : group(p, all.find((m) => m.lane !== undefined)!).filter((m) => m.mood === 'stand' && m.doing.still > 1 && !m.doing.rest && !m.doing.trip && m.route >= 0);
      const round = (a: Member, o: Member) => max(...[[a, o], [o, a]].map(([m, to]) => Math.abs(wrap(towards(m.walker, to.walker) - m.walker.h)))); // the least turning first: they turn slowly
      const pairs = idle.flatMap((a, i) => idle.slice(i + 1).map((o) => [a, o])).filter(([a, o]) => apart(a, o) > 2 * b.front - 0.6 && apart(a, o) < 2 * b.front + 6 && round(a, o) < 2.5).sort((x, y) => round(x[0], x[1]) - round(y[0], y[1]));
      return pairs.find(([a, o]) => turnable(p, a, towards(a.walker, o.walker), o) && turnable(p, o, towards(o.walker, a.walker), a));
    }, *run(p, [a, o]) {
      if (!o) { ask(p, a, 'rubs its horns in the ferns'); yield* until(p, 30, () => a.doing.now?.habit.name === 'rubs its horns in the ferns'); yield* until(p, 8); return; }
      const pair = [a, o], all = group(p, a), lead = all.find((m) => m.lane !== undefined) ?? a, hold = () => { for (const m of new Set([lead, a, o])) { m.mood = 'stand'; m.until = max(m.until, p.time + 6); } }, face = (m: Member, to: Member) => { m.face = m.walker.h + wrap(towards(m.walker, to.walker) - m.walker.h); m.faced = p.time + 60; };
      const leave = () => { lead.mood = 'walk'; lead.until = p.time + 75; }; // the herd moves on, a good way after so long a stop
      for (const m of pair) { m.doing.now = m.doing.plan = undefined; m.doing.duel = true; } face(a, o); face(o, a);
      try {
        const round = (m: Member, to: Member) => Math.abs(wrap(towards(m.walker, to.walker) - m.walker.h)) < 0.1 && Math.abs(m.walker.turn) < 0.02;
        for (const [m, to] of [[a, o], [o, a]]) heed(p, m, to.walker, 45); const faced = yield* until(p, 45, () => { hold(); return round(a, o) && round(o, a); }); if (!faced) return 'they never faced each other';
        const reach = 2 * bodyOf(a.kind).front + CLASH; for (const m of pair) { m.doing.heed = undefined; begin(p, m, SWING); m.doing.now!.stage.side = m === a ? 1 : -1; } yield* until(p, 11.4, () => (hold(), false));
        if (apart(a, o) > reach) { for (const m of pair) { m.face = undefined; m.doing.step = true; heed(p, m, (m === a ? o : a).walker, 14); } yield* until(p, 14, () => { hold(); return apart(a, o) < reach + 0.25; }); for (const m of pair) { m.doing.step = false; m.doing.heed = undefined; m.face = m.walker.h; } yield* until(p, 3, () => { hold(); return pair.every((m) => m.walker.speed < 0.02); }); }
        const push = apart(a, o) < reach + 0.4 ? PUSH : SWING; for (const m of pair) { begin(p, m, push); m.doing.now!.stage.side = m === a ? 1 : -1; } yield* until(p, push.for + 0.4, () => (hold(), false));
        for (const m of pair) takePlace(m); const [loser, winner] = a.doing.rnd() < 0.5 ? [a, o] : [o, a]; loser.face = homeward(loser); heed(p, winner, loser.walker, 6); yield* until(p, 6, () => (hold(), false)); winner.face = homeward(winner); if (!pair.includes(lead)) leave(); yield* until(p, 25, () => { for (const m of pair) { m.mood = 'stand'; m.until = max(m.until, p.time + 1); } return pair.every((m) => Math.abs(wrap(homeward(m) - m.walker.h)) < 0.15); });
      } finally { if (lead.mood !== 'walk') leave(); for (const m of pair) { m.doing.duel = m.doing.step = false; takePlace(m); m.face = homeward(m); } }
    } },
  { name: 'two show their claws', area: 1, cast: (p) => { const all = of(p, 'baryonyx').filter((m) => !m.doing.trip && !m.doing.rest && m.route >= 0); return all.length ? all.slice(0, all[1] && apart(all[0], all[1]) < 45 ? 2 : 1) : undefined; },
    *run(p, [a, o]) {
      const claws = 'shows its thumb claws', shown = (m: Member) => m.doing.now?.habit.name === claws; if (o) { heed(p, a, o.walker, 3); heed(p, o, a.walker, 3, false, 0.8); yield* until(p, 4); }
      ask(p, a, claws); yield* until(p, 30, () => shown(a)); if (!o) { yield* until(p, 6); return; } yield* until(p, 2.5); ask(p, o, claws); yield* until(p, 30, () => shown(o)); yield* until(p, 7);
      const loser = a.doing.rnd() < 0.5 ? a : o; loser.mood = 'walk'; loser.until = p.time + 14; heed(p, loser === a ? o : a, loser.walker, 5); yield* until(p, 6);
    } },
  { name: 'something slides into the river', area: 1, cast: (p) => { const s = of(p, 'sarcosuchus').filter(thirsty)[0]; return s && [s]; },
    *run(p, [s]) {
      if (!(yield* toWater(p, s))) return 'it never set out'; yield* until(p, 6);
      ripple(p, p.members.filter((m) => m !== s && !moving(m) && apart(m, s) < 45).sort((a, b) => apart(a, s) - apart(b, s)).slice(0, 6), s.walker, 5); yield* until(p, 90, () => !s.doing.trip);
    } },
  { name: 'a shape passes below', area: 3, cast: (p) => { const all = of(p, 'ichthyosaurus'), h = [...of(p, 'liopleurodon'), ...of(p, 'mosasaurus')]; return all.length || h.length ? [...h.slice(0, 1), ...all] : undefined; },
    *run(p, cast) {
      const prey = cast.filter((m) => m.kind === 'ichthyosaurus'), hunter = cast.find((m) => m.kind !== 'ichthyosaurus');
      if (hunter && prey[0]) yield* until(p, 60, () => apart(hunter, prey[0]) < 26); if (hunter) { ask(p, hunter, 'dives and comes up again'); yield* until(p, 6); }
      if (hunter) for (const m of prey) heed(p, m, hunter.walker, 2.5, false, 0.5 * prey.indexOf(m)); yield* until(p, 3); const asked = p.time; for (const m of prey) { ask(p, m); yield* until(p, 1.3); } yield* until(p, 45, () => prey.every((m) => m.doing.shown > asked)); yield* until(p, 6);
    } },
];

/** Chooses the scenes: one at a time, in the view being watched, the next in the same place six to ten minutes later. */
export class Drama {
  now?: { scene: Scene; run: Run; cast: Member[]; began: number }; /** where the camera looks; left out, anywhere will do */ place?: At; /** for tests: what was played, and how it ended */ readonly log: { name: string; began: number; ended: number; early?: string }[] = [];
  private readonly due = STOPS.map((_, i) => 45 + 20 * i); private readonly played = new Map<Scene, number>(); private next = 0; private readonly rnd = random(4711); off = false;
  /** Plays this one as soon as it can, wherever the camera is. */
  want?: string;
  step(p: Party) {
    if (this.off) return; notice(p); const n = this.now;
    if (n) { const r = n.run.next(); if (!r.done && p.time < n.began + 200) return; if (!r.done) n.run.return(undefined); this.log.push({ name: n.scene.name, began: n.began, ended: p.time, early: r.done ? r.value || undefined : 'it took too long' }); this.now = undefined; this.due[n.scene.area] = p.time + 360 + 240 * this.rnd(); return; }
    if (p.time < this.next) return; this.next = p.time + 1; const at = this.place, area = at && STOPS.reduce((best, s, i) => (hypot(s.x - at.x, s.z - at.z) < hypot(STOPS[best].x - at.x, STOPS[best].z - at.z) ? i : best), 0);
    const may = this.want ? SCENES.filter((s) => s.name === this.want) : SCENES.filter((s) => (area === undefined || s.area === area) && p.time > this.due[s.area]).sort((a, b) => (this.played.get(a) ?? 0) - (this.played.get(b) ?? 0));
    for (const scene of may) { const cast = scene.cast(p); if (!cast) continue; this.want = undefined; this.played.set(scene, p.time); this.now = { scene, run: scene.run(p, cast), cast, began: p.time }; return; }
  }
}
