/** A gene with its exons and introns, the mature RNAs spliced from it, and sequencing reads placed back on it. */
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { clamp, ease, type Family, matte, shadow, Strand, V, type V3 } from './kit';

const X = [-41, -14, 13, 40], W = [17, 13, 13, 17], TOP = 20, HUE = ['#6f9ccc', '#d98a4e', '#8b77cf', '#4fa088'];
/** which exons an RNA keeps, as [exon, share kept] */
const FORMS: Record<string, [number, number][]> = { 'all exons': [[0, 1], [1, 1], [2, 1], [3, 1]], 'skips exon 2': [[0, 1], [2, 1], [3, 1]], 'skips exon 3': [[0, 1], [1, 1], [3, 1]], 'shorter exon 2': [[0, 1], [1, 0.5], [2, 1], [3, 1]] };
export function splice(): Family {
  const G = new T.Group(), where = new Map<string, V3>(), add = <M extends T.Object3D>(m: M) => { G.add(m); return m; }, M = HUE.map((c) => matte(c)), geo = new RoundedBoxGeometry(1, 7.4, 7.4, 4, 0.48), bar = (m: T.Material) => add(shadow(new T.Mesh(geo, m)));
  const introns = add(new Strand(matte('#b8b0a2'), 0.9)), rows = [0, 1].map(() => X.map((_, k) => bar(M[k]))), ring = X.map((_, k) => add(shadow(new T.Mesh(new T.TorusGeometry(11, 2.6, 18, 40, Math.PI * 0.98), M[k]))));
  X.forEach((x, k) => { const m = bar(M[k]); m.position.set(x, TOP, 0); m.scale.x = W[k]; });
  const readM = [matte('#c9a24a'), matte('#dcc07a')], readG = new RoundedBoxGeometry(1, 2.5, 2.5, 3, 0.45), link = add(new Strand(matte('#a08342'), 0.28));
  const reads = ([[-45, 0], [-39, 1], [-36, 2], [-15, 2], [-12, 0], [14, 1], [12, 3], [37, 0], [43, 1], [41, 3]] as [number, number][]).map(([x, row], k) => { const m = add(shadow(new T.Mesh(readG, readM[k % 2]))); return { m, x, row }; }), split = ([[0, 3], [1, 1], [2, 2]] as [number, number][]).map(([k, row]) => ({ k, row, a: add(shadow(new T.Mesh(readG, M[0]))), b: add(shadow(new T.Mesh(readG, M[0]))) }));
  return {
    G, fit: [58, 36], bad: () => false, anchor: (id) => where.get(id) ?? null,
    draw(v, t) {
      where.clear(); introns.set([0, 1, 2].map((k) => { const a = X[k] + W[k] / 2, b = X[k + 1] - W[k + 1] / 2; return [V(a, TOP), V((a + b) / 2, TOP), V(b, TOP)]; }));
      where.set('exon', V(X[0], TOP + 3.7, 3)); where.set('exon2', V(X[1], TOP + 3.7, 3)); where.set('exon3', V(X[2], TOP + 3.7, 3)); where.set('intron', V(26.5, TOP, 1));
      (['first', 'second'] as const).forEach((key, q) => {
        const name = Object.keys(FORMS).find((f) => v[`${key}.${f}`] > 0.5), on = name ? ease(v[`${key}.${name}`]) : 0, form = name ? FORMS[name] : [], tot = form.reduce((s, [k, p]) => s + W[k] * p + 0.4, 0), y = q ? -18 : -3; let x = -tot / 2;
        rows[q].forEach((m, k) => { const f = form.find(([e]) => e === k); m.visible = !!f && on > 0.02; if (!f) return; const w = W[k] * f[1], to = x + w / 2; x += w + 0.4; m.scale.set(w, 0.85 * Math.max(0.01, clamp(on * 3)), 0.85); m.position.set(X[k] + (to - X[k]) * ease(on * 1.15), TOP + (y - TOP) * ease(on * 1.3), 0); });
        if (on > 0.6) where.set(q ? 'rna2' : 'rna1', V(tot / 2 - 6, y - (q ? 3 : -3), 3));
      });
      // back-splicing: the end of exon 3 joins the start of exon 2, a closed ring
      const c = ease(v.circle); ring.forEach((m, k) => { m.visible = c > 0.02 && (k === 1 || k === 2); if (!m.visible) return; m.scale.setScalar(Math.max(0.001, c)); m.rotation.z = (k === 1 ? 0 : Math.PI) + Math.PI / 2 + 0.25 * Math.sin(t * 0.5); m.position.set(0, TOP - 31 * c, 0); }); if (c > 0.6) { where.set('circle', V(-11, TOP - 31, 2)); where.set('join', V(0, TOP - 42, 2)); }
      const r = ease(v.reads), y0 = 6; reads.forEach((q, k) => { const o = clamp(r * 1.8 - k * 0.07); q.m.visible = o > 0.02; q.m.scale.set(9, Math.max(0.01, o), Math.max(0.01, o)); q.m.position.set(q.x, y0 - q.row * 4.6 - 24 * (1 - ease(o)), 0); });
      const j = ease(v.junction), lines: V3[][] = []; split.forEach((q) => { const a = X[q.k] + W[q.k] / 2 - 3, b = X[q.k + 1] - W[q.k + 1] / 2 + 3, y = y0 - 19 - (q.k % 2) * 5 - 20 * (1 - j); for (const [m, x, k] of [[q.a, a, q.k], [q.b, b, q.k + 1]] as const) { m.visible = j > 0.02; m.material = M[k]; m.scale.set(6, Math.max(0.01, j), Math.max(0.01, j)); m.position.set(x, y, 0); } if (j > 0.05) lines.push([V(a + 3, y), V((a + b) / 2, y + 2), V(b - 3, y)]); }); link.set(lines);
      if (r > 0.6) where.set('reads', V(reads[7].x, y0, 2)); if (j > 0.6) where.set('junction', V(0, y0 - 22, 1));
    },
  };
}
