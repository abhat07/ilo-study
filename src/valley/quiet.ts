// The small movements under everything else: a tail flick, a shiver, a sniff, a shift of weight. No drawing code. Each has its own uneven clock for each animal, worked out from the time and the animal's fixed number, so nothing is stored and no two move together. Breathing, blinking and slow glances are already part of each pose.
import { lifeOf } from './life';
import type { Act } from './motion';
import type { Member } from './herd';

const { floor, PI, sin } = Math;
const chance = (a: number, b: number) => { const x = sin(a * 127.1 + b * 311.7) * 43758.5453; return x - floor(x); };
/** Seconds into the movement of clock `k`, which comes round about every `every` seconds and lasts `long`; or -1. */
function into(time: number, seed: number, k: number, every: number, long: number) { const t = time + 97 * chance(seed, k), n = floor(t / every), u = t - n * every - chance(seed + n, k + 9) * (every - long); return u >= 0 && u < long ? u : -1; }
const swell = (u: number, long: number) => (u < 0 ? 0 : sin((PI * u) / long) ** 2);

/** What this animal does without thinking about it, now. */
export function quiet(m: Member, time: number): Act {
  const s = m.doing.seed, k = m.doing.body.tempo, a = into(time, s, 1, 7 * k, 1.1 * k), b = into(time, s, 2, 17 * k, 0.9 * k), c = into(time, s, 3, 11 * k, 1.3 * k), wet = m.y < 0, side = chance(s, floor(time / (7 * k))) < 0.5 ? -1 : 1;
  if (wet || lifeOf(m.kind).way === 'flyer') return { tilt: 0.10 * swell(c, 1.3 * k) * side, jaw: 0.05 * swell(b, 0.9 * k) };
  return { wag: 0.32 * side * m.doing.body.tail * swell(a, 1.1 * k), lift: 0.10 * swell(a, 1.1 * k), roll: b < 0 ? 0 : 0.022 * swell(b, 0.9 * k) * sin(b * (22 / k)), tilt: 0.11 * swell(c, 1.3 * k) * side, head: c < 0 ? 0 : 0.03 * swell(c, 1.3 * k) * sin(c * (14 / k)) };
}
/** An act, with the small movements added in the parts it leaves alone. */
export function under(act: Act | undefined, q: Act): Act { if (!act) return q; const out: Act = { ...q, ...act }; if (act.mouth !== undefined) { out.head = act.head; out.neck = act.neck; out.roll = act.roll; } return out; }
