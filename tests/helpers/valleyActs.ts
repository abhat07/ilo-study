import joints from '../../art/valley/baryonyx/baryonyx-walk-joints.json';
import joints4 from '../../art/valley/triceratops/triceratops-walk-joints.json';
import { MOUTH, type Habit, type Stage } from '../../src/valley/habits';
import type { Act, Joint, Mover } from '../../src/valley/motion';
import { ROUTES, STANDINS, WATER } from '../../src/valley/world';
import { Walker } from '../../src/valley/walk';
import { Walker4 } from '../../src/valley/walk4';
import { NEW, OTHERS, soles, stander, walkerOf } from './valleyRoutes';

/** The mover of any finished kind. */
export const moverOf = (kind: string, seed: number): Mover => (kind in NEW ? walkerOf(kind as keyof typeof NEW, seed) : kind === 'baryonyx' ? new Walker(joints as Joint[], seed) : kind === 'triceratops' ? new Walker4(joints4 as Joint[], seed) : kind === 'tanystropheus' ? stander(seed) : OTHERS[kind].make(seed));
export const depth = (kind: string) => ROUTES.find((r) => r.kind === kind)?.y ?? 0;
/** Does one act from start to finish and a little beyond, and gives the worst of it: the biggest turn of any joint in a sixtieth of a second, the furthest a planted foot creeps, how far a leg falls short, how low any joint goes, and the lowest and highest the mouth gets. */
export function rehearse(kind: string, h: Habit, side = 1, seed = 3) {
  const w = moverOf(kind, seed), y = depth(kind), v = h.go ? STANDINS[kind].walk : 0, walks = !OTHERS[kind] && kind !== 'tanystropheus', creep = walks ? soles({ kind, walker: w }) : () => 0, out = { jolt: 0, joint: '', slide: 0, over: 0, low: 9, lowest: '', mouth: 9, top: -9, up: 0, back: 0 }; w.place(0, 0, 0);
  for (let i = 0; i < 240; i++) w.step(1 / 60, { speed: v, turn: 0 }); const c: Stage = { side, toward: 0.7 * side, water: WATER - y, v, first: true }; let was = w.q.map((q) => [...q]);
  for (let i = 1; i < (h.for + 2) * 60; i++) {
    const t = i / 60; c.v = w.speed; let act: Act | undefined = t < h.for ? h.act(t, c) : undefined; if (act?.mouth !== undefined) act = { ...MOUTH[kind], ...act }; w.step(1 / 60, { speed: v * (t < h.for && h.go ? h.go(t) : 1), turn: 0, act });
    w.q.forEach((q, k) => { const n = w.joints[k].name; if (n.startsWith('lid') || n.startsWith('eye')) return; const p = was[k], a = 2 * Math.acos(Math.min(1, Math.abs(q[0] * p[0] + q[1] * p[1] + q[2] * p[2] + q[3] * p[3]))); if (a > out.jolt) { out.jolt = a; out.joint = `${n} at ${t.toFixed(1)}`; } }); was = w.q.map((q) => [...q]);
    out.slide = Math.max(out.slide, creep()); out.over = Math.max(out.over, w.over); w.wp.forEach((p, k) => { const at = p[1] + w.air; if (at < out.low) { out.low = at; out.lowest = `${w.joints[k].name} at ${t.toFixed(1)}`; } });
    const m = w.reach(MOUTH[kind].tip)[1] + w.air; out.mouth = Math.min(out.mouth, m); out.top = Math.max(out.top, m); out.up = Math.max(out.up, w.air);
  }
  out.back = Math.max(...Object.values(w.act).map(Math.abs)); return out;
}

