// How each kind spends its day: a way of life for each sort of body, and one short entry per kind that picks one and says what is different. Plain data and everyday acts, no drawing code. doings.ts chooses from it, quiet.ts and scenes.ts read it.
// A new animal needs only { way, why, sure } here to live like the others; then its own two or more acts in habits.ts.
import { graze, HABITS, hold, MOUTH, once, preen, shake, span, wave, type Habit, type Pastime, type Stage } from './habits';
import { clamp, smooth, type Joint } from './motion';
import { bodyOf } from './world';

const { atan2, floor, max, min, sqrt } = Math;

// ---- everyday acts. Timed for an animal 1.8 m at the hip and stretched or shortened for the others by `tempo`. Those marked `any` can be done walking too
/** Turns its head to one thing, holds still on it, then to another. */
const look = (T = 7, name = 'looks about'): Habit => ({ name, is: 'watch', for: T, any: true, act: (t, c) => { const e = hold(t, T, 0.9, 1.1), g = smooth(0, 0.8, t) - 1.75 * smooth(T * 0.48, T * 0.48 + 1, t); return { turn: 0.62 * long(c) * c.side * g * e, neck: 0.16 * long(c) * e, head: 0.10 * e }; } });
const air = (T = 5.5, name = 'lifts its head and tests the air'): Habit => ({ name, is: 'watch', for: T, any: true, act: (t, c) => { const e = hold(t, T, 1, 1.2); return { neck: 0.30 * long(c) * e, head: (0.14 + 0.05 * wave(t, 0.8)) * e, turn: 0.18 * c.side * e, jaw: 0.05 * e * max(0, wave(t, 0.8)) }; } });
const nose = (T = 8, name = 'follows its nose along the ground'): Habit => ({ name, is: 'feed', for: T, on: 'land', any: true, act: (t, c) => { const e = hold(t, T, 1.2, 1.4); return { neck: 0.62 * low(c) * e, head: hold(t, T, 0.6, 0.8) * (-0.13 + 0.04 * wave(t, 0.45)), turn: 0.34 * long(c) * c.side * wave(t, 0.17) * e }; } });
const mouthful = (T = 6.5, name = 'snatches a mouthful and chews'): Habit => ({ name, is: 'feed', for: T, on: 'land', any: true, act: (t, c) => { const d = span(t, 0, 2.6, 1); return { neck: 0.85 * low(c) * d, turn: 0.3 * long(c) * c.side * d, head: 0.12 * once(t, 1.2, 0.9) + 0.13 * span(t, 2.4, T, 0.5), jaw: 0.15 * once(t, 0.9, 0.7) + 0.10 * span(t, 2.5, T, 0.5) * (0.5 - 0.5 * wave(t, 1.3)) }; } });
const swish = (T = 5, name = 'swishes its tail at flies'): Habit => ({ name, is: 'groom', for: T, any: true, act: (t, c) => { const e = hold(t, T, 0.6, 1); return { wag: 1.05 * tail(c) * e * wave(t, 0.7) * c.side, lift: 0.22 * e, head: e * (0.12 + 0.03 * wave(t, 0.7)) }; } });
const call = (T = 5, name = 'calls softly to the others'): Habit => ({ name, is: 'social', for: T, any: true, act: (t, c) => { const e = hold(t, T, 0.9, 1.1), b = span(t, 1, 2, 0.3) + span(t, 2.6, 3.8, 0.3); return { neck: 0.26 * long(c) * e, head: 0.12 * e, jaw: 0.14 * b, turn: 0.5 * c.toward * e }; } });
/** High leaves: draws them down a bite at a time. */
const reachUp = (T = 13, name = 'reaches up for leaves'): Habit => ({ name, is: 'feed', for: T, on: 'land', act: (t, c) => { const e = hold(t, T, 2, 1.8), b = once(t % 2.6, 1.2, 1.1) * e; return { neck: (0.42 * e - 0.16 * b) * long(c), head: 0.10 * e, turn: 0.32 * long(c) * c.side * e * wave(t, 0.09), jaw: 0.15 * b + 0.06 * e * max(0, wave(t, 1.2)) }; } });
const doze = (T = 22, name = 'dozes on its feet'): Habit => ({ name, is: 'rest', for: T, act: (t, c) => { const e = hold(t, T, 3, 2.4), s = once(t, T * 0.45, 3); return { neck: 0.55 * low(c) * e * (1 - 0.8 * s), head: -0.13 * e + 0.24 * s, turn: 0.4 * s * c.side, wag: 0.8 * tail(c) * s * wave(t, 0.7) }; } });
const scratch = (T = 5, name = 'scratches itself with a foot'): Habit => ({ name, is: 'groom', for: T, act: (t) => { const e = hold(t, T, 0.8, 0.9); return { paw: 0.30 * e * (0.6 + 0.4 * wave(t, 1.6)), rake: -0.24 * e * max(0, wave(t, 1.6)), roll: 0.04 * e, neck: -0.25 * e, head: -0.1 * e }; } });
/** Big hunters left scrapes like those of courting birds that nest on the ground: Lockley 2016. */
const scrape = (T = 8, name = 'scrapes the ground to show off'): Habit => ({ name, is: 'social', for: T, on: 'land', act: (t, c) => { const e = hold(t, T, 0.9, 1.1), p = t % 1.6; return { paw: 0.7 * once(p, 0.1, 1.2) * e, rake: (0.2 * once(p, 0, 0.7) - 0.3 * once(p, 0.6, 0.9)) * e, neck: -0.3 * e, head: 0.12 * e, wag: 0.6 * e * wave(t, 0.4), arms: 0.4 * e, turn: 0.3 * c.toward * e }; } });
const stamp = (T = 4.4, name = 'stamps a foot'): Habit => ({ name, is: 'groom', for: T, on: 'land', act: (t, c) => ({ paw: once(t % 1.2, 0.1, 0.8) * span(t, 0, T - 0.6, 0.3), neck: -0.24 * hold(t, T), head: -0.10 * hold(t, T), wag: 0.7 * tail(c) * wave(t, 0.6) * hold(t, T) }) });
/** A bite at something small on the ground, again and again. */
const pick = (T = 9, name = 'picks at small things on the ground'): Habit => ({ name, is: 'feed', for: T, act: (t, c) => { const u = t % 3; return { ...(u < 1.5 && t < T - 1.5 && { mouth: 0.05 }), turn: 0.4 * long(c) * c.side * [1, -0.5, 0.4, -1][floor(t / 3) % 4] * hold(t, T), jaw: 0.15 * once(u, 0.9, 0.5), head: 0.12 * once(u, 1.6, 1) }; } });
const snap = (T = 3.6, name = 'snaps at a fly'): Habit => ({ name, is: 'feed', for: T, any: true, act: (t, c) => { const e = hold(t, T, 0.4, 0.8); return { neck: 0.24 * e + 0.2 * once(t, 1.1, 0.7), head: 0.14 * e, turn: 0.5 * c.side * smooth(0.2, 0.7, t) * smooth(T, T - 1, t), jaw: 0.32 * once(t, 1.1, 0.5) }; } });
const gape = (T = 7, name = 'yawns', on?: 'land'): Habit => ({ name, is: 'rest', for: T, on, any: true, act: (t, c) => { const e = hold(t, T, 1.6, 1.4); return { jaw: 0.42 * e, neck: 0.18 * e, head: 0.10 * e, turn: 0.15 * c.side * e }; } });
const headDown = (T: number, name: string, on?: 'land'): Habit => ({ name, is: 'rest', for: T, on, act: (t, c) => { const e = hold(t, T, 2.6, 2.2), s = once(t, T * 0.5, 2.6); return { neck: 0.7 * low(c) * e * (1 - s), head: -0.09 * e + 0.2 * s, turn: 0.3 * c.side * e * (1 - 1.6 * s) }; } });
/** Wading or swimming, its snout just over the surface. */
const wade = (T = 9, name = 'watches the water for fish as it goes'): Habit => ({ name, is: 'feed', for: T, on: 'water', any: true, act: (t, c) => { const e = hold(t, T, 1.4, 1.4); return { neck: 0.35 * low(c) * e, head: -0.08 * e, turn: 0.40 * long(c) * c.side * wave(t, 0.13) * e, jaw: 0.08 * e }; } });
const overWater = (T = 12, name = 'holds its head low over the water'): Habit => ({ name, is: 'watch', for: T, act: (t, c) => (t > T - 2 ? {} : { mouth: c.water + 0.55, turn: 0.45 * long(c) * c.side * wave(t, 1 / T) * hold(t, T, 2, 2), head: 0.10 * hold(t, T, 2, 2) }) });

// ---- in the water. None of these stops the animal; each stays between the surface and 2 m above the bed. The clock for its next breath waits meanwhile, except while it only looks about
/** Nose along the way it is going. */
const tilt = (climb: number, v: number) => atan2(climb, max(1, v)) * 0.8, back = (c: Stage) => c.water - 0.3 * (c.tall ?? 1);
const swim = (name: string, is: Pastime, T: number, act: Habit['act'], go: Habit['go'] = () => 1, more: Partial<Habit> = {}): Habit => ({ name, is, for: T, go, bends: true, act, ...more });
const waterActs = (): Habit[] => [
  swim('searches the water below it', 'feed', 12, (t, c) => { const e = hold(t, 12, 2.4, 2.4); return { under: 1, up: -0.5 * (c.tall ?? 1) * e, bow: -0.10 * e, turn: 0.55 * long(c) * c.side * wave(t, 0.12) * e, neck: -0.12 * e, head: -0.13 * hold(t, 12, 1, 1.2), roll: 0.16 * e * wave(t, 0.09), jaw: 0.10 * e }; }, (t) => 1 - 0.15 * span(t, 1, 11, 2), { solo: true }),
  swim('chases a fish', 'feed', 6, (t, c) => ({ under: 1, roll: 0.6 * c.side * (once(t, 0.8, 2) - once(t, 2.8, 2.2)), turn: 0.5 * long(c) * c.side * (once(t, 1, 1.6) - once(t, 2.8, 1.7)), jaw: 0.32 * once(t, 4, 0.9) + 0.10 * hold(t, 6), up: -0.3 * (c.tall ?? 1) * once(t, 1, 4.4) }), (t) => 1 + 0.35 * span(t, 0.4, 4.8, 1), { solo: true, bends: false }),
  swim('floats up and breathes, its back in the air', 'rest', 15, (t, c) => { const e = hold(t, 15, 4, 4); return { under: 1, up: back(c) * e, bow: 0.05 * e + 0.10 * (once(t, 0, 4) - once(t, 11, 4)), turn: 0.4 * long(c) * c.side * wave(t, 0.07) * e, head: 0.13 * hold(t, 15, 1.2, 1.4), jaw: 0.10 * once(t, 5, 2) + 0.10 * once(t, 9, 2) }; }, (t) => 1 - 0.18 * span(t, 1, 14, 3), { solo: true }),
  swim('looks about as it swims', 'watch', 7, (t, c) => { const e = hold(t, 7, 1.2, 1.2); return { turn: 0.62 * long(c) * c.side * wave(t, 1 / 7) * e, roll: 0.22 * c.side * wave(t, 1 / 7) * e, head: 0.13 * e }; }, undefined, { breath: true }),
  swim('blows out and looks round', 'watch', 6, (t, c) => { const e = hold(t, 6, 0.8, 1); return { turn: -0.5 * long(c) * c.side * e, head: 0.12 * e, jaw: 0.14 * once(t, 1.5, 2) }; }, undefined, { breath: true }),
  swim('glides, leaning to one side and then the other', 'watch', 10, (t, c) => ({ under: 1, roll: 0.5 * c.side * wave(t, 0.1) * hold(t, 10, 1.6, 1.6), turn: 0.2 * long(c) * c.side * wave(t, 0.1) * hold(t, 10), head: 0.09 * hold(t, 10) })),
  swim('dives and comes up again', 'social', 14, (t, c) => { const deep = 1.5 * (c.tall ?? 1), k = (u: number) => -deep * hold(u, 14, 5, 5), slope = (k(t + 0.1) - k(t - 0.1)) / 0.2; return { under: 1, up: k(t), bow: tilt(slope, c.v) - 0.09 * once(t, 1, 5) + 0.09 * once(t, 8, 5), roll: 0.3 * c.side * once(t, 4, 6) }; }, undefined, { deep: 0.45, solo: true }),
  swim('leans over towards the one beside it', 'social', 8, (t, c) => { const e = hold(t, 8, 1.6, 1.6); return { under: 1, turn: 0.7 * c.toward * long(c) * e, roll: -0.45 * Math.sign(c.toward) * e, jaw: 0.12 * once(t, 3, 2) }; }, undefined, { mate: 4 }),
];
const longNecked = (): Habit[] => [swim('sweeps its neck low from side to side', 'feed', 13, (t, c) => { const e = hold(t, 13, 2.2, 2.2); return { under: 1, turn: 0.85 * long(c) * c.side * wave(t, 0.077) * e, neck: -0.22 * long(c) * e, head: 0.10 * e, jaw: 0.22 * once(t, 5, 0.9) + 0.22 * once(t, 9, 0.9) }; }, (t) => 1 - 0.2 * span(t, 1, 12, 2))];
// ---- on the wing
const skyActs = (): Habit[] => [
  swim('searches the water for fish', 'feed', 9, (t, c) => { const e = hold(t, 9, 1.6, 1.6); return { up: -(c.room ?? 0) * e, neck: -0.50 * e, head: -0.12 * e, turn: 0.4 * c.side * wave(t, 0.16) * e }; }, undefined, { over: [0, 9] }),
  swim('wheels on one wing and then the other', 'watch', 9, (t, c) => ({ under: 1, roll: 0.42 * c.side * wave(t, 1 / 9) * hold(t, 9, 1.4, 1.4), turn: 0.3 * c.side * wave(t, 1 / 9) * hold(t, 9), head: 0.09 * hold(t, 9) })),
  swim('soars with hardly a beat', 'rest', 12, (t, c) => { const e = hold(t, 12, 2, 2); return { under: e, up: 0.5 * (c.room ?? 0) * once(t, 1, 10), bow: 0.09 * e, turn: 0.35 * c.side * wave(t, 0.08) * e, head: -0.10 * e }; }),
  swim('calls as it flies', 'social', 5, (t, c) => { const e = hold(t, 5, 0.8, 1); return { neck: 0.32 * e, head: 0.10 * e, jaw: 0.30 * (once(t, 1, 0.8) + once(t, 2.2, 0.8) + once(t, 3.3, 0.8)), turn: 0.3 * c.side * e }; }),
  swim('shakes itself out in the air', 'groom', 3, (t) => { const e = hold(t, 3, 0.5, 0.8); return { roll: 0.16 * e * wave(t, 1.8), tilt: 0.25 * e * wave(t + 0.1, 1.8), neck: 0.12 * e }; }),
  // and standing at the colony
  look(), headDown(20, 'sleeps with its beak down', 'land'), shake(2.4, 2.4, 0.6), call(5, 'squawks at its neighbour'), scratch0(),
];
function scratch0(): Habit { return { name: 'shuffles its wings into place', is: 'groom', for: 4, act: (t, c) => { const e = hold(t, 4, 0.8, 1); return { open: 0.16 * e * (0.6 + 0.4 * wave(t, 0.8)), roll: 0.05 * c.side * e * wave(t, 0.8), neck: -0.3 * e, turn: 0.4 * c.side * e }; } }; }

/** How much further a long neck or tail must bend for each joint to turn as much. */
const long = (c: Stage) => c.long ?? 1, tail = (c: Stage) => c.tail ?? 1, low = (c: Stage) => c.low ?? -0.7;

export interface Way {
  /** share of the day for each pastime; what is left over is spent on the way from one place to the next */ day: Record<Pastime, number>;
  acts: Habit[]; /** `lie`: sinks down on its folded legs; `stand`: on its feet, by an act; `none`: it is always down, or never stops */ rest: 'lie' | 'stand' | 'none';
  /** what it does when a hunter comes too near */ alarm: 'bunch' | 'freeze' | 'run' | 'face' | 'dive' | 'ignore'; /** other animals keep an eye on it */ hunts?: boolean; /** legs out to the sides: it doesn't turn on the spot */ sprawls?: boolean;
}
const day = (feed: number, rest: number, watch: number, groom: number, social: number): Way['day'] => ({ feed, rest, watch, groom, social });
/** Shares judged from living animals of the same sort, not measured from fossils. */
export const WAYS = {
  grazer: { day: day(45, 14, 10, 7, 7), rest: 'lie', alarm: 'bunch', acts: [graze(11, 2.6, 'crops the ferns'), nose(8, 'crops as it walks'), mouthful(), look(), air(), swish(), call(), stamp(), preen(7, 1.1, -0.3, 'nibbles its side')] },
  browser: { day: day(45, 16, 9, 6, 5), rest: 'stand', alarm: 'ignore', acts: [reachUp(), graze(13, 3.2, 'crops the ferns'), mouthful(7), nose(9, 'sweeps its head low as it walks'), look(9), air(7), swish(6), doze(), call()] },
  bigHunter: { day: day(6, 46, 14, 9, 6), rest: 'lie', alarm: 'ignore', hunts: true, acts: [look(8), air(), nose(9, 'follows a trail'), swish(5, 'swings its tail'), gape(), scratch(), scrape(), shake(2.8, 2.4, 0.6)] },
  smallHunter: { day: day(24, 24, 14, 12, 12), rest: 'lie', alarm: 'freeze', hunts: true, acts: [nose(7, 'searches among the ferns'), snap(), pick(8), look(5), air(4.5), shake(2.4, 3, 0.7), swish(4, 'flicks its tail'), scratch(4), call(4, 'chirps')] },
  wader: { day: day(32, 20, 14, 8, 6), rest: 'lie', alarm: 'ignore', hunts: true, acts: [nose(9, 'searches the ground for scraps'), wade(), pick(9), look(8), air(), swish(5, 'swings its tail'), gape(), scratch(), shake(2.8, 2.2, 0.5), call(5, 'rumbles')] },
  basker: { day: day(8, 52, 10, 4, 6), rest: 'lie', alarm: 'ignore', sprawls: true, acts: [look(8), air(), nose(8), wade(), gape(8, 'gapes to cool down', 'land'), swish(5, 'sweeps its tail'), call(5, 'hisses')] },
  beach: { day: day(20, 42, 8, 4, 6), rest: 'none', alarm: 'ignore', acts: [headDown(20, 'rests its head on the sand', 'land'), look(9), air(7, 'lifts its head and breathes out'), nose(8, 'noses about'), gape(6), call(5, 'grunts')] },
  stalker: { day: day(38, 14, 16, 12, 5), rest: 'lie', alarm: 'ignore', hunts: true, acts: [pick(), nose(8, 'searches the ground as it walks'), look(8), air(), snap(), shake(2.6, 2, 0.5), call(5, 'clatters its beak')] },
  reacher: { day: day(40, 24, 20, 6, 4), rest: 'none', alarm: 'ignore', acts: [overWater(), look(9), air(6), headDown(20, 'suns itself with its head down'), gape(), swish(5, 'sweeps its tail')] },
  seaHunter: { day: day(35, 20, 15, 0, 12), rest: 'none', alarm: 'dive', acts: waterActs() },
  longNeck: { day: day(35, 20, 15, 0, 12), rest: 'none', alarm: 'dive', acts: [...waterActs(), ...longNecked()] },
  seaGiant: { day: day(30, 26, 15, 0, 14), rest: 'none', alarm: 'ignore', acts: waterActs() },
  flyer: { day: day(32, 20, 18, 14, 14), rest: 'none', alarm: 'ignore', acts: skyActs() },
} satisfies Record<string, Way>;

/** Where in the valley a kind may live. `river`: on its bank or in it, inland. `beach`: on the sand by the sea, and in it. tests/valleyHomes.test.ts checks every place on the map against this. */
export type Ground = 'forest' | 'river' | 'plain' | 'lagoon' | 'beach' | 'sea' | 'sky';
export interface Life {
  way: keyof typeof WAYS; /** where it lives here, and what its fossils say about that. Decide this before giving it a route */ home: [Ground, string]; day?: Partial<Way['day']>; /** what this rests on */ why: string; /** how sure that is */ sure: 'known' | 'likely' | 'guess';
  /** how far it can sink when it lies down, as a share of its hip height, before a knee, an elbow or a fold of skin shows; seen in pictures. Left out, 0.3 */ sink?: number; /** radians its free arms fold away */ arms?: number;
  /** swims on its visits to the water, instead of wading: metres of it under water, and its pace and turn there if not a little over its walk */ floats?: { draught: number; pace?: number; turn?: number }; /** one of the kind goes to the water at a time, turn about */ turns?: true; rest?: Way['rest']; alarm?: Way['alarm']; /** kinds it is wary of; left out, hunters more than half as long again as itself */ fears?: string[];
}
export const LIFE: Record<string, Life> = {
  triceratops: { way: 'grazer', home: ['river', 'wet lowland plains crossed by rivers'], sink: 0.27, alarm: 'face', why: 'Wounds on the frill fit horns used against each other (Farke 2009), and models of the skull bear it well (Ames 2026). Small groups are found; herds this size are a guess.', sure: 'likely' },
  styracosaurus: { way: 'grazer', home: ['plain', 'open river plains'], sink: 0.3, alarm: 'face', why: 'One large bone bed suggests a group; the contests are a guess from living horned animals.', sure: 'guess' },
  parasaurolophus: { way: 'grazer', home: ['plain', 'river plains with woods'], sink: 0.36, why: 'The nose passages in the crest would have given low notes (Weishampel 1981).', sure: 'likely' },
  iguanodon: { way: 'grazer', home: ['forest', 'wooded, swampy lowland'], sink: 0.34, why: 'Its hands and tracks show it went on two legs or four.', sure: 'known' },
  psittacosaurus: { way: 'grazer', home: ['forest', 'woods round lakes; its shading suits a forest (Vinther 2016)'], sink: 0.36, alarm: 'run', fears: ['yutyrannus'], why: 'Young ones are found together; that grown ones kept company is a guess.', sure: 'guess' },
  polacanthus: { way: 'grazer', home: ['forest', 'wooded river plain'], sink: 0.45, alarm: 'freeze', why: 'Low, armoured and broad: it could settle flat and leave little to bite.', sure: 'guess' },
  stegosaurus: { way: 'browser', home: ['forest', 'low plants under trees, near rivers'], sink: 0.4, alarm: 'face', why: 'A low head and small teeth fit soft plants near the ground; the rest is a guess.', sure: 'guess' },
  diplodocus: { way: 'browser', home: ['plain', 'wide, seasonally dry river plains'], sink: 0.42, why: 'The skull bears stripping leaves from branches, but not stripping bark (Young 2012).', sure: 'likely' },
  therizinosaurus: { way: 'browser', home: ['forest', 'wooded river country, reaching into trees'], sink: 0.42, rest: 'lie', arms: 0.35, why: 'Claws of some of its family worked as hooks to draw plants in (Lautenschlager 2014).', sure: 'likely' },
  gallimimus: { way: 'grazer', home: ['plain', 'open ground between rivers'], sink: 0.34, arms: 0.7, alarm: 'run', why: 'Its beak is like those of plant eaters; what it ate is still argued over (Barrett 2005).', sure: 'likely' },
  carcharodontosaurus: { way: 'bigHunter', home: ['plain', 'a great river plain; it comes to the river to drink'], sink: 0.5, arms: 0.3, why: 'Relatives scraped the ground like courting birds (Lockley 2016); long rests are a guess from living hunters.', sure: 'likely' },
  yutyrannus: { way: 'bigHunter', home: ['forest', 'cool woods round lakes'], sink: 0.55, arms: 0.35, day: { feed: 12, rest: 38 }, why: 'Long feathers are preserved, so it had something to fluff and preen.', sure: 'known' },
  velociraptor: { way: 'smallHunter', home: ['plain', 'dry dunes; the valley has no desert, so the driest open ground inland'], sink: 0.38, arms: 0.35, why: 'The foot could pin small prey like a hawk\'s (Fowler 2011), and a near relative was found asleep like a bird (Xu 2004).', sure: 'likely' },
  sinosauropteryx: { way: 'smallHunter', home: ['forest', 'woods round lakes, but coloured for open ground, so in a clearing'], sink: 0.35, arms: 0.35, fears: ['yutyrannus'], why: 'A small hunter with a striped tail and a mask, coloured for fairly open ground (Smithwick 2017).', sure: 'known' },
  baryonyx: { way: 'wader', home: ['river', 'river banks and deltas, fishing'], sink: 0.5, arms: 0.35, why: 'Fish scales were found inside its ribs.', sure: 'known' },
  spinosaurus: { way: 'wader', home: ['river', 'a great river system, fishing from the bank'], sink: 0.48, arms: 0.35, why: 'Most of its build fits fishing from the shore (Hone 2021). Whether it dived is argued over (Fabbri 2022, Myhrvold 2024), so here it only wades.', sure: 'likely' },
  dimetrodon: { way: 'basker', home: ['river', 'wet lowland by streams and ponds'], sink: 0.6, why: 'What the sail was for, heat or show, is not settled.', sure: 'guess' },
  sarcosuchus: { way: 'basker', home: ['river', 'rivers: found inland, never in sea beds'], sink: 0.36, floats: { draught: 0.98 }, why: 'Built like a crocodile, but its skull probably could not bear a death roll (Blanco 2014), so it never does one.', sure: 'likely' },
  archelon: { way: 'beach', floats: { draught: 0.62, pace: 0.8, turn: 0.2 }, turns: true, home: ['beach', 'the open sea; living sea turtles come ashore only to nest, so the two take turns'], why: 'From living sea turtles.', sure: 'likely' },
  quetzalcoatlus: { way: 'stalker', home: ['plain', 'river plains far from the sea'], sink: 0.5, why: 'Its legs, stiff neck and beak fit hunting on foot like a stork (Witton 2008).', sure: 'likely' },
  tanystropheus: { way: 'reacher', home: ['lagoon', 'the shore of a shallow lagoon, its neck over the water'], why: 'The skull was made for catching prey in water, and the neck was stiff (Spiekman 2020).', sure: 'likely' },
  ichthyosaurus: { way: 'seaHunter', home: ['sea', 'open sea: it even gave birth there'], why: 'Its kind kept a warm body and swam fast (Bernard 2010); keeping together is a guess.', sure: 'likely' },
  metriorhynchus: { way: 'seaHunter', home: ['sea', 'open sea: its paddles were little use on land'], why: 'A crocodile with paddles and a tail fluke; how it hunted is a guess.', sure: 'guess' },
  mosasaurus: { way: 'seaHunter', home: ['sea', 'open sea, near the surface'], why: 'Its family probably kept a warm body (Bernard 2010).', sure: 'likely' },
  liopleurodon: { way: 'seaHunter', home: ['sea', 'shelf sea'], why: 'A big-headed hunter; how it hunted is a guess.', sure: 'guess' },
  plesiosaurus: { way: 'longNeck', home: ['sea', 'shallow sea near the coast'], why: 'It swam with all four flippers, the hind pair helped by the front pair (Muscutt 2017).', sure: 'known' },
  elasmosaurus: { way: 'longNeck', home: ['sea', 'inland sea'], why: 'Its neck could bend down and sideways but never up like a swan\'s (Zammit 2008).', sure: 'known' },
  shonisaurus: { way: 'seaGiant', home: ['sea', 'the deepest water'], why: 'Many large ones gathered in one place over a long time, perhaps to give birth (Kelley 2022).', sure: 'likely' },
  pteranodon: { way: 'flyer', home: ['sky', 'over the sea, resting on the cliff'], why: 'Found in sea beds far from shore; a colony is likely.', sure: 'likely' },
  rhamphorhynchus: { way: 'flyer', home: ['sky', 'over a warm lagoon'], why: 'Fish are found inside it. It did not feed by skimming: model jaws showed that costs too much (Humphries 2007).', sure: 'likely' },
};
/** Its life; for one that isn't in the list, a plant eater's. */
export const lifeOf = (kind: string): Life => LIFE[kind] ?? { way: 'grazer', home: ['plain', ''], why: '', sure: 'guess' };
export const wayOf = (kind: string): Way => WAYS[lifeOf(kind).way];

/** What is known of an animal from its skeleton. `tempo`: small animals are quick and large ones slow, by the square root of their height, as legs and pendulums are. */
export interface Build { hip: number; tempo: number; long: number; tail: number; low: number; dip: boolean }
export function build(kind: string, joints: Joint[], wet: boolean): Build {
  const n = (r: RegExp) => joints.filter((j) => r.test(j.name)).length, hip = joints.find((j) => j.name === 'pelvis')?.pos[1] ?? 1.8, b = bodyOf(kind);
  return { hip, tempo: wet ? clamp(sqrt((b.front + b.back) / 6), 0.6, 1.4) : clamp(sqrt(hip / 1.8), 0.45, 1.4), long: max(1, n(/^neck\d+$/) / 5), tail: max(1, n(/^tail\d+$/) / 9) * min(1, 6 / b.back), low: MOUTH[kind]?.dip.neck ?? (wet ? -0.3 : -0.7), dip: !!MOUTH[kind] };
}
const known = new Map<string, Habit[]>();
/** Everything it may do, its own acts first; the everyday ones at its own pace. */
export function actsOf(kind: string, tempo: number): Habit[] {
  let all = known.get(kind); if (all) return all; const own = HABITS[kind] ?? [], slowly = max(tempo, 0.62) * 1.7, slow = (h: Habit): Habit => ({ ...h, for: h.for * slowly, act: (t, c) => h.act(t / slowly, c), ...(h.go && { go: (t: number) => h.go!(t / slowly) }), ...(h.over && { over: [h.over[0] * slowly, h.over[1] * slowly] as [number, number] }) });
  known.set(kind, all = [...own, ...wayOf(kind).acts.filter((h) => !own.some((o) => o.name === h.name)).map(slow)]); return all;
}
/** Is `a` something `b` keeps an eye on? */
export function fears(b: string, a: string) { const l = lifeOf(b); if (l.fears) return l.fears.includes(a); if (!wayOf(a).hunts) return false; const size = (k: string) => { const s = bodyOf(k); return s.front + s.back; }; return size(a) > 1.5 * size(b); }
