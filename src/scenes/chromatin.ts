/** Nucleosomes, their tails and marks; and a pair of chromosomes. */
import * as T from 'three';
import { clamp, ease, type Family, matte, NEW, OLD, protein, random, shadow, Strand, V, type V3 } from './kit';

const GREEN = '#4fa05f', RED = '#d9632f', ME = '#7b5bc4';
export function chromatin(names: Record<string, string>): Family {
  const G = new T.Group(), where = new Map<string, V3>(), add = <M extends T.Object3D>(m: M) => { G.add(m); return m; }, sph = (r: number, m: T.Material) => add(shadow(new T.Mesh(new T.SphereGeometry(r, 28, 20), m)));
  const n = 5, histone = ['#8fb3d9', '#7fa3cc', '#a3c0e0', '#6f96c2'].map((c) => matte(c)), a = add(new Strand(matte(OLD), 0.75)), b = add(new Strand(matte(NEW), 0.75)), on = matte(GREEN), off = matte(RED), me = matte(ME);
  const cores = [...Array(n).keys()].map(() => { const g = add(new T.Group()); for (let k = 0; k < 8; k++) { const m = shadow(new T.Mesh(new T.SphereGeometry(4.3, 28, 20), histone[k % 4])), q = (k % 4) * Math.PI / 2 + 0.4; m.position.set(Math.cos(q) * 3.6, Math.sin(q) * 3.6, k < 4 ? -2.5 : 2.5); g.add(m); } return g; });
  const tails = cores.map(() => [0, 1, 2].map(() => ({ s: add(new Strand(histone[1], 0.5)), m: sph(1.9, on) }))), dots = [...Array(12).keys()].map(() => sph(1.25, me));
  const enz = add(protein(names.enzyme ?? 'reader', '#4fa088', 10)), pol = add(protein('RNA polymerase', '#4b8fd0', 11)), rna = add(new Strand(matte('#c4577f'), 0.9));
  return {
    G, fit: [80, 47], bad: () => false, anchor: (id) => where.get(id) ?? null,
    draw(v, t) {
      where.clear(); const o = v.open, gap = 17 + 12 * o, C = (i: number) => V((i - 2) * gap, (i % 2 ? -1 : 1) * 7 * (1 - o), (i % 2 ? -5 : 3) * (1 - o)), path: V3[] = [];
      cores.forEach((g, i) => { g.position.copy(C(i)); g.rotation.set(0.25, 0.35 + 0.08 * Math.sin(t * 0.7 + i), 0); });
      const start = C(0), end = C(4); path.push(start.clone().add(V(-26, 6, 0)), start.clone().add(V(-17, 8, 3)));
      for (let i = 0; i < n; i++) for (let k = 0; k <= 26; k++) { const q = Math.PI * 0.62 - k / 26 * Math.PI * 3.25, c = C(i); path.push(V(c.x + 9.8 * Math.cos(q) + 1.5 * (k / 26 - 0.5), c.y + 9.8 * Math.sin(q), c.z + 5.4 - 10.8 * k / 26)); }
      path.push(end.clone().add(V(17, 8, -3)), end.clone().add(V(26, 6, 0)));
      const crv = new T.CatmullRomCurve3(path, false, 'centripetal'), M = 420, p1: V3[] = [], p2: V3[] = [], turns = 46;
      for (let k = 0; k <= M; k++) { const u = k / M, c = crv.getPoint(u), tan = crv.getTangent(u), s = V(0, 0, 1).cross(tan).normalize(), w = s.clone().cross(tan), q = u * turns * 6.283; p1.push(c.clone().addScaledVector(s, 1.5 * Math.cos(q)).addScaledVector(w, 1.5 * Math.sin(q))); p2.push(c.clone().addScaledVector(s, 1.5 * Math.cos(q + 2.4)).addScaledVector(w, 1.5 * Math.sin(q + 2.4))); }
      a.set([p1]); b.set([p2]);
      const act = v['marks.active'], sil = v['marks.silencing'], mk = Math.max(act, sil);
      tails.forEach((row, i) => row.forEach((q, k) => { const c = C(i), up = k === 1 ? -1 : 1, x = (k - 1) * 7 + 2, L = 19 * v.tails, w = Math.sin(t * 1.3 + i * 2 + k) * 1.4, pts = [0, 0.35, 0.7, 1].map((u) => V(c.x + x * (0.5 + 0.7 * u) + w * u * u, c.y + up * (5 + L * u), c.z + 6 + 5 * u)); q.s.set(v.tails > 0.05 ? [pts] : []); q.m.visible = mk > 0.03 && v.tails > 0.5; q.m.material = sil > act ? off : on; q.m.scale.setScalar(Math.max(0.001, mk)); q.m.position.copy(pts[3]); if (i === 1 && k === 0) where.set('mark', pts[3]); if (i === 3 && k === 2) where.set('tail', pts[2]); }));
      if (mk < 0.5) where.delete('mark'); if (v.tails < 0.5) where.delete('tail');
      dots.forEach((d, k) => { const at = p1[Math.round((0.04 + 0.92 * (k + 0.5) / 12) * M)]; d.visible = v.methyl > 0.03; d.scale.setScalar(Math.max(0.001, v.methyl)); d.position.copy(at).add(V(0, 1.6, 1.6)); if (k === 9 && v.methyl > 0.5) where.set('methyl', d.position); });
      const e = ease(v['enzyme.here']); enz.visible = e > 0.02; enz.position.set(C(2).x, C(2).y + 21 + 40 * (1 - e), 10); if (e > 0.6) where.set('enzyme', enz.position.clone().add(V(0, 5, 8)));
      const r = ease(v.read); pol.visible = r > 0.02; const at = crv.getPoint(0.03 + 0.2 * 0).lerp(V((C(0).x + C(1).x) / 2, 0, 0), r); pol.position.copy(at).add(V(0, -8 + 3 * r, 8)); const m = V(pol.position.x, pol.position.y, 14); rna.set(r > 0.3 ? [[...Array(9).keys()].map((k) => m.clone().add(V(-k * 2.2 * r, -7 - k * 2 * r + 2 * Math.sin(k + t), 3)))] : []); if (r > 0.6) { where.set('polymerase', pol.position.clone().add(V(0, 0, 11))); where.set('rna', m.clone().add(V(-13, -21, 3))); }
      where.set('core', C(3).add(V(0, 0, 8))); where.set('dna', end.clone().add(V(22, 7, 0)));
    },
  };
}

export function alleles(): Family {
  const G = new T.Group(), where = new Map<string, V3>(), add = <M extends T.Object3D>(m: M) => { G.add(m); return m; };
  const side = (x: number, c: string) => {
    const g = add(new T.Group()), body = matte(c), arms = [[14.5, 22], [-14.5, 24]].map(([y, h]) => { const m = shadow(new T.Mesh(new T.CapsuleGeometry(4.6, h - 6, 12, 32), body)); m.position.y = y; g.add(m); return m; }), waist = shadow(new T.Mesh(new T.SphereGeometry(3.4, 24, 16), body)); waist.position.y = 0.5; g.add(waist);
    const gene = shadow(new T.Mesh(new T.CylinderGeometry(4.95, 4.95, 6.5, 40), matte('#4fa05f'))); gene.position.y = 14; g.add(gene); const me = [0, 1, 2].map((k) => { const m = shadow(new T.Mesh(new T.SphereGeometry(1.7, 24, 16), matte(ME))); m.position.set((k - 1) * 3, 21.5, 4.4); g.add(m); return m; });
    const r = random(`p${x}`), drops = [...Array(9).keys()].map((k) => { const m = add(shadow(new T.Mesh(new T.SphereGeometry(1.8, 20, 14), matte('#e0b03c')))); m.userData = { a: k * 0.7 + r(), d: 9 + 9 * r() }; return m; });
    return { g, gene, me, drops, body, arms, x, gm: gene.material as T.MeshPhysicalMaterial };
  };
  const L = side(-22, '#d79a63'), R = side(22, '#6f9ccc'), grey = new T.Color('#b4aca0'), green = new T.Color('#4fa05f'), blue = new T.Color('#8b77cf');
  return {
    G, fit: [56, 42], bad: (id) => id === 'packed', anchor: (id) => where.get(id) ?? null,
    draw(v, t) {
      where.clear();
      ([[L, 'left', 'methylLeft', 'geneL'], [R, 'right', 'methylRight', 'geneR']] as const).forEach(([s, k, m, id]) => {
        const pk = ease(v[`packed.${k}`]), out = s.x < 0 ? -1 : 1; s.g.position.set(s.x, 0, 0); s.g.rotation.set(0, 0.25 * Math.sin(t * 0.5), 0); s.g.scale.set(1 + 0.75 * pk, 1 - 0.55 * pk, 1 + 0.5 * pk);
        const on = v[`${k}.on`] * (1 - pk), gone = v[`${k}.missing`]; s.gm.color.copy(grey).lerp(k === 'right' && v.differ > 0.5 ? blue : green, on); s.gm.emissive.copy(s.gm.color); s.gm.emissiveIntensity = 0.25 * on; s.gene.visible = gone < 0.95; s.gene.scale.set(1.001, Math.max(0.001, 1 - gone), 1.001);
        s.me.forEach((q) => { q.visible = v[m] > 0.03; q.scale.setScalar(Math.max(0.001, v[m])); });
        s.drops.forEach((d) => { const x = clamp(v.product * 1.4 - 0.04 * d.userData.a) * on * (1 - gone); d.visible = x > 0.03; d.scale.setScalar(Math.max(0.001, x)); d.position.set(s.x + out * (7 + d.userData.d * x), 14 + 11 * Math.sin(d.userData.a * 2.1) + Math.sin(t + d.userData.a), 5); });
        where.set(k, V(s.x, -24 * (1 - 0.55 * pk), 5)); if (gone < 0.5) where.set(id, V(s.x, 14 * (1 - 0.55 * pk), 6)); if (v[m] > 0.5) where.set('methyl', V(s.x, 21.5 * (1 - 0.55 * pk), 6)); if (pk > 0.5) where.set('packed', V(s.x + out * 3, 4, 7)); if (v.product > 0.6 && on > 0.5) where.set('product', s.drops[2].position.clone());
      });
    },
  };
}
