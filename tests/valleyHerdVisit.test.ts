// The last of a herd goes to the water alone, and must find its own place again: the way back ends in the middle of the path, not in its lane.
import { expect, it } from 'vitest';
import { numbered } from '../src/valley/herd';
import { ROUTES, VISITS } from '../src/valley/world';
import { valley } from './helpers/valleyLife';

const herds = VISITS.flatMap((v) => { const all = numbered().filter((p) => p.route === v.route && p.lane !== undefined); return all.map((_, i) => ({ v, homes: all.slice(0, i + 1), kind: ROUTES[v.route].kind })); });
it.each(herds.map((h) => [h.homes.length, h.kind, h] as const))('a herd of %i %s walks on after the last one has been to the water', (_, __, { v, homes }) => {
  const h = valley(homes); h.green = undefined; const last = h.members[homes.length - 1], until = (ok: () => boolean, seconds: number) => { const end = h.time + seconds; while (!ok() && h.time < end) h.step(1 / 60); return ok(); };
  expect(until(() => !!last.doing.trip, 600)).toBe(true); expect(until(() => !last.doing.trip, 200)).toBe(true);
  expect(until(() => last.s > v.to + 10, 100)).toBe(true);
}, 600_000);
