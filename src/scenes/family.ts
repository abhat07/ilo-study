/** Parents, offspring and the generation after: rows of rounded figures whose colour is their mix of the two parents. */
import * as T from 'three';
import { clamp, ease, type Family, matte, shadow, Strand, V, type V3 } from './kit';

export function family(): Family {
  const G = new T.Group(), where = new Map<string, V3>(), A = new T.Color('#d98a4e'), B = new T.Color('#4b8fd0'), geo = new T.SphereGeometry(6, 40, 28), rod = new T.CapsuleGeometry(1.15, 4.6, 8, 20), tagG = new T.TorusGeometry(7.3, 0.6, 12, 48), pick = new T.TorusGeometry(6.4, 0.55, 12, 48);
  const link = new Strand(matte('#a49d90'), 0.32), hot = matte('#7b5bc4', { emissive: '#5a3aa8', emissiveIntensity: 0.25 }), green = matte('#4fa05f'); G.add(link);
  const mk = (x: number, y: number, a: 0 | 1, b: 0 | 1, s: number) => { const g = new T.Group(), body = shadow(new T.Mesh(geo, matte('#fff'))), rods = [a, b].map((q, k) => { const m = shadow(new T.Mesh(rod, matte('#fff'))); m.position.set(k ? 2 : -2, 0, 6); g.add(m); return { m, q }; }), tag = new T.Mesh(tagG, hot), ring = new T.Mesh(pick, green); ring.scale.setScalar(1.22); g.add(body, tag, ring); g.position.set(x, y, 0); g.scale.setScalar(s); G.add(g); return { g, body, rods, tag, ring, x, y, a, b, s }; };
  const P = [mk(-17, 26, 0, 0, 1), mk(17, 26, 1, 1, 1)], F1 = [-24, -8, 8, 24].map((x) => mk(x, 2, 0, 1, 0.85)), F2 = [[0, 0], [0, 1], [1, 1], [1, 0], [0, 0], [0, 1], [1, 1], [1, 0]].map(([a, b], k) => mk((k - 3.5) * 12.8, -22, a as 0 | 1, b as 0 | 1, 0.74));
  return {
    G, fit: [58, 42], bad: () => false, anchor: (id) => where.get(id) ?? null,
    draw(v, t) {
      where.clear(); const same = v['parents.same'], f1 = ease(v.f1), f2 = ease(v.f2), pass = v['mark.passed on'], reset = v['mark.reset'], c = new T.Color(), tone = (q: number) => c.copy(A).lerp(B, q * (1 - same));
      const draw = (r: ReturnType<typeof mk>, on: number, mark: number, sel: number, k: number) => { r.g.visible = on > 0.02; r.g.scale.setScalar(Math.max(0.001, r.s * on)); r.g.rotation.y = 0.16 * Math.sin(t * 0.8 + k); (r.body.material as T.MeshPhysicalMaterial).color.copy(tone((r.a + r.b) / 2)).lerp(new T.Color('#f3e9dc'), v.genes * 0.62); r.rods.forEach((q) => { q.m.visible = v.genes > 0.05; q.m.scale.setScalar(Math.max(0.001, v.genes)); (q.m.material as T.MeshPhysicalMaterial).color.copy(tone(q.q)); }); r.tag.visible = mark > 0.05; r.tag.scale.setScalar(Math.max(0.001, mark)); r.ring.visible = sel > 0.05; r.ring.scale.setScalar(1.22 * Math.max(0.001, sel)); };
      const mk0 = Math.max(pass, reset); P.forEach((r, k) => draw(r, 1, k ? 0 : mk0, 0, k)); F1.forEach((r, k) => draw(r, clamp(f1 * 1.4 - k * 0.1), k % 2 ? 0 : pass, 0, k + 2)); F2.forEach((r, k) => draw(r, clamp(f2 * 1.6 - k * 0.07), k % 4 === 1 ? pass : 0, r.a + r.b === 2 ? v.select : 0, k + 6));
      const lines: V3[][] = []; const seg = (a: V3, b: V3) => lines.push([a, a.clone().lerp(b, 0.5), b]); if (f1 > 0.05) { seg(V(-10, 26, -3), V(10, 26, -3)); seg(V(0, 26, -3), V(0, 26 - 12 * f1, -3)); seg(V(-24 * f1, 14, -3), V(24 * f1, 14, -3)); if (f1 > 0.6) F1.forEach((r) => seg(V(r.x, 14, -3), V(r.x, 6, -3))); } if (f2 > 0.05) { seg(V(-8, 2, -3), V(8, 2, -3)); seg(V(0, 2, -3), V(0, 2 - 12 * f2, -3)); seg(V(-44.8 * f2, -10, -3), V(44.8 * f2, -10, -3)); if (f2 > 0.6) F2.forEach((r) => seg(V(r.x, -10, -3), V(r.x, -18, -3))); } link.set(lines);
      where.set('p1', V(-19, 29, 5)); where.set('p2', V(19, 29, 5)); if (f1 > 0.6) where.set('f1', V(26, 1, 5)); if (f2 > 0.6) where.set('f2', V(-20, -24, 5)); if (mk0 > 0.5) where.set('mark', V(-23.5, 29, 1)); if (v.select > 0.5 && f2 > 0.6) where.set('select', V(F2[6].x, -25, 4)); if (v.genes > 0.5) where.set('genes', V(-14, 26, 8));
    },
  };
}
