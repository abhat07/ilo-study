/** A sheet of cells: signal, fates, stripes, direction and death. */
import * as T from 'three';
import { clamp, ease, type Family, matte, random, shadow, V, type V3 } from './kit';

const COLS = 14, ROWS = 6;
export function embryo(): Family {
  const G = new T.Group(), where = new Map<string, V3>(), r = random('sheet'), geo = new T.SphereGeometry(4.1, 32, 22), hairG = new T.ConeGeometry(0.75, 6.4, 12).translate(0, 3.2, 0), hairM = matte('#5b4a3a'), dotM = matte('#e0862f');
  const cells = [...Array(COLS * ROWS).keys()].map((i) => { const c = i % COLS, w = Math.floor(i / COLS), m = shadow(new T.Mesh(geo, matte('#fff'))), n = shadow(new T.Mesh(new T.SphereGeometry(1.5, 20, 14), matte('#a99bc9'))), h = shadow(new T.Mesh(hairG, hairM)); n.position.z = 3.1; m.add(n); h.position.set(0, 0, 4); m.add(h); G.add(m); return { m, n, h, c, w, x: (c - (COLS - 1) / 2) * 7.6 + (w % 2 ? 1.9 : -1.9), y: (w - (ROWS - 1) / 2) * 7, a: r() * 6.28, d: r() }; });
  const dots = [...Array(70).keys()].map(() => { const m = shadow(new T.Mesh(new T.SphereGeometry(0.85, 14, 10), dotM)); G.add(m); return { m, u: r(), y: (r() * 2 - 1) * 21, p: r() * 6.28 }; });
  const base = new T.Color('#d8cdb9'), F = ['#cf6b45', '#dcb04a', '#5b9ac4'].map((c) => new T.Color(c)), SEG = ['#c9b295', '#a9bfd1'].map((c) => new T.Color(c)), glow = new T.Color('#37a86b'), sig = new T.Color('#e39a58');
  return {
    G, fit: [62, 33], bad: (id) => id === 'wrong' || id === 'death', anchor: (id) => where.get(id) ?? null,
    draw(v, t) {
      where.clear(); const g = ease(v.gradient) * (1 - ease(v.mutant)), level = (u: number) => Math.exp(-u * 2.6) * g;
      cells.forEach((q) => { const u = q.c / (COLS - 1), mat = q.m.material as T.MeshPhysicalMaterial, l = level(u), fate = g < 0.3 ? 2 : l > 0.42 ? 0 : l > 0.17 ? 1 : 2, seg = Math.floor(q.c / 2), die = v.death > 0.02 && q.c % 4 === 3 ? ease(v.death) : 0;
        mat.color.copy(base).lerp(sig, l * 0.85).lerp(F[fate], v.fates * 0.9).lerp(SEG[seg % 2], v.segments * 0.8); const on = Math.max(v['switched.one segment'] * +(seg === 2), v['switched.wrong segment'] * +(seg === 2 || seg === 5), v['switched.middle'] * +(q.c > 4 && q.c < 9)); mat.color.lerp(glow, on); mat.emissive.copy(glow); mat.emissiveIntensity = 0.35 * on;
        q.m.visible = die < 0.97; q.m.scale.setScalar(1 - die); q.m.position.set(q.x, q.y, 0.7 * Math.sin(t * 0.8 + q.a)); const hr = Math.max(v['point.same way'], v['point.muddled']); q.h.visible = hr > 0.03; q.h.scale.setScalar(Math.max(0.001, hr)); q.h.rotation.z = v['point.muddled'] > 0.5 ? q.a : -Math.PI / 2 + 0.12 * Math.sin(t + q.a); });
      dots.forEach((d) => { const x = 1.02 * -Math.log(1 - d.u * 0.95) / 2.6, on = g * clamp((g * 1.4 - x) * 6); d.m.visible = on > 0.03 && x < 1; d.m.scale.setScalar(Math.max(0.001, on)); d.m.position.set(-52 + 104 * x + Math.sin(t + d.p), d.y + Math.cos(t * 0.9 + d.p), 6); });
      const X = (c: number) => (c - 6.5) * 7.6; if (v.gradient > 0.5) { if (g > 0.5) { where.set('high', V(X(0.5), 14, 5)); where.set('low', V(X(12), 14, 5)); } where.set('source', V(X(-0.2), -10, 5)); }
      if (v.fates > 0.5) { if (g > 0.4) { where.set('fate1', V(X(0.8), -17, 4)); where.set('fate2', V(X(5), -17, 4)); } where.set('fate3', V(X(11), -17, 4)); } if (v.segments > 0.5) where.set('segment', V(X(8.5), -17, 4)); if (Math.max(v['switched.one segment'], v['switched.wrong segment']) > 0.5) where.set('on', V(X(4.5), 17, 4)); if (v['switched.middle'] > 0.5) where.set('on', V(X(6.5), 17, 4)); if (v['switched.wrong segment'] > 0.5) where.set('wrong', V(X(10.5), 17, 4)); if (Math.max(v['point.same way'], v['point.muddled']) > 0.5) where.set('hair', V(X(7) + 3, 3.5, 8)); if (v.death > 0.3) where.set('death', V(X(7), 3, 2));
    },
  };
}
