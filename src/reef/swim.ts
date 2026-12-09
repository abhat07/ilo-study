/**
 * The living reef: every animal in the tank moves itself, frame by frame (no fixed loops), and so do its parts.
 *
 * How each kind gets around:
 *  - fish: wander on smooth curves, keep their distance, dart and glide, visit the reef
 *  - school: the same, matching their neighbours so shoals drift, split and rejoin
 *  - shark: a steady level patrol with wide turns, a slow tail sweep and now and then a smooth burst
 *  - giant (whale shark, dugong, sunfish): very slow; the dugong goes down to graze
 *  - ray: flies with slow wing beats between glides; mantas sometimes loop
 *  - turtle: rows with its flippers then glides, and now and then rises to the surface to breathe
 *  - rest (wobbegong): lies on the sand, and only sometimes swims off to a new spot
 *  - crawl (sand animals): walk the seabed, pause, scuttle off or hide when startled; octopuses change colour and
 *    jet away; shrimps snap and wave; sand fish hop between perches
 *  - fixed (plants, clam, eels, moray, seahorse): stay put; their parts sway, and some pull in when startled
 *  - jelly: pulse up, sink slowly, tentacles trailing
 *  - far: distant silhouettes
 * Parts are marked in the art with data-p (see art.tsx): legs, arms, claws, antennae, wings, flippers, bells... Pace is
 * calm: small things happen every few seconds somewhere. The tank marks each animal with data-* attributes (see
 * Reef.tsx); this writes transforms directly, so Preact doesn't re-render 60 times a second. Paused when the reef is set
 * to keep still. In full screen, clicking drops food the fish come to eat.
 */

export type Kind = 'fish' | 'school' | 'big' | 'far' | 'shark' | 'giant' | 'ray' | 'turtle' | 'rest' | 'crawl' | 'fixed' | 'jelly';
type Mode = 'cruise' | 'dart' | 'glide' | 'visit' | 'hover' | 'burst' | 'loop' | 'breathe' | 'walk' | 'pause' | 'jet';

export interface Agent {
  kind: Kind; group: string; f: Set<string>;
  x: number; y: number; vx: number; vy: number;
  s: number; cruise: number;
  x0: number; x1: number; y0: number; y1: number;
  wander: number; facing: number; pitch: number;
  phase: number; amp: number;
  mode: Mode; t: number; next: number; tx: number; ty: number;
  /** legs and arms: how hard they're working (0..1) and their cycle */
  walk: number; gait: number;
  /** pulled in / hidden (0..1) and how long to stay hidden */
  hide: number; hideT: number;
  /** octopus colour change (0..1), rings flash (0..1) */
  camo: number; flash: number;
  /** seconds since the last claw snap or antenna flick */
  snap: number; flick: number;
  /** ray wings, turtle flippers, jelly bell */
  flap: number; pulse: number; loop: number;
  /** a fish is close by (cleaner shrimps wave) */
  near: boolean;
  /** its drawn size: half-width and half-height, and where its middle is from (x, y), all in tank units */
  rx: number; ry: number; ox: number; oy: number;
  /** not on show (a night creature in the day): it doesn't push others about */
  off: boolean;
}

export interface Cursor { x: number; y: number; speed: number }
export interface Food { x: number; y: number; el?: SVGCircleElement }

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const angleDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const SWIMMERS = new Set<Kind>(['fish', 'school']);

/**
 * The water's surge (-1..1) at time t (seconds) and x: one slow back-and-forth for the whole tank that reaches the
 * right-hand side a moment after the left, with a little flutter. Kelp, seagrass, sea whips, swaying animals and the
 * drifting particles all move with it, so the reef leans together like a real swell.
 */
export const current = (t: number, x: number) => 0.8 * Math.sin(0.52 * t - x * 0.006) + 0.2 * Math.sin(1.7 * t + x * 0.04);

export function makeAgent(kind: Kind, group: string, x: number, y: number, s: number, cruise: number, y0: number, y1: number, W: number, rand = Math.random, flags = ''): Agent {
  const f = new Set(flags.split(',').filter(Boolean));
  const still = kind === 'fixed' || kind === 'rest' || kind === 'crawl' || kind === 'jelly';
  const dir = f.has('left') ? Math.PI : f.has('right') ? 0 : rand() < 0.5 ? 0 : Math.PI;
  const out = kind === 'big' || kind === 'shark' || kind === 'giant' || kind === 'ray' || kind === 'turtle' ? 50 : 14; // big ones may swim partly out of view
  return {
    kind, group, f, x, y, vx: still ? 0 : Math.cos(dir) * cruise, vy: 0, s, cruise,
    x0: -out + 10 * s, x1: W + out - 10 * s, y0, y1,
    wander: dir, facing: Math.cos(dir) > 0 ? 1 : -1, pitch: 0, phase: rand() * 6, amp: 8,
    mode: kind === 'crawl' ? 'pause' : kind === 'rest' ? 'hover' : 'cruise', t: kind === 'rest' ? 10 + rand() * 30 : 1 + rand() * 4,
    next: 4 + rand() * 14, tx: x, ty: y,
    walk: 0, gait: rand() * 6, hide: 0, hideT: 0, camo: 0, flash: 0, snap: 9, flick: 9, flap: rand() * 6, pulse: rand(), loop: 0, near: false,
    rx: 9 * s, ry: 6 * s, ox: 0, oy: kind === 'crawl' || kind === 'fixed' ? -6 * s : 0, off: false,
  };
}

/** Move every animal on by dt seconds. `visitY` is the reef top (where fish hover); `food` is what's been dropped in. */
export function step(agents: Agent[], dt: number, cursor: Cursor | null, visitY: number, rand = Math.random, food: Food[] = []): void {
  for (const a of agents) {
    a.t -= dt;
    a.snap += dt;
    a.flick += dt;
    a.hideT -= dt;
    const scared = !!cursor && cursor.speed > 120 && Math.hypot(a.x - cursor.x, a.y - cursor.y) < 65;
    if (a.kind === 'crawl') crawl(a, dt, scared, cursor, rand);
    else if (a.kind === 'fixed') fixed(a, dt, scared, rand);
    else if (a.kind === 'jelly') jelly(a, dt, rand);
    else swim(a, agents, dt, scared ? cursor : null, visitY, rand, food);
    a.hide += ((a.hideT > 0 ? 1 : 0) - a.hide) * Math.min(1, dt * (a.hideT > 0 ? 9 : 0.7));
  }
  separate(agents, dt, false, rand);
  // cleaner shrimps notice passing fish
  for (const a of agents) if (a.f.has('cleaner')) a.near = agents.some((b) => SWIMMERS.has(b.kind) && Math.hypot(b.x - a.x, b.y - a.y) < 45);
  // food: sinks slowly; a fish that reaches it eats it
  for (const p of food) {
    p.y += 7 * dt;
    p.x += Math.sin(p.y * 0.2) * 3 * dt;
  }
}

function swim(a: Agent, agents: Agent[], dt: number, threat: Cursor | null, visitY: number, rand: () => number, food: Food[]) {
  let ax = 0, ay = 0;
  const sp = Math.hypot(a.vx, a.vy);
  const k = a.kind;
  const patrol = k === 'shark' || k === 'giant' || k === 'ray' || k === 'turtle' || k === 'big' || k === 'far' || k === 'rest';

  // food in the water: fish nearby swim over to it
  if (SWIMMERS.has(k) && food.length && a.mode !== 'dart') {
    const near = food.reduce<Food | null>((m, p) => (Math.hypot(p.x - a.x, p.y - a.y) < (m ? Math.hypot(m.x - a.x, m.y - a.y) : 170) ? p : m), null);
    if (near) {
      a.mode = 'visit'; a.tx = near.x; a.ty = near.y; a.t = -1; // -1: chasing food, so no slowing down on arrival
      if (Math.hypot(near.x - a.x, near.y - a.y) < 5) { food.splice(food.indexOf(near), 1); a.mode = 'cruise'; a.next = 3; }
    }
  }

  // what this animal is doing next
  if ((a.mode === 'cruise' || a.mode === 'glide') && (a.next -= dt) <= 0) {
    a.next = SWIMMERS.has(k) ? 2 + rand() * 6 : 6 + rand() * 14;
    if (k === 'fish' && rand() < 0.3) {
      a.mode = 'visit';
      a.tx = clamp(a.x + (rand() - 0.5) * 160, a.x0 + 30, a.x1 - 30);
      a.ty = clamp(visitY - rand() * 25, a.y0, a.y1);
    } else if (k === 'fish' || k === 'school') {
      a.mode = 'dart';
      a.t = 0.25 + rand() * 0.2;
      a.wander += (rand() - 0.5) * 2.4; // a sudden change of heading, sometimes nearly about-turn
    } else if (k === 'shark') {
      a.next = 30 + rand() * 40;
      if (rand() < 0.5) { a.mode = 'burst'; a.t = 2 + rand(); }
    } else if (k === 'ray' && a.f.has('manta') && rand() < 0.35) {
      a.mode = 'loop'; a.t = 3; a.loop = 0;
    } else if (k === 'turtle' && rand() < 0.4) {
      a.mode = 'breathe'; a.tx = clamp(a.x + (rand() - 0.5) * 120, a.x0 + 40, a.x1 - 40); a.ty = a.y0 + 4;
    } else if (k === 'giant' && a.f.has('graze') && rand() < 0.5) {
      a.mode = 'visit'; a.tx = clamp(a.x + (rand() - 0.5) * 140, a.x0 + 40, a.x1 - 40); a.ty = a.y1 - 6;
    } else if (k === 'rest') {
      a.mode = 'visit'; a.tx = clamp(a.x + (rand() - 0.5) * 120, 30, a.x1 - 60); a.ty = a.y1;
    }
  }
  if (threat && (k === 'fish' || k === 'school') && a.mode !== 'dart') {
    a.mode = 'dart';
    a.t = 0.45;
    a.wander = Math.atan2((a.y - threat.y) * 0.6, a.x - threat.x);
  }
  // commit to where the dart actually went, so it doesn't turn straight back round
  if (a.mode === 'dart' && a.t <= 0) { a.mode = 'glide'; a.t = 0.6 + rand() * 1.2; a.wander = Math.atan2(a.vy, a.vx); }
  if (a.mode === 'glide' && k !== 'ray' && k !== 'turtle' && (a.t <= 0 || sp < a.cruise * 0.6)) { a.mode = 'cruise'; a.t = 0; }
  if ((a.mode === 'burst' || a.mode === 'loop') && a.t <= 0) a.mode = 'cruise';
  if (a.mode === 'hover' && a.t <= 0) {
    if (k === 'rest') { a.mode = 'cruise'; a.t = 5 + rand() * 4; a.next = a.t; } // off for a short swim
    else { a.mode = 'cruise'; a.wander = rand() < 0.5 ? -0.5 : Math.PI + 0.5; }
  }
  // rays and turtles: beats or strokes, then a glide
  if (k === 'ray' || k === 'turtle') {
    if (a.mode === 'cruise' && a.t <= 0) { a.mode = 'glide'; a.t = 1.5 + rand() * 2; }
    else if (a.mode === 'glide' && a.t <= 0) { a.mode = 'cruise'; a.t = k === 'ray' ? 2.5 + rand() * 2 : 1.6 + rand(); }
  }

  // the push it gives itself
  if (a.mode === 'visit' || a.mode === 'breathe') {
    const dx = a.tx - a.x, dy = a.ty - a.y, d = Math.hypot(dx, dy);
    const want = a.t === -1 ? a.cruise * 1.4 : a.cruise * (k === 'rest' ? 1 : 0.9) * Math.min(1, d / 30);
    ax += ((dx / (d || 1)) * want - a.vx) * 1.2;
    ay += ((dy / (d || 1)) * want - a.vy) * 1.2;
    if (d < 5) { a.t = k === 'rest' ? 25 + rand() * 40 : a.mode === 'breathe' ? 2.5 : k === 'giant' ? 6 + rand() * 6 : 2.5 + rand() * 4; a.mode = 'hover'; }
  } else if (a.mode === 'hover') {
    ax += -a.vx * 2;
    ay += -a.vy * 2 + (k === 'rest' ? 0 : Math.sin(a.phase * 0.3) * 1.5);
  } else if (a.mode === 'glide' && SWIMMERS.has(k)) {
    // coasting: water drag bleeds the burst off fast
    ax += -a.vx * 1.6;
    ay += -a.vy * 1.8;
  } else {
    // wander: big ones turn slowly and stay level; small fish are livelier
    a.wander += (rand() - 0.5) * (patrol ? 0.7 : 2.4) * dt;
    const level = Math.cos(a.wander) >= 0 ? 0 : Math.PI;
    a.wander += angleDiff(level, a.wander) * (patrol ? 0.6 : 0.25) * dt;
    const want = a.cruise * (a.mode === 'dart' ? 7 : a.mode === 'burst' ? 2.2 : a.mode === 'glide' ? 0.75 : 1);
    const grip = a.mode === 'dart' ? 10 : patrol ? 0.5 : 0.9;
    // small fish cruise in kick-and-coast: a few hard tail beats surge them forward, then they ease off
    if (a.mode === 'cruise' && SWIMMERS.has(k) && a.t <= 0) {
      a.t = 0.5 + rand() * 1.3;
      const kick = a.cruise * (0.5 + rand() * 1.1);
      a.vx += Math.cos(a.wander) * kick;
      a.vy += Math.sin(a.wander) * kick * 0.3;
    }
    // mostly level: seen from the side, a turn in the open water slows across the screen while the body goes edge-on
    ax += (Math.cos(a.wander) * want - a.vx) * grip;
    ay += (Math.sin(a.wander) * want * (patrol ? 0.2 : 0.4) - a.vy) * grip;
  }

  // walls, surface and sand: a soft push back (big ones start turning earlier, so the turns are wide), and the
  // heading swings round towards the open water, so nothing stalls nose-first against a wall
  const mx = patrol ? 70 : 34, my = 14;
  if (a.x < a.x0 + mx) a.wander += angleDiff(0, a.wander) * Math.min(1, dt * 0.9);
  if (a.x > a.x1 - mx) a.wander += angleDiff(Math.PI, a.wander) * Math.min(1, dt * 0.9);
  if (a.x < a.x0 + mx) ax += (a.x0 + mx - a.x) * (patrol ? 0.5 : 2.2);
  if (a.x > a.x1 - mx) ax -= (a.x - (a.x1 - mx)) * (patrol ? 0.5 : 2.2);
  if (a.y < a.y0 + my && a.mode !== 'breathe') ay += (a.y0 + my - a.y) * 3;
  if (a.y > a.y1 - my && a.mode !== 'visit' && a.mode !== 'hover') ay -= (a.y - (a.y1 - my)) * 3;

  // schooling with fish of the same kind (keeping apart is separate(), below)
  let n = 0, avx = 0, avy = 0, cx = 0, cy = 0;
  if (k === 'school') {
    for (const b of agents) {
      if (b === a || b.group !== a.group || Math.hypot(a.x - b.x, a.y - b.y) > 50) continue;
      n++; avx += b.vx; avy += b.vy; cx += b.x; cy += b.y;
    }
  }
  if (n && a.mode !== 'dart') {
    ax += (avx / n - a.vx) * 0.9 + (cx / n - a.x) * 0.35;
    ay += (avy / n - a.vy) * 0.9 + (cy / n - a.y) * 0.35;
  }

  a.vx += ax * dt;
  a.vy += ay * dt;
  const max = a.cruise * (a.mode === 'dart' ? 7.5 : a.mode === 'burst' ? 2.4 : patrol ? 1.3 : SWIMMERS.has(k) ? 2.6 : 1.8);
  const v = Math.hypot(a.vx, a.vy);
  if (v > max) { a.vx *= max / v; a.vy *= max / v; }
  a.x += a.vx * dt;
  a.y += a.vy * dt;
  if (a.mode === 'cruise' && v > 1) a.wander += angleDiff(Math.atan2(a.vy, a.vx), a.wander) * Math.min(1, dt * 1.5);

  // turning round, tilt, tail; big ones turn and tilt slowly
  const turn = Math.max(0.6, a.cruise * 0.3); // only turn round when clearly swimming the other way
  const face = a.vx > turn ? 1 : a.vx < -turn ? -1 : Math.sign(a.facing) || 1;
  if (a.mode !== 'hover') a.facing += (face - a.facing) * Math.min(1, dt * (patrol ? 1.4 : 4.5));
  const graze = k === 'giant' && a.mode === 'hover' ? 0.3 : 0;
  const tilt = k === 'rest' && a.mode === 'hover' ? 0 : clamp(Math.atan2(a.vy, Math.abs(a.vx) + 2), -0.5, 0.5) * (patrol ? 0.5 : 1) + graze;
  a.pitch += (tilt - a.pitch) * Math.min(1, dt * (patrol ? 1.5 : 4));
  const effort = a.mode === 'glide' ? 0.08 : a.mode === 'hover' ? (k === 'rest' ? 0 : 0.35) : a.mode === 'dart' ? 4 : clamp(v / a.cruise, 0.35, 2.6);
  // at most 4 beats a second: faster than the screen can draw smoothly looks like flicker
  a.phase += dt * Math.PI * 2 * Math.min(4, patrol ? 0.35 + 0.5 * effort : 0.9 + 1.7 * effort);
  a.amp += (Math.min(effort, 2.2) * (patrol ? 9 : 13) - a.amp) * Math.min(1, dt * (a.mode === 'dart' ? 12 : 3));
  // wings and flippers beat while swimming, rest while gliding
  if ((k === 'ray' || k === 'turtle' || k === 'giant') && a.mode !== 'glide') a.flap += dt * Math.PI * 2 * (k === 'ray' ? 0.45 : k === 'giant' ? 0.25 : 0.6);
  else a.flap += (Math.round(a.flap / Math.PI) * Math.PI - a.flap) * Math.min(1, dt * 2); // settle level
  if (a.mode === 'loop') a.loop = 1 - a.t / 3;
}

/** Sand animals: walk, pause, and do their own thing. */
function crawl(a: Agent, dt: number, scared: boolean, cursor: Cursor | null, rand: () => number) {
  const hop = a.f.has('hop'); // a fish perching on the sand
  if (scared && a.hideT <= 0 && a.mode !== 'jet') {
    if (a.f.has('hide')) a.hideT = 3 + rand() * 3;
    else if (a.f.has('octo')) startJet(a, cursor!.x);
    else if (!a.f.has('slow')) { a.mode = 'walk'; a.tx = clamp(a.x + Math.sign(a.x - cursor!.x || 1) * 45, a.x0 + 10, a.x1 - 10); a.t = 1.2; a.next = 3; }
    if (a.f.has('rings')) a.flash = 1;
  }
  if (a.hideT > 0) { a.vx *= 0.8; a.x += a.vx * dt; a.walk *= 0.85; return; }

  if (a.mode === 'pause' && a.t <= 0) {
    // next: wander somewhere, or a little moment
    const r = rand();
    if (a.f.has('octo') && r < 0.25) { a.camo = a.camo > 0.5 ? 0 : 0.9; a.t = 4 + rand() * 6; }
    else if (a.f.has('octo') && r < 0.35) startJet(a, a.x + (rand() - 0.5) * 40);
    else if ((a.f.has('claws') || a.f.has('snap') || a.f.has('strike')) && r < 0.45) { a.snap = 0; a.t = 2 + rand() * 4; }
    else if (a.f.has('ant') && r < 0.55) { a.flick = 0; a.t = 1.5 + rand() * 3; }
    else {
      a.mode = 'walk';
      const reach = hop ? 50 : a.f.has('slow') ? 18 : 45;
      a.tx = clamp(a.x + (rand() - 0.5) * 2 * reach, a.x0 + 10, a.x1 - 10);
      a.ty = clamp(a.y + (rand() - 0.5) * 8, a.y0, a.y1);
      a.t = 12;
    }
  }
  if (a.f.has('rings')) a.flash = Math.max(0, a.flash - dt * 0.5) + (rand() < dt * 0.04 ? 1 : 0);

  const dx = a.tx - a.x, dy = a.ty - a.y, d = Math.hypot(dx, dy);
  const fast = a.mode === 'jet' ? 9 : a.next === 3 ? 3 : 1; // jet, or scuttling off after a fright (next = 3 marks it)
  const want = a.mode === 'walk' || a.mode === 'jet' ? Math.min(a.cruise * fast, d * 2) : 0;
  const k = a.mode === 'jet' ? 6 : 3;
  a.vx += ((d ? dx / d : 0) * want - a.vx) * Math.min(1, dt * k);
  a.vy += ((d ? dy / d : 0) * want - a.vy) * Math.min(1, dt * k);
  a.x += a.vx * dt;
  a.y += a.vy * dt;
  if ((a.mode === 'walk' || a.mode === 'jet') && (d < 1.5 || a.t <= 0)) { a.mode = 'pause'; a.next = 0; a.t = 3 + rand() * 8; }
  const speed = Math.hypot(a.vx, a.vy);
  a.walk += (clamp(speed / a.cruise, 0, 1) - a.walk) * Math.min(1, dt * 5);
  a.gait += dt * Math.PI * 2 * (0.6 + 2.4 * a.walk);
  a.camo += ((a.camo > 0.45 ? 0.9 : 0) - a.camo) * Math.min(1, dt * 0.8);
  if (!a.f.has('noflip')) {
    const face = a.vx > 0.4 ? 1 : a.vx < -0.4 ? -1 : Math.sign(a.facing) || 1;
    a.facing += (face - a.facing) * Math.min(1, dt * 5);
  }
  // fish on the sand: tail beats while hopping
  const effort = hop ? clamp(speed / a.cruise, 0.1, 2) : 0;
  a.phase += dt * Math.PI * 2 * (0.8 + 1.8 * effort);
  a.amp += (effort * 12 - a.amp) * Math.min(1, dt * 4);
}

/**
 * No animal stays overlapping another: drawn boxes that touch are eased apart within about half a second (the
 * smaller one moves more; rooted ones don't move at all), and a crawler that has bumped into someone heads elsewhere.
 * Passing swimmers may cross for a moment. `settle` (when the tank opens) moves everyone, rooted ones included, fully.
 */
export function separate(agents: Agent[], dt: number, settle = false, rand = Math.random): number {
  const live = agents.filter((a) => a.kind !== 'far' && !a.off);
  let overlaps = 0;
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i], b = live[j];
      const ax = a.x + a.ox * Math.sign(a.facing || 1), ay = a.y + a.oy, bx = b.x + b.ox * Math.sign(b.facing || 1), by = b.y + b.oy;
      const dx = bx - ax, dy = by - ay;
      const px = a.rx + b.rx - Math.abs(dx), py = a.ry + b.ry - Math.abs(dy);
      if (px <= 0 || py <= 0) continue;
      overlaps++;
      // how much each gives way: rooted ones never (except when settling), small ones more than big ones
      const give = (q: Agent) => (q.kind === 'fixed' && !settle ? 0 : q.kind === 'fixed' ? 0.3 : 1 / Math.max(1, q.rx * q.ry));
      const ga = give(a), gb = give(b);
      if (ga + gb === 0) continue;
      const wa = ga / (ga + gb), wb = gb / (ga + gb);
      // push along the shallower overlap; animals on the sand slide sideways
      const sand = (a.kind === 'crawl' || a.kind === 'fixed') && (b.kind === 'crawl' || b.kind === 'fixed');
      const rate = settle ? 1 : Math.min(1, dt * 5);
      if (sand || px < py) {
        const m = (px + 1.5) * rate * (dx >= 0 ? 1 : -1) || (px + 1.5) * rate;
        a.x -= m * wa; b.x += m * wb; a.tx -= m * wa; b.tx += m * wb;
        const close = (b.vx - a.vx) * Math.sign(m); // closing speed: stop it, or steering pulls them straight back in
        if (close < 0) { a.vx += close * wa * Math.sign(m); b.vx -= close * wb * Math.sign(m); }
      } else {
        const m = (py + 1.5) * rate * (dy >= 0 ? 1 : -1) || (py + 1.5) * rate;
        a.y -= m * wa; b.y += m * wb; a.ty -= m * wa; b.ty += m * wb;
        const close = (b.vy - a.vy) * Math.sign(m);
        if (close < 0) { a.vy += close * wa * Math.sign(m); b.vy -= close * wb * Math.sign(m); }
      }
      if (!settle) for (const [q, o] of [[a, b], [b, a]] as const) {
        // a crawler walking into someone gives up and picks somewhere else
        if (q.kind === 'crawl' && q.mode === 'walk' && Math.sign(q.tx - q.x) === Math.sign(o.x - q.x)) { q.mode = 'pause'; q.t = 0.3 + rand(); q.next = 0; }
      }
    }
  }
  for (const a of live) {
    a.x = clamp(a.x, a.x0, a.x1);
    a.tx = clamp(a.tx, a.x0, a.x1);
    a.ty = clamp(a.ty, a.y0, a.y1);
    if (a.kind === 'crawl' || a.kind === 'fixed' || a.kind === 'rest') a.y = clamp(a.y, a.kind === 'rest' ? a.y0 : a.y0 - 2, a.y1 + 2);
  }
  return overlaps;
}

function startJet(a: Agent, fromX: number) {
  a.mode = 'jet';
  a.tx = clamp(a.x + Math.sign(a.x - fromX || 1) * 40, a.x0 + 10, a.x1 - 10);
  a.ty = a.y;
  a.t = 1.4;
  a.camo = 0;
}

function fixed(a: Agent, dt: number, scared: boolean, rand: () => number) {
  if (scared && a.f.has('hide') && a.hideT <= 0) a.hideT = 3 + rand() * 3;
  a.phase += dt * Math.PI * 2 * 0.9;
  a.gait += dt;
}

function jelly(a: Agent, dt: number, rand: () => number) {
  // a quick contraction drives it the way its bell points; it reopens slowly while it coasts and sinks a little
  a.pulse += dt / (2.2 + (a.s % 1));
  if (a.pulse >= 1) {
    a.pulse -= 1;
    if ((a.next -= 1) <= 0) { a.next = 3 + rand() * 6; a.ty = a.y0 + 10 + rand() * (a.y1 - a.y0 - 20); a.tx = a.x0 + 30 + rand() * (a.x1 - a.x0 - 60); } // a new depth to drift to
    a.wander = clamp(a.wander * 0.5 + (rand() - 0.5) * 0.7, -0.4, 0.4); // a new tilt
  }
  const c = 0.3, p = a.pulse;
  a.flap = p < c ? Math.sin((p / c) * Math.PI / 2) : 0.5 + 0.5 * Math.cos(((p - c) / (1 - c)) * Math.PI);
  // lean towards the chosen depth: pulse harder below it, barely above it
  const push = p < c ? Math.sin((p / c) * Math.PI) * (a.y > a.ty ? 26 : 3) : 0;
  a.pitch += (a.wander - a.pitch) * Math.min(1, dt * 0.8);
  const th = a.pitch * (Math.sign(a.facing) || 1);
  a.vx += (Math.sin(th) * push + clamp((a.tx - a.x) * 0.02, -0.9, 0.9) + (a.x < a.x0 + 20 ? 6 : a.x > a.x1 - 20 ? -6 : 0)) * dt; // and the water carries it along
  a.vy += (-Math.cos(th) * push + 1.6) * dt;
  a.vx *= 1 - dt * 1.1;
  a.vy *= 1 - dt * 1.1;
  if (a.y < a.y0 + 10) a.vy += (a.y0 + 10 - a.y) * dt * 2;
  if (a.y > a.y1 - 10) a.vy -= (a.y - (a.y1 - 10)) * dt * 2;
  a.x += a.vx * dt;
  a.y += a.vy * dt;
  a.phase += dt * 3;
}

const f = (n: number) => n.toFixed(2);
const rot = (deg: number, px: number, py: number) => `rotate(${f(deg)} ${f(px)} ${f(py)})`;
const about = (px: number, py: number, t: string) => `translate(${f(px)} ${f(py)}) ${t} translate(${f(-px)} ${f(-py)})`;

interface Part { el: Element; p: string; px: number; py: number; ph: number; amp: number; sp: number }

/** How a marked part moves this frame: [attribute, value]. */
export function partAttr(a: Agent, q: Part, t: number): [string, string] | null {
  const { px, py, ph } = q;
  switch (q.p) {
    case 'leg': return ['transform', rot(16 * a.walk * Math.sin(a.gait + ph * Math.PI), px, py)];
    case 'arm': return ['transform', rot((5 + 10 * a.walk + (a.mode === 'jet' ? 14 : 0)) * Math.sin(a.gait * 0.6 + t * 0.8 + ph * 1.1), px, py)];
    case 'claw': {
      const kick = a.snap < 0.35 ? Math.sin((a.snap / 0.35) * Math.PI) : 0;
      return ['transform', rot(-26 * kick + 4 * Math.sin(t * 0.7 + ph), px, py)];
    }
    case 'strike': return ['transform', rot(a.snap < 0.2 ? -45 * Math.sin((a.snap / 0.2) * Math.PI) : 0, px, py)];
    case 'snapflash': return ['opacity', f(a.snap < 0.3 ? 1 - a.snap / 0.3 : 0)];
    case 'ant': {
      const flick = a.flick < 0.4 ? 18 * Math.sin((a.flick / 0.4) * Math.PI) : 0;
      const wave = a.near ? 16 * Math.sin(t * 7) : 0;
      return ['transform', rot(5 * Math.sin(t * 1.3 + ph) + flick + wave, px, py)];
    }
    case 'tuck': return ['transform', about(px, py, `translate(${f(-3 * a.hide)} ${f(1.5 * a.hide)}) scale(${f(1 - 0.75 * a.hide)})`)];
    case 'duck': return ['transform', about(px, py, `scale(1 ${f(1 - 0.88 * a.hide + 0.04 * Math.sin(t * 0.9 + ph))})`)];
    case 'retract': return ['transform', about(px, py, `scale(${f(1 - 0.82 * a.hide)})`)];
    case 'sway': return ['transform', rot(q.amp * (0.6 * current(t, a.x) + 0.4 * Math.sin(t * q.sp + ph)) * (1 - 0.7 * a.hide), px, py)];
    case 'ripple': return ['transform', about(px, py, `skewX(${f(4 * Math.sin(a.gait))})`)];
    case 'inch': return ['transform', about(px, py, `scale(${f(1 + 0.07 * Math.sin(a.gait * 0.5))} ${f(1 - 0.05 * Math.sin(a.gait * 0.5))})`)];
    case 'camo': return ['opacity', f(a.camo)];
    case 'rings': return ['opacity', f(0.3 + 0.7 * clamp(a.flash, 0, 1))];
    case 'wing': return ['transform', about(px, py, `scale(1 ${f(0.55 + 0.45 * Math.cos(a.flap))})`)];
    case 'flip': return ['transform', rot(q.amp * Math.sin(a.flap + ph), px, py)];
    case 'bell': return ['transform', about(px, py, `scale(${f(1 - 0.2 * a.flap)} ${f(1 + 0.1 * a.flap)})`)];
    case 'tent': return ['transform', about(px, py, `skewX(${f(clamp(-a.vx * 3 + 6 * Math.sin(t * 1.4 + ph), -20, 20))}) scale(1 ${f(1 + 0.12 * a.flap)})`)];
    case 'comb': return ['opacity', f(0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 6 + ph)))];
    case 'head': return ['transform', about(px, py, `rotate(${f(4 * Math.sin(t * 0.9))}) scale(1 ${f(1 + 0.14 * Math.sin(t * 0.9 + 1))})`)];
    case 'clown': return ['transform', `translate(${f(3 * Math.sin(t * 0.7 + ph))} ${f(2.2 * Math.sin(t * 1.1 + ph * 2))})`];
    case 'fin': return ['transform', rot(q.amp * Math.sin(t * 1.3 + ph), px, py)];
    case 'slide': { const s = 0.5 + 0.5 * Math.sin(t * 0.22 + ph); return ['transform', `translate(${f(-6 + 6 * s)} ${f(4 - 4 * s)})`]; }
    case 'jaw': return ['transform', rot(14 * Math.max(0, Math.sin(t * 1.4)), px, py)];
  }
  return null;
}

/** The tank's running sim, so the full-screen reef can feed the fish and name what's under the cursor. */
export interface Swim { stop(): void; feed(x: number, y: number): void; at(x: number, y: number): SVGGElement | null }

/** An animal's body pose: x, y, rotation (degrees), and the x and y scale (negative x when facing left). */
export function pose(a: Agent): [number, number, number, number, number] {
  const fs = Math.sign(a.facing) * Math.max(0.12, Math.abs(a.facing));
  const bob = a.mode === 'hover' && a.kind !== 'rest' ? Math.sin(a.phase * 0.35) * 0.8 : 0;
  return [a.x, a.y + bob, (a.pitch * a.facing * 180) / Math.PI, fs * a.s, a.s];
}

/** Build the agents for a tank's [data-swim] animals, size them from their drawn shapes and spread them out. */
export function setupAgents(svg: SVGSVGElement, W: number, rand: () => number) {
  const els = [...svg.querySelectorAll<SVGGElement>('[data-swim]')];
  const num = (el: SVGGElement, k: string) => Number(el.dataset[k]);
  const agents = els.map((el) => {
    const a = makeAgent(el.dataset.swim as Kind, el.dataset.group ?? '', num(el, 'x'), num(el, 'y'), num(el, 's'), num(el, 'v'), num(el, 'y0'), num(el, 'y1'), W, rand, el.dataset.f ?? '');
    if (el.dataset.x0) { a.x0 = num(el, 'x0'); a.x1 = num(el, 'x1'); }
    return a;
  });
  // each animal's real drawn size (a little inside its box, so fins and feelers may brush), then spread them out
  const night = svg.classList.contains('night');
  agents.forEach((a, i) => {
    a.off = !night && !!els[i].closest('.rf-night');
    try {
      const b = (els[i].querySelector<SVGGElement>(':scope > .rf-flex') ?? els[i]).getBBox();
      if (b.width > 0) {
        a.rx = (b.width / 2) * a.s * 0.85; a.ry = (b.height / 2) * a.s * 0.85;
        a.ox = (b.x + b.width / 2) * a.s; a.oy = (b.y + b.height / 2) * a.s;
        // a seabed animal's contact shadow sits under its feet, as wide as it is
        const sh = els[i].querySelector(':scope > .rf-shadow');
        if (sh) for (const [k, v] of [['cx', b.x + b.width / 2], ['cy', b.y + b.height - 0.6], ['rx', b.width * 0.42], ['ry', Math.max(1, b.width * 0.07)]] as const) sh.setAttribute(k, f(v));
      }
    } catch { /* not laid out (hidden): keep the estimate */ }
  });
  for (let k = 0; k < 300 && separate(agents, 0.05, true); k++);
  // a school sets off together
  const lead = new Map<string, Agent>();
  for (const a of agents) {
    if (a.kind !== 'school') continue;
    const l = lead.get(a.group);
    if (!l) lead.set(a.group, a);
    else Object.assign(a, { vx: l.vx, wander: l.wander, facing: l.facing });
  }
  return { els, agents };
}

/**
 * Run the swimming with no screen for `secs` seconds and record every animal's body pose each `every` seconds
 * (the first sample is the start). Used to bake the motion into a still SVG file (the desktop widget).
 */
export function bakeSwim(agents: Agent[], sandY: number, rand: () => number, secs = 120, every = 2, dt = 0.05): Pose[][] {
  const out: Pose[][] = agents.map(() => []);
  const per = Math.round(every / dt);
  for (let n = 0, total = Math.round(secs / dt); n < total; n++) {
    if (n % per === 0) agents.forEach((a, i) => out[i].push(pose(a)));
    step(agents, dt, null, sandY - 22, rand);
  }
  return out;
}
export type Pose = ReturnType<typeof pose>;

/**
 * CSS that replays baked poses forever: one @keyframes per moving animal (class `bk<i>`). CSS transform syntax needs
 * units and commas, unlike the SVG attribute; transform-origin 0 0 makes it act on the animal's own coordinates.
 */
export function bakeCss(poses: Pose[][], every = 2): string {
  const r = (n: number) => String(Math.round(n * 10) / 10);
  return poses.map((fr, i) => {
    const tf = ([x, y, d, sx, sy]: Pose) => `translate(${r(x)}px,${r(y)}px) rotate(${r(d)}deg) scale(${r(sx)},${r(sy)})`;
    const t = fr.map(tf);
    if (t.every((v) => v === t[0])) return '';
    const pct = (k: number) => Math.round((k / (t.length - 1)) * 10000) / 100;
    // a turn flips just before the next sample, rather than squashing through zero width over the whole gap
    const kf = t.map((v, k) => {
      const prev = fr[k - 1];
      const flip = prev && Math.sign(prev[3]) !== Math.sign(fr[k][3]) ? `${pct(k) - 0.05}%{transform:${tf([fr[k][0], fr[k][1], fr[k][2], prev[3], prev[4]])}}` : '';
      return `${flip}${pct(k)}%{transform:${v}}`;
    }).join('');
    return `@keyframes bk${i}{${kf}}.bk${i}{transform-origin:0 0;animation:bk${i} ${(t.length - 1) * every}s linear infinite}`;
  }).join('');
}

/** Start the tank's animals moving. */
export function startSwim(svg: SVGSVGElement, W: number, sandY: number): Swim {
  const { els, agents } = setupAgents(svg, W, Math.random);
  const parts = els.map((el) => ({
    el,
    flex: el.querySelector<SVGGElement>(':scope > .rf-flex'),
    tails: [...el.querySelectorAll<SVGGElement>('.rf-tail')].map((t) => ({ t, x: Number(t.dataset.x ?? 0) })),
    bits: [...el.querySelectorAll<SVGElement>('[data-p]')].map((p): Part => ({
      el: p, p: p.dataset.p!, px: Number(p.dataset.px ?? 0), py: Number(p.dataset.py ?? 0), ph: Number(p.dataset.ph ?? 0),
      amp: Number(p.dataset.a ?? 6), sp: Number(p.dataset.sp ?? 0.9),
    })),
  }));
  // plants and sea whips lean with the surge from their base
  const surge = [...svg.querySelectorAll<SVGGElement>('[data-surge]')].map((el) => {
    try { const b = el.getBBox(); return { el, x: b.x + b.width / 2, y: b.y + b.height, amp: Number(el.dataset.surge) || 4 }; } catch { return null; }
  }).filter((g): g is NonNullable<typeof g> => !!g);
  // marine snow: drifts down, pushed to and fro by the surge (nearer specks faster), back to the top when it lands
  const snow = [...svg.querySelectorAll<SVGCircleElement>('[data-snow]')].map((el) => ({ el, z: Number(el.dataset.snow), x: Number(el.getAttribute('cx')), y: Number(el.getAttribute('cy')) }));
  const food: Food[] = [];
  const foodLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  foodLayer.setAttribute('fill', '#fde68a');
  svg.appendChild(foodLayer);

  let raf = 0, prev = performance.now(), clock = 0;
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    if (document.documentElement.classList.contains('reef-still')) return;
    clock += dt;
    step(agents, dt, null, sandY - 22, Math.random, food); // the mouse never scares them
    // food that has been eaten or reached the sand goes
    for (const p of [...food]) if (p.y > sandY + 4) food.splice(food.indexOf(p), 1);
    for (const c of [...foodLayer.children]) if (!food.some((p) => p.el === c)) c.remove();
    for (const p of food) { p.el!.setAttribute('cx', f(p.x)); p.el!.setAttribute('cy', f(p.y)); }
    for (const g of surge) g.el.setAttribute('transform', rot(g.amp * current(clock, g.x), g.x, g.y));
    for (const p of snow) {
      p.y += (1.2 + 2.6 * p.z) * dt;
      p.x += (0.5 + 5 * p.z * current(clock, p.x)) * dt;
      if (p.y > sandY + 14) { p.y = -2; p.x = Math.random() * W; }
      p.x = ((p.x % W) + W) % W;
      p.el.setAttribute('cx', f(p.x)); p.el.setAttribute('cy', f(p.y));
    }

    agents.forEach((a, i) => {
      const { el, flex, tails, bits } = parts[i];
      const [px, py, deg, sx, sy] = pose(a);
      el.setAttribute('transform', `translate(${f(px)} ${f(py)}) rotate(${f(deg)}) scale(${f(sx)} ${f(sy)})`);
      const w = Math.sin(a.phase);
      for (const { t, x } of tails) t.setAttribute('transform', rot(a.amp * w, x, 0));
      if (flex) {
        if (a.kind === 'fixed' && a.f.has('sway')) flex.setAttribute('transform', rot(5 * (0.65 * current(clock, a.x) + 0.35 * Math.sin(clock * 0.6 + a.flap)), 0, 0));
        else if (a.kind === 'ray' && a.mode === 'loop') flex.setAttribute('transform', `scale(1 ${f(Math.cos(a.loop * Math.PI * 2))})`);
        else if (a.kind === 'crawl' && a.f.has('hop') && a.f.has('hide')) flex.setAttribute('transform', `translate(0 ${f(6 * a.hide)}) scale(1 ${f(1 - 0.8 * a.hide)})`);
        else if (a.kind !== 'far' && a.kind !== 'fixed' && a.kind !== 'crawl' && a.kind !== 'jelly' && a.kind !== 'ray' && a.kind !== 'turtle') {
          // the body flexes against the tail (an S down a shark's length; a quick wiggle in a small fish)
          flex.setAttribute('transform', `skewY(${f(-a.amp * (a.kind === 'shark' || a.kind === 'giant' ? 0.12 : 0.2) * Math.sin(a.phase - 0.9))})`);
        }
      }
      for (const q of bits) {
        const r = partAttr(a, q, clock);
        if (r) q.el.setAttribute(r[0], r[1]);
      }
    });
  };
  raf = requestAnimationFrame(frame);
  return {
    stop() {
      cancelAnimationFrame(raf);
      foodLayer.remove();
    },
    feed(x, y) {
      for (let k = 0; k < 6; k++) {
        const el = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        el.setAttribute('r', '1.1');
        foodLayer.appendChild(el);
        food.push({ x: x + (Math.random() - 0.5) * 14, y: y + (Math.random() - 0.5) * 6, el });
      }
    },
    at(x, y) {
      let best: SVGGElement | null = null, bd = Infinity;
      agents.forEach((a, i) => {
        if (a.kind === 'far' || els[i].closest('.rf-night') && !svg.classList.contains('night')) return;
        const d = Math.hypot(a.x + a.ox * Math.sign(a.facing || 1) - x, a.y + a.oy - y);
        if (d < Math.max(a.rx, a.ry) + 4 && d < bd) { bd = d; best = els[i]; }
      });
      return best;
    },
  };
}
