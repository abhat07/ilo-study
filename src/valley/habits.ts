// What each animal does besides walking, swimming or flying: grazing, drinking, playing, showing off. No drawing code. herd.ts decides when; motion.ts turns an act into a pose.
// Every kind in ready.ts needs an entry, and the first act in it is its own, shared with no other kind: tests/valleyHabits.test.ts checks both.
import { smooth, TAU, type Act, type Dip, type V } from './motion';

const { atan2, max, PI, sin, sqrt } = Math;

/** What an act may know about the moment. */
export interface Stage {
  /** 1 or -1: the side with the nearest animal, or by chance */ side: number; /** radians to the left where that animal is, at most 0.9 */ toward: number;
  /** height of the water's surface where its mouth is, from its own feet, or from its middle for a swimmer or flyer */ water: number; /** its speed now */ v: number;
  /** a plant to eat: how far to the left, radians, and how high */ food?: { turn: number; y: number }; /** of two playing: the one that starts */ first: boolean;
  /** 1 for a neck of about five joints, more for a longer one: a turn is shared out along it */ long?: number; /** the same for its tail */ tail?: number; /** radians its neck bends down to reach the ground */ low?: number; /** a swimmer's body from belly to back, and metres it may go down from where it is */ tall?: number; room?: number;
}
/** What an act is for. life.ts says how much of the day each takes. */
export type Pastime = 'feed' | 'rest' | 'watch' | 'groom' | 'social';
export interface Habit {
  name: string; /** left out, social */ is?: Pastime; /** seconds */ for: number; act: (t: number, c: Stage) => Act;
  /** while it swims or flies on: its pace over the act, 1 as usual. Left out, the animal stands still for it */ go?: (t: number) => number; /** can also be done walking */ any?: boolean;
  /** `land`: needs dry ground under its feet and its mouth all through, `water`: water under its mouth. Left out, it follows from where the act puts the mouth (`footing`) */ on?: 'land' | 'water';
  /** only at the water's edge, on a visit there (VISITS in world.ts) */ water?: boolean; /** seconds of flying that must be over water, from and to */ over?: [number, number];
  /** others of its kind this near answer it, metres */ answer?: number; /** needs a second one, who comes up to it; alone it is done to nobody */ pair?: boolean; /** only when one of these is near: kinds, metres */ near?: [string[], number];
  /** only with one of its own kind this near, in its own lengths */ mate?: number; /** done while swimming or flying through bends too */ bends?: boolean; /** needs this much open water below it, metres */ deep?: number; /** can also be done while it comes up for air */ breath?: boolean; /** changes its depth, so two side by side don't do it together */ solo?: boolean;
}

const known = new WeakMap<Habit, Habit['on'] | 'any'>();
/** What it must have under it. A mouth brought to a fixed height is on the ground; one that follows the surface is in the water. */
export function footing(h: Habit): 'land' | 'water' | 'any' {
  let on = h.on ?? known.get(h); if (on) return on; on = 'any'; const c: Stage = { side: 1, toward: 0, water: -1, v: 1, first: true };
  if (!h.go) for (let t = 0; t < h.for; t += 0.1) { const a = h.act(t, c).mouth, b = h.act(t, { ...c, water: -3 }).mouth; if (a !== undefined) on = a === b ? 'land' : 'water'; }
  known.set(h, on); return on;
}

/** 1 from `a` seconds in until `b` before the end. */
export const hold = (t: number, T: number, a = 1.2, b = 1.2) => smooth(0, a, t) * smooth(T, T - b, t);
/** Rises and falls once. */
export const once = (t: number, at: number, long: number) => (t <= at || t >= at + long ? 0 : sin((PI * (t - at)) / long) ** 2);
/** Rises, stays and falls. */
export const span = (t: number, from: number, to: number, ease = 0.8) => smooth(from, from + ease, t) * smooth(to, to - ease, t);
export const wave = (t: number, hz: number) => sin(TAU * hz * t);
/** A jump `high` metres up, starting at `at`. */
const G = 9.81, jump = (t: number, at: number, high: number) => { const v = sqrt(2 * G * high), u = t - at; return u <= 0 || u >= (2 * v) / G ? 0 : v * u - (G / 2) * u * u; };
/** Out of the water and back in one curve: it gathers itself below, rises `high` metres above its usual depth and is slowed as it comes down. `up` in metres, `climb` in metres a second. */
export function leap(t: number, at: number, high: number, gather = 0.55) {
  const v = sqrt(2 * G * high), long = (2 * v) / G, ease = (u: number, T: number) => { const k = u / T; return { up: -v * T * k * k * (1 - k), climb: -v * (2 * k - 3 * k * k) }; };
  if (t > at - gather && t <= at) return ease(t - at + gather, gather);
  if (t > at && t < at + long) return { up: v * (t - at) - (G / 2) * (t - at) ** 2, climb: v - G * (t - at) };
  if (t >= at + long && t < at + long + gather * 1.6) { const e = ease(at + long + gather * 1.6 - t, gather * 1.6); return { up: e.up, climb: -e.climb }; }
  return { up: 0, climb: 0 };
}
/** Nose along the way it is going. */
const along = (climb: number, v: number) => atan2(climb, max(1.2, v)) * 0.85;

// ---- acts several kinds share, each with its own timing
/** Head down in the ferns, tearing and chewing. */
export const graze = (T = 12, tug = 2.8, name = 'grazes'): Habit => ({ name, is: 'feed', for: T, act: (t, c) => { const y = c.food?.y ?? 0.06, pull = once(t % tug, tug * 0.62, tug * 0.3); return t > T - 1.6 ? { jaw: 0.05 * (0.5 - 0.5 * wave(t, 1.2)) } : { mouth: y + 0.16 * pull, turn: (c.food?.turn ?? 0.22 * wave(t, 0.09) * c.side) * hold(t, T), head: 0.10 * pull, jaw: 0.09 * (0.5 - 0.5 * wave(t, 1.1)) }; } });
/** Mouth at the surface, then the head up to swallow; twice. */
const drink = (T = 15, name = 'drinks'): Habit => ({ name, is: 'feed', for: T, water: true, act: (t, c) => { const u = t % (T / 2), down = u < T / 2 - 3.4; return down ? { mouth: c.water - 0.02, jaw: 0.05 + 0.03 * wave(t, 1.3) } : { neck: 0.22 * once(u, T / 2 - 2.6, 2.6), head: 0.22 * once(u, T / 2 - 2.6, 2.6), jaw: 0.06 * max(0, wave(t, 1.6)) }; } });
/** Nose along the ground, side to side. */
export const sniff = (T = 8, wide = 0.45, name = 'sniffs the ground'): Habit => ({ name, is: 'feed', for: T, act: (t, c) => (t > T - 1.4 ? {} : { mouth: 0.16, turn: wide * c.side * wave(t, 0.22) * hold(t, T) }) });
/** A shake from head to tail. */
export const shake = (T = 2.6, hz = 3, k = 1, name = 'shakes itself'): Habit => ({ name, is: 'groom', for: T, act: (t) => { const e = hold(t, T, 0.5, 0.9) * k, a = wave(t, hz); return { roll: 0.10 * e * a, wag: 0.9 * e * wave(t - 0.12, hz), turn: 0.30 * e * wave(t + 0.08, hz), tilt: 0.30 * e * a, drop: 0.02 * e * k }; } });
/** Looks back along its own flank and works at the skin or feathers there. */
export const preen = (T = 9, turn = 1.35, down = -0.35, name = 'preens'): Habit => ({ name, is: 'groom', for: T, act: (t, c) => { const e = hold(t, T, 1.8, 1.6); return { turn: turn * c.side * e, neck: down * e + 0.05 * e * wave(t, 0.5), head: -0.25 * e, tilt: -0.3 * c.side * e, jaw: 0.07 * e * max(0, wave(t, 2.2)), spread: 0.25 * e }; } });
/** Sees a hunter near by: up, still, and turned towards it. */
const freeze = (kinds: string[], metres: number): Habit => ({ name: 'stops and watches a hunter', is: 'watch', for: 5, near: [kinds, metres], act: (t, c) => { const e = hold(t, 5, 0.35, 1.2); return { bow: 0.06 * e, neck: 0.32 * e, turn: c.toward * e, lift: 0.2 * e }; } });

/** The mouth as modelled, and how far the body bends at the most to bring it to the ground: measured by the test, which wants every one of them to get there. */
export const MOUTH: Record<string, { tip: V; dip: Dip }> = {
  baryonyx: { tip: [3.7, 2.0, 0], dip: { bow: -0.46, neck: -0.85, head: -0.1, drop: 0.16 } }, triceratops: { tip: [4.4, 1.35, 0], dip: { neck: -0.85, head: -0.38, bow: -0.13 } }, stegosaurus: { tip: [3.22, 1.0, 0], dip: { neck: -0.75, head: -0.15, bow: -0.08 } },
  diplodocus: { tip: [8.85, 4.3, 0], dip: { neck: -2.1, head: 0.75, bow: -0.08 } }, parasaurolophus: { tip: [3.7, 1.75, 0], dip: { neck: -1.35, head: -0.1, bow: -0.17 } }, iguanodon: { tip: [3.9, 2.1, 0], dip: { neck: -1.4, head: 0, bow: -0.2 } },
  polacanthus: { tip: [2.42, 0.42, 0], dip: { neck: -0.5, head: -0.15, bow: -0.06 } }, styracosaurus: { tip: [2.85, 0.95, 0], dip: { neck: -0.7, head: -0.35, bow: -0.12 } }, gallimimus: { tip: [2.63, 2.18, 0], dip: { bow: -0.52, neck: -1.5, head: 0.1, drop: 0.2, pace: 2.6 } },
  velociraptor: { tip: [0.75, 0.58, 0], dip: { bow: -0.6, neck: -1.05, head: 0.05, drop: 0.09, pace: 2.6 } }, therizinosaurus: { tip: [4.1, 4.38, 0], dip: { bow: -0.6, neck: -2.0, head: 0.4, drop: 0.35 } }, yutyrannus: { tip: [3.02, 2.0, 0], dip: { bow: -0.52, neck: -0.85, head: 0, drop: 0.22 } },
  psittacosaurus: { tip: [0.75, 0.46, 0], dip: { bow: -0.5, neck: -0.95, head: -0.1, drop: 0.07, pace: 2.2 } }, sinosauropteryx: { tip: [0.37, 0.262, 0], dip: { bow: -0.6, neck: -1.0, head: 0, drop: 0.04, pace: 3.2 } }, carcharodontosaurus: { tip: [5.25, 2.65, 0], dip: { bow: -0.55, neck: -0.7, head: 0, drop: 0.4 } },
  spinosaurus: { tip: [6, 2.5, 0], dip: { bow: -0.36, neck: -0.95, head: 0.1, drop: 0.2 } }, quetzalcoatlus: { tip: [4.5, 3.62, 0], dip: { bow: -0.12, neck: -1.75, head: 0.3, pace: 1.5 } }, dimetrodon: { tip: [1.62, 0.4, 0], dip: { neck: -0.6, head: -0.15, bow: -0.08 } },
  sarcosuchus: { tip: [4.6, 0.82, 0], dip: { neck: -0.36, head: -0.12, bow: -0.06, drop: 0.1 } }, tanystropheus: { tip: [3.32, 0.82, 0], dip: { neck: -0.75, bow: -0.1, pace: 1.6 } }, archelon: { tip: [2.38, 0.4, 0], dip: { neck: -0.5, head: -0.1 } },
  elasmosaurus: { tip: [7.5, 2.03, 0], dip: {} }, mosasaurus: { tip: [4.77, 2.1, 0], dip: {} }, ichthyosaurus: { tip: [1.05, 0.615, 0], dip: {} }, plesiosaurus: { tip: [2.05, 0.665, 0], dip: {} }, liopleurodon: { tip: [3.455, 1.955, 0], dip: {} }, metriorhynchus: { tip: [1.23, 0.69, 0], dip: {} }, shonisaurus: { tip: [5.61, 3.24, 0], dip: {} },
  pteranodon: { tip: [1.87, 1.28, 0], dip: {} }, rhamphorhynchus: { tip: [0.401, 0.372, 0], dip: {} },
};

export const HABITS: Record<string, Habit[]> = {
  // ---- forest and river
  baryonyx: [
    { name: 'snatches a fish', is: 'feed', for: 17, water: true, act: (t, c) => { // still as a heron with its snout in the water, one quick snap, then the catch is tossed back and swallowed
      if (t < 9) return { mouth: c.water - 0.16 + 0.22 * smooth(3, 5, t) * smooth(8, 7, t), jaw: 0.10 * smooth(2, 4, t), turn: 0.18 * c.side * wave(t, 0.08), arms: 0.25 * smooth(4, 8, t) };
      const toss = once(t, 10.6, 1.5) + once(t, 12.6, 1.3); return { ...(t < 9.9 && { mouth: c.water - 0.35 }), jaw: 0.42 * once(t, 9, 0.7) + 0.26 * toss, turn: 0.5 * c.side * once(t, 9, 1.4), neck: 0.35 * toss, head: 0.42 * toss, arms: 0.35 * (1 - smooth(9, 12, t)) };
    } }, drink(14), sniff(9),
    { name: 'shows its thumb claws', for: 6, act: (t, c) => { const e = hold(t, 6); return { bow: 0.16 * e, neck: 0.12 * e, turn: c.toward * 0.6 * e, jaw: 0.30 * once(t, 2, 2.4), arms: 0.8 * e + 0.12 * e * wave(t, 0.8), spread: 0.35 * e, wag: 0.5 * e * wave(t, 0.4) }; } },
  ],
  triceratops: [
    { name: 'paws the ground and tosses its horns', on: 'land', for: 9.5, answer: 12, act: (t, c) => {
      const p = t % 1.5, dig = t < 4.5 ? 1 : 0, e = span(t, 4.6, 9.2, 0.9); return { paw: dig * once(p, 0.1, 1.2), rake: dig * (0.22 * once(p, 0, 0.7) - 0.34 * once(p, 0.55, 0.85)), neck: -0.28 * smooth(0, 1, t) * smooth(5, 4.4, t) + 0.20 * e * max(0, wave(t, 0.55)), turn: (0.10 * dig + 0.5 * e * wave(t - 4.6, 0.42)) * c.side, tilt: 0.24 * e * wave(t - 4.4, 0.42) * c.side, bow: -0.05 * dig, wag: 0.7 * wave(t, 0.5) * hold(t, 9.5) };
    } }, graze(13),
    { name: 'rubs its horns in the ferns', is: 'groom', for: 8, act: (t, c) => (t > 6.6 ? {} : { mouth: 0.42, turn: 0.32 * wave(t, 0.4) * c.side * hold(t, 8), tilt: 0.34 * wave(t + 0.4, 0.4) * hold(t, 8) }) }, shake(2.8, 2.2, 0.6),
  ],
  therizinosaurus: [
    { name: 'hooks a branch down with its claws', on: 'land', is: 'feed', for: 14, act: (t, c) => { // reaches up, draws the branch in, eats, and lets it spring back
      const e = hold(t, 14, 2.4, 1.8), pull = span(t, 3.4, 11.5, 1.6); return { bow: 0.30 * e - 0.08 * pull, neck: 0.30 * e - 0.30 * pull, arms: 1.55 * e - 0.45 * pull, spread: 0.12 * e, turn: 0.22 * c.side * e, jaw: pull * 0.12 * (0.5 - 0.5 * wave(t, 1)), head: 0.12 * e + 0.1 * pull * wave(t, 0.5) };
    } }, graze(12, 3.4, 'eats ferns'), preen(10, 1.5, -0.7),
    { name: 'spreads its claws wide', for: 6, act: (t, c) => { const e = hold(t, 6, 1, 1.4); return { bow: 0.22 * e, arms: 1.0 * e, spread: 0.85 * e, neck: 0.2 * e, jaw: 0.25 * once(t, 1.4, 2.4), turn: c.toward * 0.7 * e, wag: 0.4 * e * wave(t, 0.5) }; } },
    drink(),
  ],
  parasaurolophus: [
    { name: 'trumpets, and the herd answers', for: 6.5, answer: 60, any: true, act: (t, c) => { const e = hold(t, 6.5, 1.1, 1.3), blow = span(t, 1.2, 3, 0.35) + span(t, 3.5, 5.3, 0.35); return { neck: 0.58 * e + 0.06 * blow, head: 0.20 * e, jaw: 0.10 * blow, turn: 0.16 * c.side * e, bow: 0.02 * e, lift: 0.15 * blow }; } },
    graze(13, 2.4), drink(14), { name: 'stands up on two legs to look round', is: 'watch', for: 10, act: (t, c) => { const e = hold(t, 10, 2.4, 2.2); return { bow: 0.50 * e, neck: -0.12 * e, head: -0.25 * e, turn: 0.55 * c.side * e * wave(t - 1.5, 0.13) }; } }, shake(),
  ],
  iguanodon: [
    { name: 'rears up to strip high leaves', on: 'land', is: 'feed', for: 13, act: (t, c) => { const e = hold(t, 13, 2.6, 2.3), bite = once(t % 1.9, 0.9, 0.8) * span(t, 3, 10.6); return { bow: 0.62 * e, neck: 0.18 * e - 0.12 * bite, head: -0.12 * e, jaw: 0.14 * bite + 0.05 * e * max(0, wave(t, 1.3)), turn: 0.25 * c.side * e * wave(t, 0.11) }; } },
    graze(12, 3.1), { name: 'jabs with its thumb spike', for: 5, act: (t, c) => { const e = hold(t, 5, 0.8, 1); return { paw: e * (0.75 + 0.25 * wave(t, 1.1)), rake: 0.45 * e * max(0, wave(t, 1.1)), neck: 0.12 * e, turn: 0.35 * c.side * e, drop: 0.03 * e }; } }, shake(2.6, 2.6, 0.7),
    drink(),
  ],
  polacanthus: [
    { name: 'crouches behind its armour and sweeps its tail', for: 8, act: (t, c) => { const e = hold(t, 8, 0.7, 1.6); return { drop: 0.26 * e, neck: -0.18 * e, turn: 0.3 * c.side * e, wag: 1.9 * e * wave(t, 0.42), roll: 0.05 * c.side * e }; } },
    graze(12, 2.2, 'crops low plants'), { name: 'digs for roots', is: 'feed', for: 9, act: (t, c) => ({ ...(t < 7.6 && { mouth: 0.05 }), paw: once(t % 1.3, 0.1, 1) * span(t, 1.5, 7.2), rake: 0.12 * wave(t, 0.77) * span(t, 1.5, 7.2), turn: -0.15 * c.side * hold(t, 9) }) },
  ],
  yutyrannus: [
    { name: 'fluffs out its feathers and roars', for: 8.5, act: (t, c) => { const s = span(t, 0.3, 2.9, 0.6), r = span(t, 3.6, 7, 0.7); return { roll: 0.13 * s * wave(t, 3), wag: 1.0 * s * wave(t, 2.6) + 0.4 * r * wave(t, 0.5), tilt: 0.3 * s * wave(t, 3), drop: 0.05 * s, bow: 0.10 * r, neck: 0.42 * r, head: 0.10 * r, jaw: 0.70 * r + 0.04 * r * wave(t, 6), turn: 0.3 * c.toward * r, arms: 0.4 * r, spread: 0.3 * (s + r) }; } },
    sniff(9, 0.5, 'follows a scent'), preen(9, 1.1, -0.2), { name: 'scratches with one foot', is: 'groom', for: 5, act: (t) => { const e = hold(t, 5, 0.8, 0.9); return { paw: 0.30 * e * (0.6 + 0.4 * wave(t, 1.6)), rake: -0.28 * e * max(0, wave(t, 1.6)), roll: 0.05 * e, bow: -0.08 * e, neck: -0.2 * e }; } },
  ],
  psittacosaurus: [
    { name: 'skips about with the others', for: 5.5, answer: 7, act: (t, c) => { const a = [0.7, 1.35, 2, 3.3, 3.95], up = a.reduce((s, at, i) => s + jump(t, at, 0.15 + 0.06 * (i % 3)), 0); return { up, drop: 0.08 * (once(t, 0.25, 0.5) + once(t, 2.8, 0.55) + once(t, 4.2, 0.6)), wag: 1.2 * wave(t, 1.5) * hold(t, 5.5, 0.4), tilt: 0.3 * c.side * wave(t, 0.8) * hold(t, 5.5), arms: up > 0 ? 0.6 : 0.1, neck: 0.15 * hold(t, 5.5) }; } },
    freeze(['yutyrannus'], 9), graze(9, 1.5, 'nips at shoots'),
    { name: 'digs with both hands', is: 'feed', for: 7, act: (t) => ({ ...(t < 5.9 && { mouth: 0.07 }), arms: 0.35 * wave(t, 2) * span(t, 1, 5.6), wag: 0.5 * wave(t, 0.7) * hold(t, 7) }) }, { name: 'shakes its tail bristles', for: 3.5, any: true, act: (t) => { const e = hold(t, 3.5, 0.4, 0.8); return { lift: 0.8 * e, wag: 1.3 * e * wave(t, 2.8) }; } },
  ],
  sinosauropteryx: [
    { name: 'pounces on an insect', is: 'feed', for: 6, act: (t, c) => { // creeps low, springs, and snaps it up
      const up = jump(t, 2.6, 0.20); return { drop: 0.055 * span(t, 0.4, 2.65, 0.5) + 0.04 * once(t, 2.95, 0.5), neck: -0.25 * span(t, 0.3, 2.6, 0.5) + 0.3 * once(t, 4.4, 1), up, fwd: up > 0 ? 0.75 : 0, arms: up > 0 ? 1.1 : 0.2 * span(t, 1, 2.6), jaw: 0.35 * once(t, 2.7, 0.45) + 0.12 * span(t, 4, 5.4, 0.2) * max(0, wave(t, 3)), lift: 0.7 * span(t, 0.5, 3.4, 0.4), wag: 0.7 * wave(t, 1.6) * span(t, 0.6, 2.6), ...(t > 3.05 && t < 4.1 && { mouth: 0.02 }), tilt: 0.25 * c.side * span(t, 0.8, 2.2, 0.3) };
    } },
    { name: 'plays chase and tag', for: 7, pair: true, act: (t, c) => tag(t, c, 0.10) }, { name: 'waves its striped tail', for: 5, any: true, act: (t) => { const e = hold(t, 5, 0.7, 1); return { lift: 1.0 * e, wag: 1.6 * e * wave(t, 0.8) }; } },
    freeze(['yutyrannus'], 6), preen(5, 1.3, -0.3, 'cleans its fuzz'),
  ],
  // ---- plain
  diplodocus: [
    // on the side away from its neighbour: the tail is 7 m long
    { name: 'cracks its tail like a whip', for: 9, act: (t, c) => { const e = span(t, 0.8, 7.6, 1.2); return { wag: c.side * (e * (-1.3 + 1.3 * wave(t, 0.36)) + 1.4 * once(t, 5.4, 0.9) - 2.2 * once(t, 6.1, 0.8)), lift: 0.7 * e, turn: 0.5 * c.toward * e, neck: 0.12 * e }; } },
    { name: 'rears up on its hind legs', is: 'watch', for: 17, act: (t, c) => { const e = hold(t, 17, 4.4, 4); return { bow: 0.52 * e, lift: 0.45 * e, neck: 0.25 * e, head: -0.45 * e, turn: 0.35 * c.side * e * wave(t, 0.07), jaw: 0.10 * e * max(0, wave(t, 0.8)) }; } },
    { name: 'sweeps its neck across the ferns', is: 'feed', for: 18, act: (t, c) => (t > 14.5 ? {} : { mouth: c.food?.y ?? 0.5, turn: 0.75 * c.side * wave(t, 1 / 14) * hold(t, 15, 2, 2), jaw: 0.08 * (0.5 - 0.5 * wave(t, 0.9)) }) },
  ],
  stegosaurus: [
    { name: 'swings its tail spikes', for: 7, act: (t, c) => { const e = hold(t, 7, 1, 1.3); return { wag: 2.0 * e * wave(t, 0.5) + 1.0 * c.side * once(t, 4.2, 0.8), lift: 0.25 * e, bow: -0.05 * e, neck: -0.25 * e, turn: 0.45 * c.side * e, roll: 0.03 * e * wave(t + 0.2, 0.5) }; } },
    graze(14, 2.6, 'browses low ferns'), { name: 'tilts its plates to the light', is: 'groom', for: 8, act: (t, c) => { const e = hold(t, 8, 2, 2); return { roll: 0.09 * c.side * e, neck: 0.16 * e, turn: 0.3 * c.side * e, drop: 0.03 * e }; } }, shake(3, 1.8, 0.45),
    drink(),
  ],
  velociraptor: [
    { name: 'play-fights with its companion', for: 9, pair: true, act: (t, c) => tag(t, c, 0.24) },
    { name: 'leaps on something in the ferns', is: 'feed', for: 5.5, act: (t, c) => { const up = jump(t, 2.2, 0.42); return { drop: 0.13 * span(t, 0.4, 2.25, 0.5) + 0.09 * once(t, 2.75, 0.6), bow: -0.14 * span(t, 0.4, 2.2, 0.5) + 0.25 * once(t, 2.2, 0.7), up, fwd: up > 0 ? 1.1 : 0, arms: up > 0 ? 0.7 : 0, spread: 0.9 * once(t, 2.1, 1.3), lift: 0.6 * span(t, 0.5, 3, 0.4), wag: 0.6 * wave(t, 1.4) * span(t, 0.4, 2.2), ...(t > 2.9 && t < 4.3 && { mouth: 0.03, jaw: 0.25 * max(0, wave(t, 2)) }), turn: 0.2 * c.side * span(t, 0.2, 2, 0.4) }; } },
    { name: 'tilts its head at a sound', is: 'watch', for: 4.5, act: (t, c) => { const a = smooth(0.2, 0.5, t) * smooth(2, 1.7, t), b = smooth(2, 2.3, t) * smooth(4.2, 3.7, t); return { tilt: 0.55 * (a - b) * c.side, turn: 0.45 * c.side * a + 0.2 * b, neck: 0.12 * (a + b) }; } }, preen(8, 1.5, -0.35, 'preens its wings'),
  ],
  styracosaurus: [
    { name: 'bobs its frill at the others', for: 7, answer: 14, act: (t, c) => { const e = hold(t, 7, 0.9, 1.1), b = max(0, wave(t, 0.75)); return { neck: (-0.34 + 0.40 * b) * e, tilt: 0.22 * e * wave(t, 0.375), turn: 0.6 * c.toward * e, bow: -0.05 * e, wag: 0.8 * e * wave(t, 0.6) }; } },
    graze(12, 2.5), { name: 'stamps', on: 'land', for: 4.4, any: false, act: (t) => ({ paw: once(t % 1.1, 0.1, 0.7) * span(t, 0, 3.8, 0.3), neck: -0.15 * hold(t, 4.4) }) }, shake(2.6, 2.4, 0.6),
  ],
  carcharodontosaurus: [
    { name: 'yawns and snaps its jaws', is: 'groom', for: 7.5, act: (t, c) => { const y = span(t, 0.8, 4.2, 1.2); return { jaw: 0.78 * y + 0.30 * once(t, 5.1, 0.5), neck: 0.34 * y - 0.10 * once(t, 5, 0.8), head: 0.20 * y, bow: 0.07 * y, tilt: 0.2 * c.side * y, wag: 0.35 * wave(t, 0.3) * hold(t, 7.5) }; } },
    drink(17), sniff(10, 0.4, 'noses along a trail'), { name: 'rubs its jaw on the ground', is: 'groom', for: 7, act: (t, c) => (t > 5.4 ? {} : { mouth: 0.05, tilt: 0.38 * c.side * hold(t, 6), turn: 0.22 * wave(t, 0.5) * hold(t, 6) }) },
  ],
  gallimimus: [
    { name: 'pecks here and there like an ostrich', is: 'feed', for: 10, answer: 6, act: (t, c) => { const u = t % 2.4; return { ...(u < 1.15 && t < 9 && { mouth: 0.04 }), turn: 0.5 * c.side * [1, -0.4, 0.6, -1][Math.floor(t / 2.4) % 4] * hold(t, 10), jaw: 0.12 * once(u, 0.8, 0.35), neck: 0.12 * once(u, 1.5, 0.8) }; } },
    { name: 'flaps its short wings', is: 'groom', for: 4.5, act: (t) => { const e = hold(t, 4.5, 0.7, 1); return { spread: e * (0.75 + 0.45 * wave(t, 1.7)), arms: 0.35 * e, neck: 0.15 * e, bow: 0.08 * e, wag: 0.4 * e * wave(t, 0.9) }; } }, preen(8, 1.8, -0.9), freeze(['carcharodontosaurus'], 65),
  ],
  // ---- coast
  spinosaurus: [
    { name: 'wades in and fishes', is: 'feed', for: 20, water: true, act: (t, c) => { const sweep = span(t, 1.5, 11, 1.5); if (t < 12) return { mouth: c.water - 0.28, jaw: 0.14 * sweep, turn: 0.42 * c.side * sweep * wave(t, 0.1), wag: 0.6 * wave(t, 0.15) * hold(t, 20) }; const s = once(t, 12, 1), lift = span(t, 13, 17.5, 0.9); return { ...(t < 12.9 && { mouth: c.water - 0.5 }), jaw: 0.4 * s + 0.12 * lift * (0.5 + 0.5 * wave(t, 1.3)), turn: -0.55 * c.side * s, neck: 0.32 * lift, head: 0.25 * lift, tilt: 0.25 * lift * wave(t, 0.6) }; } },
    { name: 'turns its sail to be seen', for: 9, act: (t, c) => { const e = hold(t, 9, 1.8, 1.8); return { bow: 0.12 * e, roll: 0.07 * c.side * e, neck: 0.2 * e, turn: c.toward * 0.6 * e, jaw: 0.25 * once(t, 3, 3), wag: 1.1 * e * wave(t, 0.22), lift: 0.2 * e }; } }, drink(14), sniff(9, 0.35),
  ],
  dimetrodon: [
    { name: 'does push-ups like a lizard', for: 6.5, answer: 12, act: (t, c) => { const e = hold(t, 6.5, 0.5, 0.9); return { drop: 0.13 * e * (0.5 - 0.5 * wave(t, 0.9)), bow: 0.045 * e * wave(t, 0.9), neck: 0.25 * e, jaw: 0.12 * e, turn: 0.4 * c.toward * e }; } },
    { name: 'lies down to warm its sail', on: 'land', is: 'rest', for: 18, act: (t, c) => { const e = hold(t, 18, 2.6, 2.4); return { drop: 0.17 * e, lift: 0.2 * e, roll: 0.07 * c.side * e, neck: -0.05 * e, turn: 0.25 * c.side * e }; } }, { name: 'gapes a warning', for: 5, act: (t, c) => { const e = hold(t, 5, 0.6, 1); return { jaw: 0.6 * e, neck: 0.2 * e, head: 0.15 * e, turn: c.toward * e, wag: 0.9 * e * wave(t, 0.5) }; } }, sniff(7, 0.4),
  ],
  sarcosuchus: [
    { name: 'bellows with its head and tail raised', for: 9, act: (t) => { const e = hold(t, 9, 1.5, 1.6), b = span(t, 2.2, 6.6, 0.7); return { bow: 0.04 * e, neck: 0.42 * e, head: 0.10 * e, lift: 0.85 * e, jaw: 0.22 * b, drop: 0.12 * e, roll: 0.012 * b * wave(t, 5), wag: 0.3 * e * wave(t, 0.4) }; } },
    { name: 'basks with its jaws open', on: 'land', is: 'rest', for: 20, act: (t) => { const e = hold(t, 20, 3, 2.6); return { drop: 0.32 * e, lift: 0.30 * e, jaw: 0.48 * e, neck: 0.10 * e, head: 0.08 * e }; } }, { name: 'snaps sideways', is: 'feed', for: 4, act: (t, c) => ({ turn: 0.75 * c.side * once(t, 1.2, 0.9) - 0.25 * c.side * span(t, 0.2, 1.3, 0.4), jaw: 0.5 * span(t, 0.4, 1.75, 0.3), wag: -1.2 * c.side * once(t, 1.2, 1) }) },
  ],
  archelon: [
    { name: 'digs in the sand with its hind flippers', on: 'land', is: 'groom', for: 15, act: (t, c) => { const e = hold(t, 15, 1.4, 1.6); return { dig: e, bow: 0.05 * e, roll: 0.02 * e * wave(t, 0.55), neck: 0.1 * e, turn: 0.2 * c.side * e * wave(t, 0.08), jaw: 0.14 * once(t % 5, 3, 1.4) }; } },
    { name: 'stretches up and gulps air', is: 'groom', for: 7, act: (t, c) => { const e = hold(t, 7, 1.6, 1.6); return { neck: 0.5 * e, head: 0.12 * e, bow: 0.03 * e, jaw: 0.35 * once(t, 2.4, 2.2), turn: 0.2 * c.side * e }; } }, { name: 'noses the sand', is: 'feed', for: 8, act: (t, c) => (t > 6 ? {} : { mouth: 0.04, turn: 0.35 * c.side * wave(t, 0.16), jaw: 0.08 * max(0, wave(t, 0.7)) }) },
  ],
  tanystropheus: [
    { name: 'waits, then strikes into the water', is: 'feed', for: 13, act: (t, c) => { if (t < 8) return { mouth: c.water + 0.3, turn: 0.16 * c.side * smooth(2, 5, t) }; return { ...(t < 8.9 && { mouth: c.water - 0.22 }), jaw: 0.45 * once(t, 8, 0.8) + 0.12 * span(t, 9.8, 11.6, 0.3) * max(0, wave(t, 2.4)), turn: 0.16 * c.side * smooth(10, 8.6, t), neck: 0.22 * once(t, 9.6, 2.4), head: 0.3 * once(t, 9.8, 1.8) }; } },
    { name: 'swings its long neck over the shallows', is: 'watch', for: 12, act: (t, c) => ({ turn: 1.15 * c.side * wave(t, 1 / 12) * hold(t, 12, 2, 2), neck: 0.14 * hold(t, 12, 2.4, 2.4), head: 0.10 * hold(t, 12, 1.5, 1.5) }) }, { name: 'dips its snout to drink', is: 'feed', for: 10, act: (t, c) => (t < 7 ? { mouth: c.water - 0.03, jaw: 0.05 + 0.04 * wave(t, 1.4) } : { neck: 0.15 * once(t, 7, 2.4), head: 0.25 * once(t, 7, 2.4) }) },
  ],
  quetzalcoatlus: [
    { name: 'stabs at small prey like a stork', is: 'feed', for: 10, act: (t, c) => { const a = t < 1.5 ? 0 : t < 4.4 ? 1 : t < 7.4 ? 2 : 3, u = a === 1 ? t - 1.5 : a === 2 ? t - 4.4 : 9, down = u < 1.35; const gulp = once(t, 7.4, 1.9); return { ...(down && { mouth: 0.03 }), jaw: 0.22 * once(u, 0.8, 0.6) + 0.18 * gulp, turn: 0.3 * c.side * (a === 1 ? 1 : a === 2 ? -0.6 : 0), neck: 0.25 * gulp, head: 0.6 * gulp }; } },
    drink(15, 'drinks with its long beak'), { name: 'claps its beak', for: 4.5, act: (t, c) => { const e = hold(t, 4.5, 0.8, 0.9); return { neck: 0.18 * e, head: 0.35 * e, jaw: 0.20 * e * max(0, wave(t, 3)), turn: 0.3 * c.toward * e }; } }, preen(8, 1.2, -0.5, 'tidies its wing'),
  ],
  // ---- sea. A swimmer never stops: each of these takes the place of a breath
  ichthyosaurus: [
    { name: 'breaches like a dolphin', for: 4.6, answer: 14, go: (t) => 1 + 1.7 * span(t, 0, 3.6, 0.9), act: (t, c) => { const l = leap(t, 1.7, 1.75, 0.6); return { up: l.up, bow: along(l.climb, c.v), under: 1, jaw: 0.10 * once(t, 1.8, 1), lift: -0.3 * once(t, 1.7, 1.2) }; } },
    { name: 'darts after a fish', is: 'feed', for: 4, answer: 14, go: (t) => 1 + 1.3 * span(t, 0.2, 2.6, 0.5), act: (t, c) => ({ under: 1, turn: 0.35 * c.side * once(t, 1.4, 0.7), roll: 0.7 * c.side * once(t, 0.9, 1.6), jaw: 0.3 * once(t, 1.7, 0.6), bow: -0.12 * once(t, 0.4, 1.6) }) },
  ],
  mosasaurus: [
    { name: 'bursts up through the surface, jaws open', is: 'feed', for: 8, go: (t) => 1 + 1.1 * span(t, 0.4, 3.6, 1.2), act: (t, c) => { const l = leap(t, 2.8, 2.1, 1.3), out = span(t, 2.6, 4.4, 0.6); return { up: l.up, bow: along(l.climb, c.v + 1.5) * 0.9, under: 1, jaw: 0.55 * span(t, 2.2, 3.7, 0.4), roll: 0.8 * c.side * out }; } },
    { name: 'rolls to look below', is: 'watch', for: 7, go: () => 1, act: (t, c) => { const e = hold(t, 7, 2, 2); return { under: 1, roll: 0.9 * c.side * e, turn: 0.25 * c.side * e, bow: -0.06 * e }; } },
  ],
  liopleurodon: [
    { name: 'lifts its head out to look around', is: 'watch', for: 9, go: (t) => 1 - 0.65 * span(t, 0.4, 8, 1.4), act: (t, c) => { const e = hold(t, 9, 2.2, 2); return { under: 1, up: 0.75 * e, bow: 0.62 * e, neck: -0.25 * e, turn: 0.4 * e * wave(t - 2, 0.2) * c.side, jaw: 0.25 * once(t, 4, 2) }; } },
    { name: 'lunges with its jaws open', is: 'feed', for: 4.4, go: (t) => 1 + 1.5 * span(t, 0.6, 2.6, 0.6), act: (t, c) => ({ under: 1, jaw: 0.5 * span(t, 0.8, 2.4, 0.3), turn: 0.3 * c.side * once(t, 1.4, 1), roll: 0.5 * c.side * once(t, 0.8, 2) }) },
  ],
  plesiosaurus: [
    { name: 'rolls right over, flippers in the air', is: 'groom', for: 7, go: () => 0.9, act: (t, c) => ({ under: 1, roll: TAU * c.side * smooth(0.8, 5.8, t), up: 0.22 * span(t, 0.8, 5.8, 1.2) }) },
    { name: 'picks at a shoal', is: 'feed', for: 6, go: () => 0.8, act: (t, c) => { const e = hold(t, 6), u = t % 1.4; return { under: 1, turn: 0.7 * e * c.side * wave(t, 0.36), jaw: 0.28 * e * once(u, 0.5, 0.5), neck: -0.12 * e }; } },
  ],
  elasmosaurus: [
    { name: 'hunts with its long neck', is: 'feed', for: 11, go: (t) => 1 - 0.3 * span(t, 0.5, 10), act: (t, c) => { const draw = smooth(0.6, 5, t) * smooth(6.4, 5.8, t), strike = once(t, 5.7, 1.8); return { under: 1, up: 0.35 * draw, turn: c.side * (1.0 * draw - 0.9 * strike), neck: 0.30 * draw - 0.34 * strike, head: -0.25 * draw, // the head comes just clear, then darts down sideways
      jaw: 0.4 * once(t, 6, 0.8) + 0.12 * span(t, 7.4, 9.4, 0.3) * max(0, wave(t, 1.6)) }; } },
    { name: 'swims with its neck held in a curve', is: 'watch', for: 9, go: () => 1, act: (t, c) => { const e = hold(t, 9, 2.4, 2.4); return { under: 1, turn: 0.8 * c.side * e * wave(t, 1 / 9), roll: 0.12 * c.side * e }; } },
  ],
  shonisaurus: [
    { name: 'lifts its tail clear and dives', for: 13, go: () => 1, act: (t, c) => { const d = span(t, 1.6, 9.5, 2.6); return { under: 1, up: 0.9 * once(t, 0, 4.2) - 1.7 * span(t, 3, 11.5, 3.2), bow: 0.10 * once(t, 0, 3) - 0.62 * span(t, 1.8, 6.4, 2) + 0.28 * span(t, 7.4, 12.2, 2.2), wag: 0.8 * d * wave(t, 0.3) * c.side }; } },
    { name: 'rolls a flipper out of the water', is: 'groom', for: 9, go: () => 0.85, act: (t, c) => { const e = hold(t, 9, 2.6, 2.6); return { under: 1, up: 0.5 * e, roll: 1.15 * c.side * e }; } },
  ],
  metriorhynchus: [
    { name: 'leaps along the surface again and again', for: 6.4, go: (t) => 1 + 1.6 * span(t, 0, 5.6, 0.9), act: (t, c) => { const l = [1.5, 2.95, 4.4].map((at) => leap(t, at, 0.95, 0.36)), up = l.reduce((s, x) => s + x.up, 0), climb = l.reduce((s, x) => s + x.climb, 0); return { under: 1, up, bow: along(climb, c.v) }; } },
    { name: 'thrashes a catch at the surface', is: 'feed', for: 5, go: (t) => 1 - 0.5 * span(t, 0.3, 4.4), act: (t) => { const e = hold(t, 5, 0.8, 1); return { under: 1, up: 0.38 * e, turn: 0.75 * e * wave(t, 1.6), roll: 0.35 * e * wave(t, 0.8), jaw: 0.14 * e, bow: 0.12 * e }; } },
  ],
  // ---- air
  pteranodon: [
    { name: 'swoops down and takes a fish', is: 'feed', for: 11, over: [2, 8], go: (t) => 1 + 0.3 * span(t, 0.6, 5.2, 1.4) - 0.3 * span(t, 5.4, 10.4, 1.4), act: (t, c) => { const low = c.water + 0.75, k = smooth(0.4, 5, t) * smooth(10.6, 5.6, t), slope = (smooth(0.4, 5, t + 0.1) * smooth(10.6, 5.6, t + 0.1) - k) / 0.1; return { under: span(t, 3, 7, 0.8), up: low * k, bow: atan2(low * slope, max(5, c.v)) * 0.8 + 0.12 * once(t, 4.4, 1.2), neck: -0.5 * once(t, 4, 2.2), jaw: 0.4 * once(t, 4.6, 0.9) }; } },
    { name: 'stretches its wings', is: 'groom', for: 7, act: (t, c) => { const e = hold(t, 7, 1.6, 1.8); return { open: 0.40 * e, bow: 0.14 * e, neck: 0.15 * e, turn: 0.3 * c.side * e }; } }, { name: 'greets its neighbour beak to beak', for: 6.5, answer: 10, act: (t, c) => { const e = hold(t, 6.5, 0.9, 1); return { turn: c.toward * e, neck: 0.22 * e * wave(t, 0.7), jaw: 0.16 * e * max(0, wave(t, 2.6)), tilt: 0.2 * e * wave(t, 0.35) }; } }, preen(8, 1.3, -0.3, 'cleans its wing'),
  ],
  rhamphorhynchus: [
    { name: 'snatches a fish from the surface', is: 'feed', for: 5, over: [1, 4], go: (t) => 1 + 0.2 * span(t, 0.6, 4.2), act: (t, c) => { const k = smooth(0.2, 2.2, t) * smooth(4.6, 2.5, t), low = c.water + 0.22, slope = (smooth(0.2, 2.2, t + 0.1) * smooth(4.6, 2.5, t + 0.1) - k) / 0.1; return { under: span(t, 1.4, 3.4, 0.5), up: low * k, bow: atan2(low * slope, max(4, c.v)) * 0.75, neck: -0.6 * once(t, 1.7, 1.2), jaw: 0.4 * once(t, 1.7, 0.8) }; } }, // a short dip and up again: tests on model jaws showed that pterosaurs did not feed by skimming
    { name: 'tumbles after an insect', is: 'feed', for: 3.6, go: (t) => 1 + 0.25 * span(t, 0.4, 3), act: (t, c) => ({ roll: TAU * c.side * smooth(0.7, 2.1, t), up: 0.5 * once(t, 0.2, 3), jaw: 0.35 * once(t, 1.9, 0.5) }) },
  ],
};

/** Two facing each other: one bows with its tail up, springs forwards and back; then the other does. `size`: how high it jumps, metres. */
function tag(t: number, c: Stage, size: number): Act {
  const T = 7, turnOf = (u: number): Act => { const up = jump(u, 1.1, size), back = jump(u, 2.1, size * 0.7); return { bow: -0.30 * span(u, 0.1, 1.05, 0.35), drop: size * 0.32 * span(u, 0.1, 1.1, 0.3) + size * 0.25 * (once(u, 1.45, 0.4) + once(u, 2.4, 0.4)), up: up + back, fwd: up > 0 ? 1.0 : back > 0 ? -1.2 : 0, arms: up > 0 ? 0.6 : 0, spread: 0.7 * once(u, 1, 1.5), jaw: 0.25 * once(u, 1.1, 0.8) }; };
  const u = c.first ? t : t - 2.6, act = turnOf(u % 5.2 < 0 ? -1 : u), watch = c.first ? span(t, 2.8, 5.8, 0.4) : span(t, 0.2, 2.6, 0.4);
  return { ...act, lift: 0.7 * hold(t, T, 0.5, 1), wag: 1.0 * wave(t, 1.3) * hold(t, T, 0.5, 1), tilt: 0.35 * watch * wave(t, 0.5), neck: 0.12 * watch };
}
