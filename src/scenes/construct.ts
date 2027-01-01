/** A piece of engineered DNA drawn as blocks (promoter, gene, reporter) and what the cell makes from it. */
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { clamp, ease, type Family, matte, protein, shadow, Strand, V, type V3 } from './kit';

const Y = 15;
export function construct(names: Record<string, string>): Family {
  const G = new T.Group(), where = new Map<string, V3>(), add = <M extends T.Object3D>(m: M) => { G.add(m); return m; };
  const block = (w: number, c: string) => add(shadow(new T.Mesh(new RoundedBoxGeometry(w, 9, 9, 5, 2), matte(c)))), prom = block(20, '#dcab2f'), gene = block(30, '#6f9ccc'), rep = block(24, '#4fa05f'), line = add(new Strand(matte('#b8b0a2'), 1));
  const arrow = add(new Strand(matte('#8a6a12'), 0.55)), tip = add(new T.Mesh(new T.ConeGeometry(1.7, 3.6, 20), matte('#8a6a12'))), pol = add(protein('polymerase', '#8b77cf', 8)), sw = add(protein(names.switch ?? 'activator', '#d97a4a', 5.2)), rna = add(new Strand(matte('#cf8248'), 0.8));
  const glowM = matte('#43b36a', { emissive: '#2fd070', emissiveIntensity: 0 }), barrelG = new T.CylinderGeometry(3.1, 3.1, 7.4, 40, 1), hoop = new T.TorusGeometry(3.25, 0.55, 10, 40), halo = new T.MeshBasicMaterial({ color: '#4be08a', transparent: true, opacity: 0.16, depthWrite: false });
  const made = [-1, 0, 1].map((k) => { const g = add(new T.Group()), a = protein('gene product', '#6f9ccc', 5), b = new T.Group(), h = new T.Mesh(new T.SphereGeometry(7, 32, 20), halo); b.add(shadow(new T.Mesh(barrelG, glowM)), ...[-2.9, -1, 1, 2.9].map((y) => { const q = shadow(new T.Mesh(hoop, glowM)); q.rotation.x = Math.PI / 2; q.position.y = y; return q; }), h); const link = new Strand(matte('#c9c2b4'), 0.6); link.set([[V(-3, 0), V(0, 1.4), V(3, 0)]]); g.add(a, b, link); return { g, a, b, h, link, k }; });
  const bits = [...Array(12).keys()].map((k) => { const m = add(shadow(new T.Mesh(new T.SphereGeometry(1, 16, 12), glowM))); return { m, a: k * 2.4, s: 0.6 + (k % 3) * 0.3 }; });
  return {
    G, fit: [58, 38], bad: (id) => id === 'broken', anchor: (id) => where.get(id) ?? null,
    draw(v, t) {
      where.clear(); const B = (k: string) => v[`build.${k}`], hasG = Math.max(B('promoter and gene'), B('promoter, gene and reporter')), hasR = Math.max(B('promoter and reporter'), B('promoter, gene and reporter')), j = ease(v.joined), gap = 16 * (1 - j);
      const w = [20, 30 * hasG, 24 * hasR], tot = w[0] + w[1] + w[2] + 2, x0 = -tot / 2, xs = [x0 + 10, x0 + 21 + w[1] / 2, x0 + 22 + w[1] + w[2] / 2];
      prom.position.set(xs[0] - gap, Y, 0); gene.visible = hasG > 0.02; gene.scale.setScalar(Math.max(0.001, hasG)); gene.position.set(xs[1], Y + gap * 0.3, 0); rep.visible = hasR > 0.02; rep.scale.setScalar(Math.max(0.001, hasR)); rep.position.set(xs[2] + gap, Y, 0);
      line.set([[V(x0 - 12 - gap, Y), V(x0 - 6 - gap, Y), V(x0 - gap, Y)], [V(-x0 + gap - 1, Y), V(-x0 + 6 + gap, Y), V(-x0 + 12 + gap, Y)], ...(j > 0.6 ? [[V(x0, Y), V(0, Y), V(-x0 - 1, Y)]] : [])]);
      const on = ease(v.on), px = xs[0] - gap + 10; arrow.set([[V(px - 4, Y + 4.5), V(px - 4, Y + 9), V(px + 4, Y + 9)]]); tip.position.set(px + 5.5, Y + 9, 0); tip.rotation.z = -Math.PI / 2;
      const s = ease(v.switch); sw.visible = s > 0.02; sw.position.set(xs[0] - gap - 3, Y + 8.5 + 22 * (1 - s), 1); const end = -x0 - 5, pxx = xs[0] + 8 + (end - xs[0] - 8) * clamp(on * 1.3 - 0.3); pol.visible = on > 0.02; pol.scale.setScalar(Math.max(0.001, clamp(on * 4))); pol.position.set(pxx, Y + 1.5, 5); 
      const n = Math.round(20 * on), rx = xs[0] + 12; rna.set(n > 2 ? [[...Array(n + 1).keys()].map((k) => V(rx + (pxx - rx) * (1 - k / 20), Y - 11 + Math.sin(k * 0.9 + t) * 0.9 - 1.5 * Math.sin(Math.PI * k / 20), 3))] : []);
      const m = ease(v.made), both = hasG > 0.5 && hasR > 0.5, dead = ease(v.broken), lit = v.signal * hasR * (1 - dead); glowM.emissiveIntensity = 0.75 * lit; glowM.color.set('#8fae93').lerp(new T.Color('#43b36a'), lit);
      made.forEach((q) => { const o = clamp(m * 1.8 - (q.k + 1) * 0.4) * (1 - dead); q.g.visible = o > 0.02; q.g.scale.setScalar(Math.max(0.001, o)); q.g.position.set(q.k * (both ? 32 : 24), -17 + 1.4 * Math.sin(t + q.k * 2) + 10 * (1 - o), 3); q.a.visible = hasG > 0.5; q.b.visible = hasR > 0.5; q.link.visible = both; q.a.position.x = both ? -7.5 : 0; q.b.position.x = both ? 6.3 : 0; q.b.rotation.z = 0.25 * Math.sin(t * 0.7 + q.k); q.h.visible = lit > 0.05; q.h.scale.setScalar(0.6 + 0.4 * lit + 0.05 * Math.sin(t * 3)); });
      bits.forEach((b, k) => { b.m.visible = dead > 0.03 && m > 0.5; b.m.scale.setScalar(b.s * dead + 0.001); b.m.position.set(Math.cos(b.a) * (6 + 22 * dead) * (0.5 + (k % 4) * 0.25), -17 + Math.sin(b.a * 1.7) * 8 * dead, 3); });
      where.set('promoter', V(xs[0] - gap - 6, Y + 4.5, 4)); if (hasG > 0.5) where.set('gene', V(xs[1], Y + gap * 0.3 + 4.5, 4)); if (hasR > 0.5) where.set('reporter', V(xs[2] + gap, Y + 4.5, 4)); if (s > 0.6) where.set('switch', sw.position.clone().add(V(0, 3, 4))); if (on > 0.5) { where.set('rna', V(rx + 4, Y - 11, 3)); where.set('polymerase', pol.position.clone().add(V(0, 5, 5))); }
      if (m > 0.6 && dead < 0.4) { if (hasG > 0.5) where.set('protein', made[0].g.position.clone().add(V(both ? -7.5 : 0, -4, 4))); if (hasR > 0.5) where.set('product', made[2].g.position.clone().add(V(both ? 6.3 : 0, -4, 4))); } if (dead > 0.5) where.set('broken', bits[2].m.position);
    },
  };
}
