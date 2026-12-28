// Every animal lives where its kind would have lived. A new one fails here until LIFE says where that is and its place on the map agrees.
import { expect, it } from 'vitest';
import { homesFor } from '../src/valley/herd';
import { LIFE, type Ground } from '../src/valley/life';
import { height, LAGOON, on, PLACES, RIVER, ROUTES, sea, VISITS, WATER, WAYS, type P } from '../src/valley/world';
import { valley } from './helpers/valleyLife';

const near = (chain: [number, number, number][], [x, z]: P) => Math.min(...chain.map(([a, b, r]) => Math.hypot(a - x, b - z) - r));
/** Does its way to the water end in, or lead through, the water this measures? */
const visits = (route: number | undefined, wet: (p: P) => boolean) => VISITS.some((v, i) => v.route === route && WAYS[i].out.some((p) => height(...p) < WATER && wet(p)));
const inland = (p: P) => p[0] < 500, riverside = (p: P) => near(RIVER, p) < 80 && inland(p);
const FITS: Record<Ground, (p: P, place: (typeof PLACES)[number], y: number) => boolean> = {
  forest: (p) => p[0] < -200, plain: (p) => (p[0] > 200 && p[0] < 440) || (p[0] <= 200 && p[1] > 75), // no beach, and no wooded bend, but the open ground along the south too
  river: riverside, lagoon: (p) => near(LAGOON, p) < 6,
  beach: (p, place) => sea(...p) > 0 && sea(...p) < 30 && p[0] > 540 && visits(place.route, (q) => sea(...q) < -5),
  sea: (p, _, y) => y < 0 && sea(...p) < 0, sky: (p, _, y) => y > 0 && p[0] > 500,
};
it('every place on the map suits the kind that lives there', () => {
  const wrong = PLACES.filter((place) => { const p: P = typeof place.at === 'number' ? on(ROUTES[place.route!], place.at) : [place.at[0], place.at[1]]; return !FITS[LIFE[place.kind].home[0]](p, place, place.y ?? ROUTES[place.route ?? -1]?.y ?? 0); }).map((p) => `${p.kind} does not live in the ${LIFE[p.kind].home[0]}`);
  expect(wrong).toEqual([]); for (const [kind, l] of Object.entries(LIFE)) expect(l.home[1].length, `${kind}: say what its fossils tell of where it lived`).toBeGreaterThan(8);
});
it('those that fish or swim in a river can get to it', () => { for (const k of ['baryonyx', 'spinosaurus', 'sarcosuchus']) expect(PLACES.some((p) => p.kind === k && visits(p.route, riverside)), k).toBe(true); });

it('two Archelon take turns: nearly always one at sea and one on the sand, from the start; one alone goes in and out too', () => {
  for (const n of [2, 1]) {
    const h = valley(homesFor((k) => (k === 'archelon' ? n : 0))), out = [0, 0, 0], went = h.members.map(() => 0); let was = h.members.map((m) => !!m.doing.trip), close = 99;
    if (n === 2) expect(was).toEqual([false, true]);
    while (h.time < 2400) { for (let i = 0; i < 20; i++) h.step(1 / 40); out[h.members.filter((m) => height(m.walker.x, m.walker.z) < WATER).length]++; const now = h.members.map((m) => !!m.doing.trip); now.forEach((t, i) => { if (t && !was[i]) went[i]++; }); was = now; if (n === 2) close = Math.min(close, Math.hypot(h.members[0].walker.x - h.members[1].walker.x, h.members[0].walker.z - h.members[1].walker.z)); }
    const all = out[0] + out[1] + out[2]; console.info(n, out.map((o) => +(o / all).toFixed(2)), went, close.toFixed(1)); expect(Math.min(...went)).toBeGreaterThan(1); expect(out[1] / all).toBeGreaterThan(n === 2 ? 0.7 : 0.25); expect(close).toBeGreaterThan(6);
  }
}, 600_000);
