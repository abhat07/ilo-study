/** Red blood cells in a small vessel: round and flowing, or sickled and stuck. */
import * as T from 'three';
import { ease, type Family, matte, random, shadow, Strand, V, type V3 } from './kit';

export function blood(): Family {
  const G = new T.Group(), where = new Map<string, V3>(), r = random('blood'), wallM = matte('#dba69a', { transparent: true, opacity: 0.35, depthWrite: false, side: T.DoubleSide }), tube = new T.Mesh(new T.CylinderGeometry(20, 20, 120, 64, 1, true), wallM); tube.rotation.z = Math.PI / 2; G.add(tube); [1, -1].forEach((s) => { const q = new Strand(matte('#b9705f'), 1); q.set([[V(-58, s * 20), V(0, s * 20), V(58, s * 20)]]); G.add(q); });
  // one geometry carries both shapes: a dimpled disc, and a curved crescent
  const disc = new T.SphereGeometry(1, 48, 32), p = disc.getAttribute('position'), a = new Float32Array(p.count * 3), b = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = Math.hypot(x, y), th = 1.1 + 2.0 * Math.min(1, q * q * 1.5); a.set([x * 7.4, y * 7.4, z * th], i * 3); const w = 2.9 * Math.sqrt(Math.max(0, 1 - Math.abs(x) ** 1.6)); b.set([x * 10, y * w + 4.5 * x * x - 1.6, z * 2], i * 3); }
  const red = matte('#c2453a'), cells = [...Array(13).keys()].map((k) => { const g = disc.clone(), m = shadow(new T.Mesh(g, red)); G.add(m); return { m, g, u: k / 13, y: ((k * 0.618) % 1 - 0.5) * 21, z: (r() - 0.5) * 10, rot: r() * 6, sp: 0.4 + r() * 0.5 }; }), rod = matte('#f0c9a0'), rods = [0, 1].map(() => { const s = new Strand(rod, 0.45); G.add(s); return s; }); let was = -1;
  return {
    G, fit: [58, 31], bad: (id) => id === 'block' || id === 'sickle', anchor: (id) => where.get(id) ?? null,
    draw(v, t) {
      where.clear(); const s = ease(v.sickle), bl = ease(v.blocked); if (Math.abs(s - was) > 0.002) { was = s; cells.forEach((c) => { const q = c.g.getAttribute('position'); for (let i = 0; i < q.count * 3; i++) q.array[i] = a[i] + (b[i] - a[i]) * s; q.needsUpdate = true; c.g.computeVertexNormals(); }); }
      cells.forEach((c, k) => { const flow = (c.u + t * 0.035) % 1, x = -60 + 120 * flow, tx = 14 - (k % 5) * 7.5 + (k > 9 ? -14 : 0), ty = ((k * 2) % 5 - 2) * 4.2; c.m.position.set(x + (tx - x) * bl, c.y * (1 - 0.45 * s) * (1 - bl) + ty * bl, c.z + (((k % 3) - 1) * 5 - c.z) * bl); c.m.rotation.set(0.5 * Math.sin(c.rot), 0.7 * Math.cos(c.rot) * (1 - 0.6 * bl), c.rot + t * c.sp * (1 - bl) * 0.5); });
      const f = ease(v.fibres) * s, near = cells[6].m; near.updateMatrixWorld(); rods.forEach((q, k) => q.set(f > 0.1 ? [[-6, -2, 2, 6].map((x) => near.localToWorld(V(x * f, 4.5 * (x / 11) ** 2 - 1.6 + (k ? 0.9 : -0.6), 2)))] : []));
      where.set('vessel', V(-40, 20, 2)); where.set(s > 0.5 ? 'sickle' : 'round', cells[bl > 0.5 ? 2 : 4].m.position.clone().add(V(0, 0, 3))); if (bl > 0.6) where.set('block', V(8, -9, 9)); if (f > 0.6) where.set('fibres', near.localToWorld(V(2, -1, 2.4)));
    },
  };
}
