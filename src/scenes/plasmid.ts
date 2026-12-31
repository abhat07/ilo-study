/** A plasmid ring, an insert, and a bacterium. The cloning site is at the top. */
import * as T from 'three';
import { clamp, ease, type Family, matte, protein, shadow, Strand, V, type V3 } from './kit';

const R0 = 21;
export function plasmid(names: Record<string, string>): Family {
  const G = new T.Group(), ring = new T.Group(), where = new Map<string, V3>(); G.add(ring);
  const C = { back: matte('#c9c2b4'), ori: matte('#8b77cf'), resist: matte('#4fa088'), site: matte('#4b8fd0'), ins: matte('#cf8248'), chrom: matte('#b7b1a5') }, arcs: Record<string, Strand[]> = {};
  for (const k of ['back', 'ori', 'resist', 'site', 'ins'] as const) { arcs[k] = [new Strand(C[k], 1.15), new Strand(C[k], 1.15)]; ring.add(...arcs[k]); }
  const e1 = matte('#d9632f'), e2 = matte('#d1a12b'), ball = (m: T.Material, r: number) => { const x = shadow(new T.Mesh(new T.SphereGeometry(r, 24, 16), m)); ring.add(x); return x; }, caps = [ball(e1, 2.5), ball(e1, 2.5)], icaps = [ball(e1, 2.5), ball(e1, 2.5)], phos = [ball(matte('#e0b03c'), 1.9), ball(matte('#e0b03c'), 1.9)], arrow = shadow(new T.Mesh(new T.ConeGeometry(2.9, 6, 24), C.ins)); ring.add(arrow);
  const lig = protein(names.ligase ?? 'DNA ligase', '#4fa088', 8.5); ring.add(lig);
  const wall = new T.Mesh(new T.CapsuleGeometry(28, 44, 24, 64), new T.MeshPhysicalMaterial({ color: '#9fb98a', transparent: true, opacity: 0.25, depthWrite: false, roughness: 0.3 })), rim = new T.Mesh(wall.geometry, new T.MeshBasicMaterial({ color: '#6f8f5a', side: T.BackSide, transparent: true, opacity: 0.55 })); for (const m of [rim, wall]) { m.rotation.z = Math.PI / 2; m.scale.setScalar(m === rim ? 1.02 : 1); G.add(m); } wall.renderOrder = 2;
  const chrom = new Strand(C.chrom, 0.8); G.add(chrom); const minis = [...Array(9).keys()].map((k) => { const m = shadow(new T.Mesh(new T.TorusGeometry(4.6, 0.85, 12, 48), C.resist)); G.add(m); return m; });
  const at = (a: number, r: number, open = 0): V3 => V(Math.sin(a) * r, Math.cos(a) * r - open * 3, 0); // a: clockwise from the top
  return {
    G, fit: [58, 55], bad: () => false, anchor: (id) => where.get(id) ?? null,
    draw(v, t) {
      where.clear(); const cell = ease(v.cell), cut = ease(v.cut), J = Math.max(v['insert.joined'], v['insert.backwards']), near = v['insert.near'], ins = Math.max(J, near), f = v.features > 0.5, half = 0.09 + 0.5 * cut, grow = 1 + 0.12 * J;
      const twist = t * 0.35, dbl = (a0: number, a1: number, key: string, pose: (a: number) => V3) => { const n = Math.max(6, Math.round(Math.abs(a1 - a0) * 26)); for (const s of [0, 1]) arcs[key][s].set([[...Array(n + 1).keys()].map((k) => { const a = a0 + (a1 - a0) * k / n, p = pose(a), q = a * 14 + twist + s * 2.5, out = p.clone().normalize(); return p.addScaledVector(out, 1.7 * Math.cos(q)).add(V(0, 0, 1.7 * Math.sin(q))); })]); };
      const P = (a: number) => at(a, R0 * grow), on = (key: string, y: boolean) => { for (const s of arcs[key]) s.visible = y; };
      ring.scale.setScalar(1.25 - 0.72 * cell); ring.position.set(24 * cell, -8 * (1 - cell) - 3 * cell, 0); ring.rotation.z = 0.05 * Math.sin(t * 0.5);
      dbl(half, 2 * Math.PI - half, 'back', P); dbl(2.0, 2.75, 'ori', (a) => P(a).add(V(0, 0, 0.35))); dbl(3.7, 4.9, 'resist', (a) => P(a).add(V(0, 0, 0.35)));
      const shut = clamp(1 - cut * 5); on('site', shut > 0.02 || J < 0.5); dbl(shut > 0.02 ? -0.22 : half, shut > 0.02 ? 0.22 : half + 0.16, 'site', P); on('ori', f); on('resist', f); on('site', f && shut > 0.02);
      // the insert floats above the opening, then settles between the cut ends
      const lift = 13 * (1 - ease(J)) + 40 * (1 - ease(ins)), IP = (a: number) => P(a).add(V(0, lift, 0)); on('ins', ins > 0.03); dbl(-half + 0.05, half - 0.05, 'ins', IP);
      const show = cut > 0.3 && J < 0.9; caps.forEach((m, k) => { m.visible = show; m.position.copy(P(k ? half : -half)); m.scale.setScalar(clamp(cut * 1.5) * (1 - 0.9 * ease(J))); m.material = k && v.twoCuts > 0.5 ? e2 : e1; }); icaps.forEach((m, k) => { m.visible = ins > 0.3 && J < 0.9; m.position.copy(IP(k ? half - 0.05 : -half + 0.05)); m.scale.setScalar(1 - 0.9 * ease(J)); m.material = k && v.twoCuts > 0.5 ? e2 : e1; });
      const dir = v['insert.backwards'] > 0.5 ? -1 : 1; arrow.visible = ins > 0.5; arrow.position.copy(IP(0)).add(V(0, 0, 2.5)); arrow.rotation.z = -dir * Math.PI / 2;
      phos.forEach((m, k) => { m.visible = v.phosphate > 0.03 && cut > 0.4 && J < 0.6; m.scale.setScalar(Math.max(0.001, v.phosphate)); m.position.copy(P(k ? half : -half)).add(V(k ? 3.2 : -3.2, 3.6, 1)); });
      lig.visible = v.ligase > 0.03; lig.scale.setScalar(Math.max(0.001, v.ligase)); lig.position.copy(P(J > 0.4 || cut > 0.4 ? half : 0)).add(V(5, 3, -5));
      const inside = cell > 0.05; for (const m of [wall, rim, chrom]) m.visible = inside; (wall.material as T.MeshPhysicalMaterial).opacity = 0.25 * cell; (rim.material as T.MeshBasicMaterial).opacity = 0.55 * cell; if (inside) chrom.set([[...Array(90).keys()].map((k) => { const a = k / 89 * 6.283; return V(-22 + 15 * Math.cos(a) + 4 * Math.sin(5 * a + 1), 13 * Math.sin(a) + 4 * Math.cos(7 * a), 5 * Math.sin(4 * a)); })]);
      minis.forEach((m, k) => { const x = clamp(v.copies * 2 - k * 0.1) * cell; m.visible = x > 0.02; m.scale.setScalar(Math.max(0.001, x)); m.position.set(6 + (k % 3) * 14 - (k > 5 ? 5 : 0), 15 - Math.floor(k / 3) * 14.5 + 1.5 * Math.sin(t + k), 3 + (k % 2) * 6); }); if (v.copies > 0.3) ring.visible = false; else ring.visible = true;
      G.updateMatrixWorld(true); const w = (p: V3) => ring.localToWorld(p); if (ring.visible) { where.set('ring', w(P(5.4))); if (f) { where.set('ori', w(P(2.35))); where.set('resist', w(P(4.1))); if (shut > 0.5) where.set('site', w(P(0))); } if (show && cut > 0.5) where.set('ends', w(P(-half))); if (ins > 0.5) where.set('insert', w(IP(0).add(V(0, 0, 3)))); if (phos[0].visible) where.set('phosphate', w(phos[1].position.clone())); if (v.ligase > 0.5) where.set('ligase', w(lig.position.clone().add(V(3, 2, 8)))); }
      if (inside && cell > 0.6) { where.set('cell', V(-38, 19, 8)); where.set('chromosome', V(-22, -13, 4)); if (v.copies > 0.5) where.set('copies', minis[2].position.clone()); }
    },
  };
}
