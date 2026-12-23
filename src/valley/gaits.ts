// How each four-legged animal after the Triceratops walks: only what differs from walk4.ts. Metres, seconds, radians; foot angles in degrees.
import { D } from './motion.ts';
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
