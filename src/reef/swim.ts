/**
 * Swimming: every fish in the tank steers itself, frame by frame (no fixed loops).
 *  - wanders on smooth random curves, mostly level, turning away from the walls, surface and sand
 *  - keeps a little space from other fish; fish of a school also match their neighbours' heading and stay together,
 *    so shoals drift, split and rejoin
 *  - now and then darts (a quick burst, then a glide with the tail still), or swims down to the reef and hovers there
 *  - darts away when the cursor moves fast near it
 *  - turns round in a short curve (squashes edge-on mid-turn), tilts nose-up or down as it climbs or dives, and beats
 *    its tail faster the faster it swims, with the body flexing a little against the tail
 * The tank marks each swimmer with data-* attributes (see Reef.tsx); this writes their transforms directly, so
 * Preact doesn't re-render 60 times a second. Paused when the reef is set to keep still.
 */

type Kind = 'fish' | 'school' | 'big' | 'far';
type Mode = 'cruise' | 'dart' | 'glide' | 'visit' | 'hover';

export interface Agent {
  kind: Kind; group: string;
  x: number; y: number; vx: number; vy: number;
  s: number; cruise: number;
  x0: number; x1: number; y0: number; y1: number;
  wander: number; facing: number; pitch: number;
  phase: number; amp: number;
  mode: Mode; t: number; next: number; tx: number; ty: number;
}

export interface Cursor { x: number; y: number; speed: number }

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const angleDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export function makeAgent(kind: Kind, group: string, x: number, y: number, s: number, cruise: number, y0: number, y1: number, W: number, rand = Math.random): Agent {
  const dir = rand() < 0.5 ? 0 : Math.PI;
  const out = kind === 'big' ? 50 : 14; // big ones may swim partly out of view
  return {
    kind, group, x, y, vx: Math.cos(dir) * cruise, vy: 0, s, cruise,
    x0: -out + 10 * s, x1: W + out - 10 * s, y0, y1,
    wander: dir, facing: Math.cos(dir) > 0 ? 1 : -1, pitch: 0, phase: rand() * 6, amp: 8,
    mode: 'cruise', t: 0, next: 4 + rand() * 14, tx: 0, ty: 0,
  };
}

/** Move every agent on by dt seconds. `visitY` is the height of the reef top (where fish go to hover). */
export function step(agents: Agent[], dt: number, cursor: Cursor | null, visitY: number, rand = Math.random): void {
  for (const a of agents) {
    let ax = 0, ay = 0;
    const sp = Math.hypot(a.vx, a.vy);
    a.t -= dt;

    // what this fish is doing
    if (a.mode === 'cruise' && (a.next -= dt) <= 0) {
      a.next = 6 + rand() * 14;
      if (a.kind === 'fish' && rand() < 0.45) {
        a.mode = 'visit';
        a.tx = clamp(a.x + (rand() - 0.5) * 160, a.x0 + 30, a.x1 - 30);
        a.ty = clamp(visitY - rand() * 25, a.y0, a.y1);
      } else if (a.kind === 'fish' || a.kind === 'school') {
        a.mode = 'dart';
        a.t = 0.3 + rand() * 0.2;
        a.wander += (rand() - 0.5) * 1.2;
      }
    }
    if (cursor && a.kind !== 'far' && cursor.speed > 120) {
      const dx = a.x - cursor.x, dy = a.y - cursor.y, d = Math.hypot(dx, dy);
      if (d < 70 && a.mode !== 'dart') {
        a.mode = 'dart';
        a.t = 0.45;
        a.wander = Math.atan2(dy * 0.6, dx);
      }
    }
    if (a.mode === 'dart' && a.t <= 0) { a.mode = 'glide'; a.t = 1 + rand() * 1.2; }
    if (a.mode === 'glide' && (a.t <= 0 || sp < a.cruise * 0.55)) a.mode = 'cruise';
    if (a.mode === 'hover' && a.t <= 0) { a.mode = 'cruise'; a.wander = rand() < 0.5 ? -0.5 : Math.PI + 0.5; }

    // the push this fish gives itself
    if (a.mode === 'visit') {
      const dx = a.tx - a.x, dy = a.ty - a.y, d = Math.hypot(dx, dy);
      const want = a.cruise * 0.9 * Math.min(1, d / 30);
      ax += ((dx / (d || 1)) * want - a.vx) * 1.2;
      ay += ((dy / (d || 1)) * want - a.vy) * 1.2;
      if (d < 5) { a.mode = 'hover'; a.t = 2.5 + rand() * 4; }
    } else if (a.mode === 'hover') {
      ax += -a.vx * 2;
      ay += -a.vy * 2 + Math.sin(a.phase * 0.3) * 1.5;
    } else if (a.mode === 'glide') {
      ax += -a.vx * 0.7;
      ay += -a.vy * 0.9;
    } else {
      a.wander += (rand() - 0.5) * 2.4 * dt;
      // keep the heading mostly level: fish cruise sideways, not straight up or down
      const level = Math.cos(a.wander) >= 0 ? 0 : Math.PI;
      a.wander += angleDiff(level, a.wander) * 0.25 * dt;
      const want = a.cruise * (a.mode === 'dart' ? 3.6 : 1);
      ax += (Math.cos(a.wander) * want - a.vx) * (a.mode === 'dart' ? 4 : 0.9);
      ay += (Math.sin(a.wander) * want * 0.4 - a.vy) * (a.mode === 'dart' ? 4 : 0.9);
    }

    // walls, surface and sand: a soft push back, stronger the further in
    const mx = 34, my = 14;
    if (a.x < a.x0 + mx) ax += (a.x0 + mx - a.x) * 2.2;
    if (a.x > a.x1 - mx) ax -= (a.x - (a.x1 - mx)) * 2.2;
    if (a.y < a.y0 + my) ay += (a.y0 + my - a.y) * 3;
    if (a.y > a.y1 - my) ay -= (a.y - (a.y1 - my)) * 3;

    // personal space, and schooling with fish of the same kind
    let n = 0, avx = 0, avy = 0, cx = 0, cy = 0;
    for (const b of agents) {
      if (b === a || (b.kind === 'far') !== (a.kind === 'far')) continue;
      const dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy) || 0.01;
      const R = 9 * (a.s + b.s);
      if (d < R) { const push = ((R - d) / R) * 45; ax += (dx / d) * push; ay += (dy / d) * push; }
      if (a.kind === 'school' && b.group === a.group && d < 50) { n++; avx += b.vx; avy += b.vy; cx += b.x; cy += b.y; }
    }
    if (n && a.mode !== 'dart') {
      ax += (avx / n - a.vx) * 0.9 + (cx / n - a.x) * 0.35;
      ay += (avy / n - a.vy) * 0.9 + (cy / n - a.y) * 0.35;
    }

    a.vx += ax * dt;
    a.vy += ay * dt;
    const max = a.cruise * (a.mode === 'dart' ? 4 : 1.8);
    const v = Math.hypot(a.vx, a.vy);
    if (v > max) { a.vx *= max / v; a.vy *= max / v; }
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    // wander follows where the fish is actually going (after walls and neighbours have had their say)
    if (a.mode === 'cruise' && v > 1) a.wander += angleDiff(Math.atan2(a.vy, a.vx), a.wander) * Math.min(1, dt * 1.5);

    // turning round, tilt, tail
    const face = a.vx > 0.6 ? 1 : a.vx < -0.6 ? -1 : Math.sign(a.facing) || 1;
    if (a.mode !== 'hover') a.facing += (face - a.facing) * Math.min(1, dt * 4.5);
    a.pitch += (clamp(Math.atan2(a.vy, Math.abs(a.vx) + 2), -0.5, 0.5) - a.pitch) * Math.min(1, dt * 4);
    const effort = a.mode === 'glide' ? 0.08 : a.mode === 'hover' ? 0.35 : clamp(v / a.cruise, 0.35, 2.2);
    a.phase += dt * Math.PI * 2 * (0.9 + 1.7 * effort);
    a.amp += (effort * 13 - a.amp) * Math.min(1, dt * 3);
  }
}

const f = (n: number) => n.toFixed(2);

/** Start the tank's fish swimming. Returns a function that stops them. */
export function startSwim(svg: SVGSVGElement, W: number, sandY: number): () => void {
  const els = [...svg.querySelectorAll<SVGGElement>('[data-swim]')];
  const parts = els.map((el) => {
    const tail = el.querySelector<SVGGElement>('.rf-tail');
    return { el, flex: el.querySelector<SVGGElement>('.rf-flex'), tail, tailX: Number(tail?.dataset.x ?? 0) };
  });
  const num = (el: SVGGElement, k: string) => Number(el.dataset[k]);
  const agents = els.map((el) => makeAgent(el.dataset.swim as Kind, el.dataset.group ?? '', num(el, 'x'), num(el, 'y'), num(el, 's'), num(el, 'v'), num(el, 'y0'), num(el, 'y1'), W));

  // a school sets off together
  const lead = new Map<string, Agent>();
  for (const a of agents) {
    if (a.kind !== 'school') continue;
    const l = lead.get(a.group);
    if (!l) lead.set(a.group, a);
    else Object.assign(a, { vx: l.vx, wander: l.wander, facing: l.facing });
  }

  let cursor: Cursor | null = null;
  let last = { x: 0, y: 0, at: 0 };
  const onMove = (e: PointerEvent) => {
    const m = svg.getScreenCTM();
    if (!m) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    const now = performance.now();
    const dt = Math.max(0.008, (now - last.at) / 1000);
    const speed = last.at ? Math.hypot(p.x - last.x, p.y - last.y) / dt : 0;
    cursor = { x: p.x, y: p.y, speed: cursor ? cursor.speed * 0.5 + speed * 0.5 : speed };
    last = { x: p.x, y: p.y, at: now };
  };
  const onLeave = () => { cursor = null; last.at = 0; };
  svg.addEventListener('pointermove', onMove);
  svg.addEventListener('pointerleave', onLeave);

  let raf = 0, prev = performance.now();
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - prev) / 1000);
    prev = now;
    if (document.documentElement.classList.contains('reef-still')) return;
    step(agents, dt, cursor, sandY - 22);
    if (cursor) cursor.speed *= 0.9; // a still cursor stops scaring them
    agents.forEach((a, i) => {
      const { el, flex, tail, tailX } = parts[i];
      const fs = Math.sign(a.facing) * Math.max(0.12, Math.abs(a.facing));
      const bob = a.mode === 'hover' ? Math.sin(a.phase * 0.35) * 0.8 : 0;
      el.setAttribute('transform', `translate(${f(a.x)} ${f(a.y + bob)}) rotate(${f((a.pitch * a.facing * 180) / Math.PI)}) scale(${f(fs * a.s)} ${f(a.s)})`);
      const w = Math.sin(a.phase);
      if (tail) tail.setAttribute('transform', `rotate(${f(a.amp * w)} ${f(tailX)} 0)`);
      if (flex && a.kind !== 'far') flex.setAttribute('transform', `skewY(${f(-a.amp * 0.2 * Math.sin(a.phase - 0.9))})`);
    });
  };
  raf = requestAnimationFrame(frame);
  return () => {
    cancelAnimationFrame(raf);
    svg.removeEventListener('pointermove', onMove);
    svg.removeEventListener('pointerleave', onLeave);
  };
}
