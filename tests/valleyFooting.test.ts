// Nobody noses the ground while it swims, or fishes on dry land: every kind that is ready, through its visits, its stays and the scenes.
import { expect, it } from 'vitest';
import { MOUTH, type Stage } from '../src/valley/habits';
import type { Habit } from '../src/valley/habits';
import { homesFor } from '../src/valley/herd';
import { READY } from '../src/valley/ready';
import { SCENES } from '../src/valley/scenes';
import { height, VISITS, WATER } from '../src/valley/world';
import { valley } from './helpers/valleyLife';

/** Judged from what the act does and what it is called, not from what it says it needs, so one that was never marked is found too. */
function wants(h: Habit): 'land' | 'water' | undefined {
  if (/\b(ground|sand|ferns|roots|shoots|leaves|trail|scent|ostrich|cool down|as it walks|noses about)\b|snatches a mouthful/.test(h.name)) return 'land'; if (h.go) return /water for fish/.test(h.name) ? 'water' : undefined;
  const c: Stage = { side: 1, toward: 0, water: -1, v: 1, first: true }; let on: 'land' | 'water' | undefined = /\bwater\b/.test(h.name) ? 'water' : undefined;
  for (let t = 0; t < h.for; t += 0.1) { const a = h.act(t, c).mouth, b = h.act(t, { ...c, water: -3 }).mouth; if (a !== undefined) on = a === b ? 'land' : 'water'; } return on;
}

it('ground acts have dry ground under them and water acts have water, for every kind that is ready', () => {
  const h = valley(homesFor(() => 99)), wrong = new Set<string>(), went = new Set<number>(), needs = new Map<Habit, ReturnType<typeof wants>>(), EDGE = 0.05; let scene = 0, next = 30;
  expect(READY.map((r) => r.id).filter((k) => !h.members.some((m) => m.kind === k))).toEqual([]);
  for (let i = 0; h.time < 420; i++) {
    h.step(1 / 30); if (h.time > next) { next += 40; h.drama.want = SCENES[scene++ % SCENES.length].name; for (const m of h.members) if (m.route >= 0 && !m.doing.trip && VISITS.some((v) => v.route === m.route)) m.doing.tripped = -999; } // to the water again and again
    if (i % 6) continue;
    for (const m of h.members) {
      if (m.doing.trip) went.add(m.route); const n = m.doing.now?.habit, w = m.walker; if (!n) continue; if (!needs.has(n)) needs.set(n, wants(n)); const on = needs.get(n); if (!on) continue;
      const tip = MOUTH[m.kind]?.tip[0] ?? 2, body = height(w.x, w.z), mouth = height(w.x + Math.cos(w.h) * tip, w.z - Math.sin(w.h) * tip);
      if (on === 'land' ? Math.min(body, mouth) < WATER - EDGE || m.y < 0 : (m.y > 0 ? body : mouth) > WATER + EDGE) wrong.add(`${m.kind} ${n.name}`);
    }
  }
  expect([...wrong].sort()).toEqual([]); expect(went.size).toBe(VISITS.length); expect(h.drama.log.length).toBeGreaterThan(3);
}, 600_000);
