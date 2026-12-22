import { rot, type Joint, type V } from '../../src/valley/motion';
import { Herd, astray } from '../../src/valley/herd';
import { height, plants, REACH, shore } from '../../src/valley/river';
import { Walker } from '../../src/valley/walk';
import { Walker4 } from '../../src/valley/walk4';
import joints from '../../art/valley/baryonyx/baryonyx-walk-joints.json';
import joints4 from '../../art/valley/triceratops/triceratops-walk-joints.json';

/** Snout or horn tip, tail tip and frill edges as modelled: the parts that reach past the joints. */
const TIPS: Record<string, V[]> = { baryonyx: [[3.75, 2.1, 0]], triceratops: [[4.75, 2.35, 0.35], [4.75, 2.35, -0.35], [2.7, 2.6, 0.85], [2.7, 2.6, -0.85]] };
/** The sole under each foot's toe joint, carried by the posed toes: how far it creeps over the ground during one planted step. */
const TOES = /^(toe3a|toes|fingers)[LR]$/;
function soles(m: { kind: string; walker: unknown }) {
  const w = m.walker as Walker, js = (m.kind === 'baryonyx' ? joints : joints4) as Joint[], ids = js.map((_, k) => k).filter((k) => TOES.test(js[k].name) && (m.kind !== 'baryonyx' || js[k].name.startsWith('toe3')));
  const at = (k: number): V => { const d = rot(w.wq[k], [0, -js[k].pos[1], 0]); return w.toWorld([w.wp[k][0] + d[0], w.wp[k][1] + d[1], w.wp[k][2] + d[2]]); };
  const foot = w.feet.map((f) => ids.reduce((a, b) => (Math.hypot(at(a)[0] - f.ball[0], at(a)[2] - f.ball[2]) < Math.hypot(at(b)[0] - f.ball[0], at(b)[2] - f.ball[2]) ? a : b))), last: (V | undefined)[] = foot.map(() => undefined), run = foot.map(() => 0);
  return () => { let worst = 0; w.feet.forEach((f, i) => { if (f.swing) { last[i] = undefined; run[i] = 0; return; } const p = at(foot[i]), q = last[i]; if (q && p[1] < 0.012 && q[1] < 0.012) run[i] += Math.hypot(p[0] - q[0], p[2] - q[2]); last[i] = p; worst = Math.max(worst, run[i]); }); return worst; };
}
/** Walk the herd and give the tightest clearances seen, in metres, measured from every joint and tip of each animal, not its middle. */
export function walkabout(count: number, seconds: number) {
  const herd = new Herd(count, (kind, seed) => (kind === 'baryonyx' ? new Walker(joints as Joint[], seed) : new Walker4(joints4 as Joint[], seed)));
  const worst = { water: Infinity, plant: Infinity, animal: Infinity, uneven: 0, reach: 0, stray: 0, slide: 0, walked: Infinity, where: {} as Record<string, string> }, green = plants(), far = herd.members.map(() => 0), creep = herd.members.map(soles);
  const less = (k: 'water' | 'plant' | 'animal', v: number, text: string) => { if (v < worst[k]) { worst[k] = v; worst.where[k] = text; } };
  for (let n = 0; n < seconds * 60; n++) {
    const was = herd.members.map((m) => [m.walker.x, m.walker.z]); herd.step(1 / 60);
    herd.members.forEach((m, i) => { far[i] += Math.hypot(m.walker.x - was[i][0], m.walker.z - was[i][1]); worst.reach = Math.max(worst.reach, (m.walker as Walker).over); const s = creep[i](); if (s > worst.slide) { worst.slide = s; worst.where.slide = `${m.kind} ${i} ${m.mood} at ${n / 60 | 0} s`; } });
    if (n % 30) continue;
    const seen = herd.members.map((m) => {
      const w = m.walker as Walker, js = (m.kind === 'baryonyx' ? joints : joints4) as Joint[], head = js.findIndex((j) => j.name === 'head');
      const pts = js.map((_, k) => w.toWorld(w.wp[k])); for (const t of TIPS[m.kind]) { const p = js[head].pos, d = rot(w.wq[head], [t[0] - p[0], t[1] - p[1], t[2] - p[2]]); pts.push(w.toWorld([w.wp[head][0] + d[0], w.wp[head][1] + d[1], w.wp[head][2] + d[2]])); }
      return pts;
    });
    seen.forEach((pts, i) => {
      const m = herd.members[i], name = `${m.kind} ${i}`, near = green.filter((g) => Math.abs(g.x - m.walker.x) < 13 && Math.abs(g.z - m.walker.z) < 13), wet = shore(m.walker.x, m.walker.z), bank = !wet.inner || wet.d < 22; worst.stray = Math.max(worst.stray, astray(m)); // nothing reaches 7 m from its hips
      for (const p of pts) {
        const low = p[1] < 0.3; if (bank || low) { const s = shore(p[0], p[2]); less('water', s.inner ? s.d : -1, name); if (low) worst.uneven = Math.max(worst.uneven, Math.abs(height(p[0], p[2], s))); }
        for (const g of near) { const dx = g.x - p[0], dz = g.z - p[2]; if (Math.abs(dx) < 6 && Math.abs(dz) < 6) less('plant', Math.hypot(dx, dz) - REACH[g.kind] * g.size, `${name} and ${g.kind} at ${g.x.toFixed(0)}, ${g.z.toFixed(0)}`); }
      }
      for (let k = i + 1; k < seen.length; k++) if (Math.hypot(m.walker.x - herd.members[k].walker.x, m.walker.z - herd.members[k].walker.z) < 14) for (const a of pts) for (const b of seen[k]) less('animal', Math.hypot(a[0] - b[0], a[2] - b[2]), `${name} and ${herd.members[k].kind} ${k}`);
    });
  }
  herd.members.forEach((m, i) => { if (m.route >= 0) worst.walked = Math.min(worst.walked, far[i]); });
  return worst;
}
