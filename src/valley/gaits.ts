// How each animal after the Baryonyx and Triceratops walks: only what differs from walk.ts (two legs) or walk4.ts (four). Metres, seconds, radians; foot angles in degrees.
import { D } from './motion.ts';
import { GAIT } from './walk.ts';
import { GAIT4, type Gait4 } from './walk4.ts';

/** A leg's keys with every distance made `k` times as long. */
const leg = (l: Gait4['hind'], k: number, own: Partial<Gait4['hind']>): Gait4['hind'] => ({ ...l, peel: l.peel.map(([a, b]) => [a * k, b]), mid: l.mid * k, lift: l.lift * k, ...own });

/** Short front legs under a high back: small steps, a slow roll, and a tail held off the ground and ready. */
export const STEGOSAURUS: Gait4 = {
  ...GAIT4, speed: 0.9, stride: 1.22, pivot: 0.72, crouch: 0.026, bob: 0.011, sway: [0.042, 0.038], roll: [2.8 * D, 2.2 * D], yaw: [3.4 * D, 2.4 * D], blade: 10 * D, nod: 1.2 * D,
  hind: leg(GAIT4.hind, 0.78, { heel: -0.29, tip: 0.17, mid: -0.05 }), fore: leg(GAIT4.fore, 0.70, { heel: -0.17, tip: 0.10, mid: 0.03 }), stand: [-0.10, 0.08, 0.11, -0.09],
  trunk: 1.14, least: 0.5, clock: 0.85, swing: [1, 0.28], astray: 0.13, out: 0.03, span: 0.95, arm: 0.45,
  neck: { ...GAIT4.neck, share: [0.24, 0.24, 0.22, 0.18, 0.12], rest: [0, 0, 0, 0, 0] }, look: { yaw: 0.85, up: 0.22, less: 0.06 }, lid: [0.829, -0.559], jaw: 0.8 * D, flank: [0.02, 0.05, 0.02],
  tail: { quick: [10, 7], wander: 0.12, turn: 0.10, wave: 0.016 },
};

/** A lighter, quicker cousin of the Triceratops: shorter steps, a little faster. The neck stops before the frill spikes would meet the back. */
export const STYRACOSAURUS: Gait4 = {
  ...GAIT4, speed: 0.95, stride: 1.22, pivot: 0.66, crouch: 0.024, bob: 0.011, sway: [0.038, 0.042], roll: [3.0 * D, 2.3 * D], yaw: [3.3 * D, 2.3 * D], blade: 10 * D, nod: 1.4 * D,
  hind: leg(GAIT4.hind, 0.74, { heel: -0.25, tip: 0.24, mid: -0.04 }), fore: leg(GAIT4.fore, 0.70, { heel: -0.16, tip: 0.15, mid: 0.02 }), stand: [-0.10, 0.08, 0.11, -0.09],
  trunk: 1.27, least: 0.48, clock: 0.88, swing: [0.98, 0.27], astray: 0.12, out: 0.028, span: 0.92, arm: 0.45,
  neck: { ...GAIT4.neck, share: [0.28, 0.27, 0.22, 0.14, 0.09] }, look: { yaw: 0.58, up: 0.10, less: 0.10 }, lid: [0.829, -0.559], jaw: 3.7 * D, flank: [0.022, 0.06, 0.022],
  tail: { quick: [11, 8], wander: 0.10, turn: 0.08, wave: 0.014 },
};

/** A pillar leg: the foot stays nearly flat and the sole hardly shows behind. */
const PILLAR: Partial<Gait4['hind']> = { peel: [[-1.05, -27], [-0.70, -12], [-0.34, 0]], air: [[0, -23], [0.2, -30], [0.5, -17], [0.82, 1], [1, 4]], curl: [[0, 23], [0.36, -3], [0.6, -7], [0.87, 0], [1, 0]] };

/** Long slow steps, a neck held up in a curve (the model's is low and level), and a tail carried off the ground that swings from joint to joint. */
export const DIPLODOCUS: Gait4 = {
  ...GAIT4, speed: 1.1, stride: 1.95, pivot: 1.25, crouch: 0.08, stoop: 0.04, bob: 0.014, sway: [0.060, 0.055], roll: [2.2 * D, 1.7 * D], yaw: [2.6 * D, 1.9 * D], blade: 8 * D, nod: 0.7 * D,
  hind: leg(GAIT4.hind, 1.45, { ...PILLAR, heel: -0.60, tip: 0.40, mid: -0.08, lift: 0.08 }), fore: leg(GAIT4.fore, 1.35, { ...PILLAR, heel: -0.34, tip: 0.10, mid: 0.04, lift: 0.09 }), stand: [-0.17, 0.15, 0.18, -0.16],
  trunk: 2.5, least: 1.0, clock: 0.7, swing: [1.5, 0.36], astray: 0.24, out: 0.045, span: 1.5, arm: 0.9, spin: 0.05,
  neck: {
    names: ['neck1', 'neck2', 'neck3', 'neck4', 'neck5', 'neck6', 'neck7', 'neck8', 'neck9', 'head'], share: [0.10, 0.12, 0.12, 0.12, 0.11, 0.10, 0.09, 0.09, 0.08, 0.07], steady: [0.5, 0.3, 0.2, 0.1, 0, 0, 0, -0.05, -0.1, -0.05],
    rest: [3.4, 6.8, 13.6, 11, 5, 1, -5, -18, -10, -1].map((a) => a * D), // the curve measured from the skeletal drawing, a little lower
  },
  look: { yaw: 0.95, up: 0.22, less: 0.08 }, lid: [0.616, -0.788], jaw: 0.6 * D, flank: [0.035, 0.08, 0.03],
  tail: { quick: [5, 3.6], wander: 0.05, turn: 0.28, wave: 0.011 },
};

/** Weight on the hind legs, the slim front ones reaching ahead, a level back and a deep stiff tail. The neck stops well before the crest would meet the shoulders. */
export const PARASAUROLOPHUS: Gait4 = {
  ...GAIT4, speed: 1.2, stride: 1.55, pivot: 0.80, crouch: 0.045, bob: 0.016, sway: [0.038, 0.034], roll: [2.4 * D, 1.8 * D], yaw: [3.0 * D, 2.0 * D], blade: 11 * D, nod: 1.6 * D,
  hind: leg(GAIT4.hind, 0.95, { heel: -0.28, tip: 0.36, mid: -0.06, lift: 0.085 }), fore: leg(GAIT4.fore, 0.92, { heel: -0.17, tip: 0.17, mid: 0.0, lift: 0.095 }), stand: [-0.13, 0.10, 0.15, -0.11],
  trunk: 1.9, least: 0.62, clock: 0.9, swing: [1.0, 0.26], astray: 0.16, out: 0.03, span: 1.15, arm: 0.55,
  neck: { ...GAIT4.neck, share: [0.24, 0.24, 0.22, 0.18, 0.12], rest: [0, 0, 0, 0, 0] }, look: { yaw: 0.75, up: 0.12, less: 0.08 }, lid: [0.985, -0.174], jaw: 0.9 * D, flank: [0.025, 0.065, 0.025],
  tail: { quick: [11, 8], wander: 0.05, turn: 0.09, wave: 0.010 },
};

/** Heavy in front for a plant-eater on two kinds of leg: thick arms that carry real weight, a hand kept stiff so the thumb spike stays level, and a trunk hung low between the knees. */
export const IGUANODON: Gait4 = {
  ...GAIT4, speed: 1.0, stride: 1.25, pivot: 0.75, crouch: 0.040, bob: 0.014, sway: [0.042, 0.040], roll: [2.4 * D, 1.9 * D], yaw: [2.8 * D, 2.0 * D], blade: 10 * D, nod: 1.4 * D,
  hind: leg(GAIT4.hind, 0.88, { heel: -0.29, tip: 0.36, mid: -0.13, lift: 0.080 }), fore: leg(GAIT4.fore, 0.84, { heel: -0.15, tip: 0.13, mid: 0.05, lift: 0.085 }), stand: [-0.12, 0.09, 0.13, -0.10],
  trunk: 1.62, least: 0.56, clock: 0.85, swing: [1.05, 0.28], astray: 0.15, out: 0.03, span: 1.05, arm: 0.50,
  neck: { ...GAIT4.neck, share: [0.24, 0.24, 0.22, 0.18, 0.12] }, look: { yaw: 0.72, up: 0.12, less: 0.08 }, lid: [0.990, -0.139], jaw: 0.9 * D, flank: [0.025, 0.065, 0.025],
  tail: { quick: [10, 7.5], wander: 0.05, turn: 0.09, wave: 0.010 },
};

/** Low and wide on four short legs: small slow steps, little roll because the fused hip shield shows every degree of it, and a stiff heavy tail with no club that is carried clear of the ground. */
export const POLACANTHUS: Gait4 = {
  ...GAIT4, size: 0.6, speed: 0.6, stride: 0.76, pivot: 0.62, crouch: 0.012, bob: 0.007, sway: [0.024, 0.024], roll: [2.0 * D, 1.7 * D], yaw: [3.2 * D, 2.3 * D], blade: 7 * D, nod: 1.2 * D,
  hind: leg(GAIT4.hind, 0.46, { heel: -0.193, tip: 0.092, mid: -0.03 }), fore: leg(GAIT4.fore, 0.44, { heel: -0.148, tip: 0.086, mid: 0.015 }), stand: [-0.06, 0.05, 0.065, -0.055],
  trunk: 1.20, least: 0.32, clock: 0.95, swing: [0.85, 0.25], astray: 0.08, out: 0.018, span: 0.58, arm: 0.28,
  neck: { ...GAIT4.neck, share: [0.24, 0.24, 0.22, 0.18, 0.12] }, look: { yaw: 0.60, up: 0.14, less: 0.08 }, lid: [0.914, -0.407], jaw: 3.7 * D, flank: [0.010, 0.026, 0.010],
  tail: { quick: [10, 7], wander: 0.10, turn: 0.10, wave: 0.016 },
};

/** Two-legged keys with every distance made `k` times as long. */
const step = (t: [number, number][], k: number): [number, number][] => t.map(([a, b]) => [a * k, b]);

/** Small and quick: short steps, the feet almost on one line, a stiff tail, folded arms, and the killing claw carried clear of the ground. */
export const VELOCIRAPTOR: typeof GAIT = {
  ...GAIT, size: 0.27, speed: 1.2, stride: 0.80, duty: 0.58, track: 0.040, stand: 0.062, crouch: 0.012, bob: 0.009, sway: 0.014, roll: 4 * D, yaw: 4.5 * D,
  lean: step(GAIT.lean, 0.36), peel: step(GAIT.peel, 0.36), late: 0.31, span: 0.55,
  sole: { heel: 0.012, rise: 0.021, ball: 0.0225, pad: 0.012, knuckle: 0.033, toe: 0.037, claw: 0.069 }, toes: [3, 4], held: [2],
  jaw: 8, lid: [0.988, -0.156], arms: 0.5, tail: 0.6,
};

/** Heavy and unhurried: broad flat feet under the belly, the heel pad down until the body has passed over it, and arms held almost still so the claws stay clear. */
export const THERIZINOSAURUS: typeof GAIT = {
  ...GAIT, size: 1.2, speed: 0.8, stride: 1.75, duty: 0.66, fore: 0.40, track: 0.36, stand: 0.435, crouch: 0.02, bob: 0.024, sway: 0.085, roll: 3.2 * D, yaw: 3 * D,
  lean: [[-0.80, -20], [-0.50, -3], [-0.25, 14], [0, 26], [0.15, 27.5], [0.58, 27.5]], peel: [[-0.85, -36], [-0.66, -20], [-0.42, 0]],
  airLean: [[0, -12], [0.26, -26], [0.52, 0], [0.8, 28], [1, 31]], airToe: [[0, -20], [0.16, -30], [0.42, -13], [0.72, 3], [1, 3.5]], airCurl: [[0, 20], [0.32, -10], [0.58, -10], [0.82, 0], [1, 0]],
  late: 0.9, span: 1.5, sole: { heel: 0.42, rise: 0.11, ball: 0.115, pad: 0.42, knuckle: 0.16, toe: 0.19, claw: 0.36 }, toes: [1, 2, 3, 4],
  dip: [[1.14, 1.14], [0.17, 0.17], [0, 0], [0.43, 0.43]], neck: [0.10, 0.14, 0.18, 0.18, 0.14, 0.08], jaw: 3, lid: [0.970, -0.242], arms: 0.4, tail: 0.6,
};

/** Short legs under a very long body: feet well ahead of the hips where the weight is, small unhurried steps, and little roll, because the sail shows every degree of it. */
export const SPINOSAURUS: typeof GAIT = {
  ...GAIT, size: 1.1, speed: 0.9, stride: 1.55, duty: 0.66, reach: 0.46, fore: 0.30, track: 0.24, stand: 0.34, crouch: 0.03, bob: 0.018, sway: 0.075, roll: 2.6 * D, yaw: 3 * D,
  peel: [[-0.72, -38], [-0.52, -18], [-0.32, 0]], late: 0.74, span: 1.25,
  sole: { heel: 0.06, rise: 0.09, ball: 0.099, pad: 0.06, knuckle: 0.147, toe: 0.149, claw: 0.33 }, jaw: 12.5, lid: [0.934, -0.358], arms: 0.6, tail: 0.6,
};

/** The biggest meat-eater here: long slow strides, feet set under the front of the belly, a steady back and arms held almost still. */
export const CARCHARODONTOSAURUS: typeof GAIT = {
  ...GAIT, size: 1.65, speed: 1.2, stride: 2.9, duty: 0.65, fore: 0.32, track: 0.24, stand: 0.37, crouch: 0.03, bob: 0.032, sway: 0.09, roll: 3 * D, yaw: 3.2 * D,
  lean: step(GAIT.lean, 1.6), peel: step(GAIT.peel, 1.55), late: 1.35, span: 2.3,
  sole: { heel: 0.08, rise: 0.12, ball: 0.14, pad: 0.08, knuckle: 0.188, toe: 0.193, claw: 0.40 }, jaw: 10, lid: [0.927, -0.375], arms: 0.5, tail: 0.7,
};

/** A runner at a walk: long springy strides with the shin well folded, narrow tracks, a steady head on a long neck, and wing-like arms that swing a little. */
export const GALLIMIMUS: typeof GAIT = {
  ...GAIT, size: 0.90, speed: 1.25, stride: 1.85, duty: 0.60, fore: 0.19, track: 0.115, stand: 0.156, crouch: 0.02, bob: 0.024, sway: 0.040, roll: 3 * D, yaw: 3.6 * D,
  lean: step(GAIT.lean, 0.90), peel: step(GAIT.peel, 0.90), late: 0.78, span: 1.35,
  sole: { heel: 0.05, rise: 0.053, ball: 0.056, pad: 0.05, knuckle: 0.052, toe: 0.073, claw: 0.13 },
  neck: [0.06, 0.12, 0.18, 0.20, 0.18, 0.12], head: 0.14, jaw: 2.5, lid: [0.956, -0.292], arms: 0.5, tail: 0.7,
};

/** A big hunter carried level: an easy, fairly narrow walk with the head steady and the long arms swinging a little. */
export const YUTYRANNUS: typeof GAIT = {
  ...GAIT, size: 0.98, speed: 1.15, stride: 1.95, duty: 0.63, fore: 0.17, track: 0.19, stand: 0.268, crouch: 0.025, bob: 0.024, sway: 0.06, roll: 3.4 * D, yaw: 3.6 * D,
  lean: step(GAIT.lean, 0.98), peel: step(GAIT.peel, 0.96), late: 0.84, span: 1.46,
  sole: { heel: 0.05, rise: 0.08, ball: 0.085, pad: 0.05, knuckle: 0.112, toe: 0.118, claw: 0.30 }, jaw: 9, lid: [0.956, -0.292], arms: 0.5, tail: 0.7,
};

/** Not much bigger than a hen: quick short steps on long shins, feet almost on one line, and the longest tail for its body of any meat-eater here, carried straight out behind. */
export const SINOSAUROPTERYX: typeof GAIT = {
  ...GAIT, size: 0.1245, speed: 0.55, stride: 0.36, duty: 0.60, fore: 0.012, track: 0.014, stand: 0.021, crouch: 0.004, bob: 0.004, sway: 0.006, roll: 3.6 * D, yaw: 4.2 * D,
  lean: step(GAIT.lean, 0.165), peel: step(GAIT.peel, 0.165), late: 0.142, span: 0.25,
  sole: { heel: 0.0062, rise: 0.0102, ball: 0.0108, pad: 0.0062, knuckle: 0.0133, toe: 0.016, claw: 0.0265 }, jaw: 10.5, lid: [0.985, -0.174], arms: 0.5, tail: 0.7,
};

/** A long flat foot that is swung round low, never hanging from the ankle. */
const FLAT: Partial<Gait4['hind']> = { air: [[0, -36], [0.2, -34], [0.5, -16], [0.82, 1], [1, 4]], curl: [[0, 36], [0.36, 2], [0.6, -4], [0.87, 0], [1, 0]] };

/** Half-sprawling: thighs and upper arms held out to the side, feet nearly under the knees, the belly off the ground. A stiff back, so the hips and shoulders swing round only a little; roll is kept low because the tall sail shows it. */
export const DIMETRODON: Gait4 = {
  ...GAIT4, size: 0.38, speed: 0.42, stride: 0.62, pivot: 0.42, crouch: 0.012, bob: 0.005, sway: [0.014, 0.013], roll: [1.3 * D, 1.0 * D], yaw: [4.5 * D, 3.0 * D], blade: 9 * D, nod: 1.2 * D,
  hind: leg(GAIT4.hind, 0.34, { ...FLAT, heel: -0.135, tip: 0.13, track: 0.93, mid: -0.02, lift: 0.024 }), fore: leg(GAIT4.fore, 0.34, { ...FLAT, heel: -0.095, tip: 0.11, track: 0.95, mid: 0.0, lift: 0.026 }), stand: [-0.045, 0.035, 0.05, -0.04],
  trunk: 0.84, least: 0.26, clock: 1.0, swing: [0.8, 0.24], astray: 0.07, out: 0.018, span: 0.46, arm: 0.24, spin: 0.3,
  neck: { names: ['neck1', 'neck2', 'neck3', 'head'], share: [0.24, 0.28, 0.28, 0.20], steady: [0.85, 0.4, 0, -0.25], rest: [0, 0, 0, 0] }, look: { yaw: 0.60, up: 0.14, less: 0.06 }, lid: [0.974, -0.225], jaw: 1.2 * D, flank: [0.006, 0.014, 0.006],
  tail: { quick: [9, 6.5], wander: 0.12, turn: 0.14, wave: 0.030 },
};

/** A nine-metre crocodile relative on a low walk: legs out to the side, belly clear of the ground, one slow foot at a time. Little roll, because the long snout and tail magnify it, and most of the bend is in the tail, which trails off the ground. It never chews. */
export const SARCOSUCHUS: Gait4 = {
  ...GAIT4, size: 0.84, chew: 0, sag: 0.35, speed: 0.6, stride: 1.12, pivot: 1.15, crouch: 0.016, bob: 0.006, sway: [0.030, 0.026], roll: [1.2 * D, 0.9 * D], yaw: [3.6 * D, 2.2 * D], blade: 7 * D, nod: 0.6 * D,
  hind: leg(GAIT4.hind, 0.66, { ...FLAT, heel: -0.29, tip: 0.27, track: 0.95, mid: -0.03, lift: 0.050 }), fore: leg(GAIT4.fore, 0.58, { ...FLAT, heel: -0.17, tip: 0.22, track: 0.96, mid: 0.0, lift: 0.052 }), stand: [-0.09, 0.06, 0.09, -0.07],
  trunk: 2.36, least: 0.46, clock: 0.8, swing: [1.0, 0.3], astray: 0.12, out: 0.035, span: 0.85, arm: 0.42, spin: 0.12,
  neck: { names: ['neck1', 'neck2', 'neck3', 'head'], share: [0.30, 0.28, 0.24, 0.18], steady: [0.75, 0.3, 0, -0.1], rest: [0, 0, 0, 0] }, look: { yaw: 0.40, up: 0.10, less: 0.06 }, lid: [1, -0.026], jaw: 1.5 * D, flank: [0.012, 0.030, 0.012],
  tail: { quick: [8, 4.5], wander: 0.05, turn: 0.13, wave: 0.045 },
};

/** A giant flier on foot: long upright legs under a short stiff trunk, the hands outside the feet so the two never meet, and a palm bone a metre long that leans with the arm instead of flapping like a paw. Few degrees of roll and yaw, because the neck and beak magnify them. */
export const QUETZALCOATLUS: Gait4 = {
  ...GAIT4, speed: 0.9, stride: 1.3, duty: 0.77, pivot: 0.5, crouch: 0.05, stoop: 0.02, bob: 0.016, sway: [0.050, 0.045], roll: [1.6 * D, 1.3 * D], yaw: [2.4 * D, 1.8 * D], blade: 7 * D, nod: 1.0 * D,
  hind: leg(GAIT4.hind, 0.9, { ...FLAT, heel: -0.24, tip: 0.17, track: 0.92, mid: -0.03, lift: 0.10 }),
  fore: leg(GAIT4.fore, 1, { heel: -0.03, tip: 0.22, track: 1, mid: -0.02, lift: 0.13, peel: [[-0.75, -22], [-0.35, -8], [0, 0]], air: [[0, -16], [0.25, -30], [0.55, -20], [0.85, 0], [1, 0]], curl: [[0, 16], [0.3, -14], [0.6, -8], [0.87, 0], [1, 0]] }), stand: [-0.10, 0.06, 0.10, -0.08],
  trunk: 0.93, least: 0.55, clock: 0.8, swing: [1.1, 0.3], astray: 0.12, out: 0.05, span: 1.15, arm: 0.6, spin: 0.12,
  neck: { names: ['neck1', 'neck2', 'neck3', 'neck4', 'neck5', 'neck6', 'head'], share: [0.24, 0.14, 0.10, 0.08, 0.10, 0.14, 0.20], steady: [0.6, 0.3, 0.1, 0, 0, 0, 0], rest: [0, 0, 0, 0, 0, 0, 0] },
  look: { yaw: 0.85, up: 0.25, less: 0.06 }, lid: [0.966, -0.259], jaw: 3.0 * D, flank: [0.015, 0.03, 0.015],
  tail: { quick: [11, 9], wander: 0.10, turn: 0.10, wave: 0.02 },
};

/** Knee-high and unhurried: short quick steps on three toes, feet set under a round belly, the short first toe and the hands clear of the ground, and a stiff tail. */
export const PSITTACOSAURUS: typeof GAIT = {
  ...GAIT, size: 0.27, speed: 0.8, stride: 0.60, duty: 0.64, fore: 0.075, track: 0.062, stand: 0.080, crouch: 0.010, bob: 0.007, sway: 0.014, roll: 3.6 * D, yaw: 4 * D,
  lean: step(GAIT.lean, 0.30), peel: step(GAIT.peel, 0.30), late: 0.26, span: 0.42,
  sole: { heel: 0.020, rise: 0.021, ball: 0.0238, pad: 0.020, knuckle: 0.022, toe: 0.031, claw: 0.063 },
  neck: [0.18, 0.22, 0.22, 0.18], head: 0.20, jaw: 3.4, lid: [0.988, -0.156], arms: 0.5, tail: 0.6,
};
