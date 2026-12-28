import { expect, it } from 'vitest';
import { Herd, homesFor } from '../src/valley/herd';
import { add, rot, type V } from '../src/valley/motion';
import type { Walker } from '../src/valley/walk';
import { STEEP } from '../src/valley/world';
import { moverOf } from './helpers/valleyActs';
import { landing, NEW } from './helpers/valleyRoutes';

/** Rolling ground, as steep as a trail may be, so that every loop goes up, down and across. */
const A = 9 * STEEP, hill = (x: number, z: number) => A * (Math.sin(x / 12.8) + Math.sin(z / 12.8));
const kinds = ['baryonyx', 'triceratops', ...Object.keys(NEW)] as (keyof typeof NEW)[];
/** Walks one animal along its usual loop, over this land. Metres its planted soles sink, float and slide in one step, the furthest a leg fell short, and the steepest its body stood. */
function walk(kind: string, land: (x: number, z: number) => number, seconds = 60) {
  const h = new Herd(1, moverOf, homesFor((k) => (k === kind ? 1 : 0))), w = h.members[0].walker as Walker, toes = kind in NEW ? landing(kind as keyof typeof NEW) : kind === 'baryonyx' ? [['toe3aL'], ['toe3aR']] : [['toesL'], ['fingersL'], ['toesR'], ['fingersR']]; w.land = land;
  const out = { sink: 0, float: 0, slide: 0, short: 0, tip: 0 }, down = toes.map(() => undefined as V[] | undefined);
  for (let i = -240; i < seconds * 60; i++) {
    h.step(1 / 60); if (i < 0) continue; out.short = Math.max(out.short, w.over); out.tip = Math.max(out.tip, 1 - rot(w.lay, [0, 1, 0])[1]);
    w.feet.forEach((f, k) => {
      if (f.swing || h.members[0].doing.busy) { down[k] = undefined; return; }
      const now = toes[k].map((n): V => { const j = w.names[n], p = w.toWorld(rot(w.lay, add(w.wp[j], rot(w.wq[j], [0, -w.joints[j].pos[1], 0])))); return [p[0], p[1] + w.base, p[2]]; });
      const gap = now.map((p) => p[1] - land(p[0], p[2])); out.sink = Math.max(out.sink, -Math.min(...gap)); out.float = Math.max(out.float, Math.min(...gap)); // while the heel lifts, one toe at least stays down
      if (f.age > 0.3 && Math.max(...gap.map(Math.abs)) < 0.012) { down[k] ??= now; out.slide = Math.max(out.slide, ...now.map((p, t) => Math.hypot(p[0] - down[k]![t][0], p[2] - down[k]![t][2]))); }
    });
  }
  return out;
}
it.each(kinds)('%s on a slope: planted feet neither sink, float nor slide, and its legs reach', (kind) => {
  const flat = walk(kind, () => 0), s = walk(kind, hill); expect(s.tip).toBeGreaterThan(0.0005); // it did stand on a slope
  expect(s.sink).toBeLessThan(0.002); expect(s.float).toBeLessThan(flat.float + 0.012); expect(s.slide).toBeLessThan(flat.slide + 0.005); expect(s.short).toBeLessThan(flat.short + 0.025);
}, 120_000);
