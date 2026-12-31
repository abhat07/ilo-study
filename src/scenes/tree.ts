/** A tree of species, genes or copies, time running left to right; optionally a second one mirrored. */
import * as T from 'three';
import { clamp, ease, type Family, matte, shadow, Strand, V, type V3 } from './kit';

type Branch = { x0: number; x1: number; y0: number; y: number; id: string };
const TIPS = [27, 16, 3, -10, -23], B: Branch[] = [{ x0: 0, x1: 0.12, y0: 4, y: 4, id: 'root' }, { x0: 0.12, x1: 0.42, y0: 4, y: 15, id: 'u' }, { x0: 0.12, x1: 0.55, y0: 4, y: -16.5, id: 'd' }, { x0: 0.42, x1: 0.68, y0: 15, y: 21.5, id: 'uu' }, { x0: 0.42, x1: 1, y0: 15, y: TIPS[2], id: 't2' }, { x0: 0.68, x1: 1, y0: 21.5, y: TIPS[0], id: 't0' }, { x0: 0.68, x1: 1, y0: 21.5, y: TIPS[1], id: 't1' }, { x0: 0.55, x1: 1, y0: -16.5, y: TIPS[3], id: 't3' }, { x0: 0.55, x1: 1, y0: -16.5, y: TIPS[4], id: 't4' }], GROUP = ['uu', 't0', 't1'];
export function tree(): Family {
  const G = new T.Group(), where = new Map<string, V3>(), wood = matte('#a08c72'), green = matte('#4fa088'), blue = matte('#4b8fd0'), red = matte('#d9632f'), ball = new T.SphereGeometry(1, 24, 16), add = <M extends T.Object3D>(m: M) => { G.add(m); return m; };
  const side = (m: T.Material) => ({ s: B.map(() => add(new Strand(m, 1.15))), tips: TIPS.map(() => add(shadow(new T.Mesh(ball, m)))) }), one = side(wood), two = side(blue), marks = B.flatMap((b) => [...Array(9).keys()].map((k) => ({ b, k, m: add(shadow(new T.Mesh(ball, red))) }))), ring = add(shadow(new T.Mesh(ball, matte('#e0b03c')))), start = add(shadow(new T.Mesh(ball, wood))), back = add(shadow(new T.Mesh(ball, matte('#e0b03c')))), axis = add(new Strand(matte('#a49d90'), 0.4));
  const spare = side(green);
  return {
    G, fit: [62, 47], bad: (id) => id === 'change' || id === 'fast', anchor: (id) => where.get(id) ?? null,
    draw(v, t) {
      where.clear(); const h = ease(v.host), W = 96 - 52 * h, X = (u: number) => -48 + W * u, now = ease(v.grow), lost = v.lost > 0.5;
      const pts = (b: Branch, to: number, flip: boolean) => { const x1 = Math.min(b.x1, to); if (x1 <= b.x0 + 0.004) return []; const f = (u: number) => V(flip ? -X(u) : X(u), 0, 0), bend = Math.min(b.x0 + 0.045, x1), k = clamp((x1 - b.x0) / 0.045); return [f(b.x0).setY(b.y0), f(b.x0 + 0.012).setY(b.y0 + (b.y - b.y0) * 0.5 * k), f(bend).setY(b.y0 + (b.y - b.y0) * k), f((bend + x1) / 2).setY(b.y0 + (b.y - b.y0) * k), f(x1).setY(b.y0 + (b.y - b.y0) * k)]; };
      const end = (b: Branch) => (b.id === 't3' ? Math.min(now, 1 - 0.2 * ease(v.lost)) : now);
      B.forEach((b, i) => { const grp = GROUP.includes(b.id) && v.group > 0.5, p = pts(b, end(b), false); one.s[i].set(p.length && !grp ? [p] : []); spare.s[i].set(p.length && grp ? [p] : []); const q = h > 0.5 ? pts(b, end(b), true) : []; two.s[i].set(q.length ? [q] : []); });
      TIPS.forEach((y, k) => { const on = clamp((now - 0.94) * 17) * (k === 3 && lost ? 0 : 1), grp = k < 2 && v.group > 0.5; for (const [s, x] of [[one, X(1)], [spare, X(1)], [two, -X(1)]] as const) { const m = s.tips[k]; m.visible = on > 0.02 && (s === two ? h > 0.5 : (s === spare) === grp); m.scale.setScalar(2.6 * Math.max(0.001, on)); m.position.set(x, y, 0); } });
      if (now > 0.95) { where.set('tips', V(X(1), TIPS[4], 0)); if (v.group > 0.5) where.set('group', V(X(1), TIPS[0], 0)); if (h > 0.5) where.set('host', V(-X(1), TIPS[0], 0)); } if (lost && now > 0.8) where.set('lost', V(X(0.8), TIPS[3], 0));
      start.scale.setScalar(2.4); start.position.set(X(0), 4, 0); where.set('root', V(X(0), 4, 0)); const sp = ease(v.split) * clamp((now - 0.1) * 20); ring.visible = sp > 0.02; ring.scale.setScalar(Math.max(0.001, 2.9 * sp)); ring.position.set(X(0.12), 4, 0); if (sp > 0.5) where.set('split', ring.position);
      marks.forEach(({ b, k, m }) => { const fast = b.id === 't2' && v.fast > 0.3, gap = fast ? 0.058 : 0.13, u = b.x0 + 0.075 + k * gap, on = clamp(Math.max(v.changes, fast ? v.fast : 0) * 1.5 - u * 0.5) * (u < Math.min(b.x1 - 0.03, end(b)) && h < 0.5 ? 1 : 0); m.visible = on > 0.02; m.scale.setScalar(1.75 * Math.max(0.001, on)); m.position.set(X(u), b.y, 0.5); if (on > 0.5) { if (fast && k === 4) where.set('fast', m.position); else if (b.id === 'd' && k === 1) where.set('change', m.position); } });
      const bk = v.back; back.visible = bk > 0.02 && h < 0.5; if (back.visible) { const u = 1 - (0.5 + 0.5 * Math.sin(t * 0.9 - 1.57)) * bk, b = u > 0.68 ? B[5] : u > 0.42 ? B[3] : u > 0.12 ? B[1] : B[0]; back.scale.setScalar(2.3); back.position.set(X(u), b.y, 3); }
      axis.set(h > 0.5 ? [] : [[V(X(0), -33), V(0, -33), V(X(1), -33)], [V(X(1) - 3, -31), V(X(1), -33), V(X(1) - 3, -35)]]); if (h < 0.5) where.set('time', V(X(0.5), -33, 0));
    },
  };
}
