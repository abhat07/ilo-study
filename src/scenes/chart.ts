/** Simple graphs in the same soft 3D look. Relative heights only: any number shown comes from the step's own words. */
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { clamp, ease, type Family, matte, shadow, Strand, V, type V3 } from './kit';

const W = 92, H = 50, X0 = -W / 2, Y0 = -26;
export function chart(names: Record<string, string>): Family {
  const G = new T.Group(), where = new Map<string, V3>(), COL = ['#4b8fd0', '#cf8248', '#4fa088', '#8b77cf'], grey = matte('#a49d90');
  const add = <M extends T.Object3D>(m: M) => { G.add(m); return m; }, box = (w: number, h: number, m: T.Material) => add(shadow(new T.Mesh(new RoundedBoxGeometry(w, h, 7, 4, 0.9), m)));
  const axis = add(new Strand(grey, 0.5)); axis.set([[V(X0, Y0 + H + 4), V(X0, Y0 + H / 2), V(X0, Y0)], [V(X0, Y0), V(0, Y0), V(X0 + W, Y0)]]);
  const count = Math.max(1, ['a', 'b', 'c', 'd'].filter((k) => names[k]).length), bars = COL.map((c) => box(13, 1, matte(c)));
  const cols = [...Array(41).keys()].map(() => add(shadow(new T.Mesh(new T.BoxGeometry(1, 1, 7), matte(COL[0]))))), hot = matte('#e8542f'), blue = matte(COL[0]);
  const l1 = add(new Strand(matte(COL[0]), 1.1)), l2 = add(new Strand(matte(COL[1]), 1.1)), curve = add(new Strand(matte(COL[2]), 1.2)), dash = add(new Strand(matte('#d9632f'), 0.35));
  const TR = ['#4d9b5e', '#cf5b52', '#dcab2f', '#3a93a0'].map((c) => add(new Strand(matte(c), 0.75))), CALL = [0, 2, 1, 3, 3, 0, 1, 2, 0, 3, 1, 2];
  return {
    G, fit: [58, 40], bad: (id) => id === 'tail' || id === 'threshold', anchor: (id) => where.get(id) ?? null,
    draw(v) {
      where.clear(); const g = ease(v.grow), K = (k: string) => v[`kind.${k}`] > 0.5;
      where.set('x', V(X0 + W * 0.93, Y0)); where.set('y', V(X0, Y0 + H * 0.96));
      bars.forEach((b, k) => { const key = 'abcd'[k], h = Math.max(0.6, v[key] * H * g), x = X0 + W * (k + 0.5) / count; b.visible = K('bars') && k < count; b.scale.y = h; b.position.set(x, Y0 + h / 2 + 0.5, 0); if (b.visible) where.set(key, V(x, Y0 + h, 3)); });
      const sd = 0.09 + 0.13 * v.spread, mu = 0.42 + 0.2 * v.shift, bell = (u: number) => Math.exp(-((u - mu) ** 2) / (2 * sd * sd)) * Math.min(1, 0.14 / sd), cls = 1 + 5 * Math.round(v.steps);
      cols.forEach((c, k) => { const n = v.steps > 0.5 ? 9 : 41, u = (k + 0.5) / n, on = K('bell') && k < n; c.visible = on; if (!on) return; const h = Math.max(0.4, bell(u) * H * 0.95 * clamp(g * 1.8 - u * 0.8)); c.scale.set((W / n) * (cls > 1 ? 0.8 : 1.02), h, 1); c.position.set(X0 + W * u, Y0 + h / 2 + 0.4, 0); c.material = v.tail > 0.5 && u > mu + 1.1 * sd ? hot : blue; });
      if (K('bell') && g > 0.5) { where.set('top', V(X0 + W * mu, Y0 + bell(mu) * H * 0.95)); if (v.tail > 0.5) where.set('tail', V(X0 + W * (mu + 1.7 * sd), Y0 + 3, 4)); }
      const line = (p: number, q: number) => { const e = Math.max(0.02, g); return [0, 0.5, 1].map((u) => V(X0 + 8 + (W - 16) * u * e, Y0 + 3 + H * 0.88 * (p + (q - p) * u * e))); };
      l1.set(K('lines') ? [line(v.a, v.b)] : []); l2.set(K('lines') ? [line(v.c, v.d).map((p) => p.add(V(0, 0, 1)))] : []);
      if (K('lines') && g > 0.7) { where.set('line1', line(v.a, v.b)[2]); where.set('line2', line(v.c, v.d)[2]); }
      TR.forEach((s, b) => s.set(K('trace') ? [[...Array(121).keys()].filter((k) => k / 120 <= Math.max(0.05, g)).map((k) => { const u = k / 120; return V(X0 + 2 + (W - 4) * u, Y0 + 2 + H * 0.8 * CALL.reduce((h, c, i) => h + (c === b ? Math.exp(-((u - (i + 0.5) / 12) ** 2) / 0.0007) * (0.75 + 0.25 * Math.sin(i * 3)) : 0), 0), b); })] : [])); if (K('trace') && g > 0.7) where.set('top', V(X0 + 2 + (W - 4) * 5.5 / 12, Y0 + 2 + H * 0.7, 3));
      const f = K('curve') ? (u: number) => u ** 3 * 0.95 : (u: number) => 0.08 + 0.06 * Math.sin(u * 21) + 0.8 * Math.exp(-((u - 0.6) ** 2) / 0.006);
      const on = K('curve') || K('peak'), pts = [...Array(61).keys()].filter((k) => k / 60 <= Math.max(0.05, g)).map((k) => V(X0 + 2 + (W - 4) * k / 60, Y0 + 2 + H * f(k / 60))); curve.set(on ? [pts] : []); dash.set(K('peak') ? [...Array(15).keys()].map((k) => [V(X0 + W * k / 15, Y0 + H * 0.5), V(X0 + W * (k + 0.55) / 15, Y0 + H * 0.5)]) : []);
      if (K('peak')) { where.set('threshold', V(X0 + W * 0.12, Y0 + H * 0.5)); if (g > 0.7) where.set('peak', V(X0 + 2 + (W - 4) * 0.6, Y0 + 2 + H * f(0.6))); } if (K('curve') && g > 0.7) where.set('top', pts[pts.length - 1]);
    },
  };
}
