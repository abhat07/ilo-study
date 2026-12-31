/** Cells: damage in a nucleus, and what the tissue does about it. */
import * as T from 'three';
import { clamp, ease, type Family, helix, matte, protein, random, shadow, Strand, V, type V3 } from './kit';

export function cell(): Family {
  const G = new T.Group(), one = new T.Group(), many = new T.Group(), where = new Map<string, V3>(); G.add(one, many);
  const hot = matte('#e8542f', { emissive: '#d9481f', emissiveIntensity: 0.45 }), lumpy = (r: number, seed: string, squash: number) => { // a smooth, slightly uneven blob
    const g = new T.SphereGeometry(r, 64, 48), p = g.getAttribute('position'), rnd = random(seed), w = [0, 1, 2].map(() => V(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).multiplyScalar(2.2)), v = V(0);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const u = v.clone().normalize(); v.multiplyScalar(1 + 0.035 * w.reduce((s, k) => s + Math.sin(k.dot(u) * 2), 0)); p.setXYZ(i, v.x, v.y, v.z * squash); } g.computeVertexNormals(); return g;
  };
  const glass = (c: string, o: number) => matte(c, { transparent: true, opacity: o, depthWrite: false, roughness: 0.25 });
  // one large cell, seen into
  const body = new T.Mesh(lumpy(35, 'cell', 0.55), glass('#e2b48c', 0.22)), nuc = new T.Mesh(lumpy(23, 'nucleus', 0.7), glass('#8b77cf', 0.2)), rim = new T.Mesh(body.geometry, new T.MeshBasicMaterial({ color: '#b9855c', side: T.BackSide, transparent: true, opacity: 0.5 })); rim.scale.setScalar(1.022); body.renderOrder = 2; nuc.renderOrder = 1; one.add(rim, body, nuc);
  const inner = new T.Group(); inner.scale.setScalar(0.66); inner.rotation.z = 0.35; one.add(inner); const s1 = new Strand(matte('#cf8248')), s2 = new Strand(matte('#c9c2b4')); inner.add(s1, s2);
  const pol = protein('RNA polymerase', '#4b8fd0', 10); inner.add(pol); const sore = shadow(new T.Mesh(new T.SphereGeometry(4.4, 24, 16), hot)); inner.add(sore);
  const rnd = random('organelles'), bits = [...Array(9).keys()].map((k) => { const a = k / 9 * 6.28 + rnd() * 0.3, m = shadow(new T.Mesh(new T.CapsuleGeometry(1.7, 4, 8, 16), matte(k % 3 ? '#c9807a' : '#7fb069'))); m.position.set(Math.cos(a) * 28.5, Math.sin(a) * 28.5, 2); m.rotation.z = a + 1 + rnd(); one.add(m); return m; });
  // a sheet of cells
  const cm = matte('#e8c3a2'), nm = matte('#8b77cf'), bad = matte('#d9714e'), geo = lumpy(6.6, 'small', 0.5), ng = new T.SphereGeometry(2.6, 24, 16);
  const mkCell = () => { const g = new T.Group(), a = shadow(new T.Mesh(geo, cm)), b = shadow(new T.Mesh(ng, nm)); b.position.z = 2.4; g.add(a, b); many.add(g); return { g, a, b }; };
  const grid: { g: T.Group; a: T.Mesh; b: T.Mesh; x: number; y: number; r: number }[] = []; for (let r = 0; r < 5; r++) for (let c = 0; c < 8; c++) grid.push({ ...mkCell(), x: (c - 3.5) * 12.4 + (r % 2) * 6.2 - 3, y: (r - 2) * 11, r: rnd() });
  const clump = [...Array(16).keys()].map((k) => { const a = k * 2.4, d = 3.4 * Math.sqrt(k + 0.4); const q = mkCell(); q.a.material = bad; q.b.material = hot; q.g.position.set(-3 + Math.cos(a) * d * 1.15, Math.sin(a) * d, 5 + 9 * Math.exp(-d / 9)); q.g.scale.setScalar(0.001); return q; });
  const rays = [...Array(4).keys()].map(() => { const m = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: '#8d5cf0' })); G.add(m); return m; });
  const victim = 19; // the middle cell of the sheet
  return {
    G, fit: [56, 49], bad: (id) => ['damage', 'stalled', 'tumour', 'death', 'lost'].includes(id), anchor: (id) => where.get(id) ?? null,
    draw(v, t) {
      where.clear(); const single = v['count.one'] > 0.5, die = ease(v.death), hurt = clamp(v.damage - v.repaired); one.visible = single; many.visible = !single;
      if (single) {
        const sh = 1 - 0.42 * die; body.scale.setScalar(sh); rim.scale.setScalar(sh * 1.022); nuc.scale.setScalar(1 - 0.5 * die); inner.scale.setScalar(0.66 * (1 - 0.5 * die));
        const P = (k: number) => [...Array(31).keys()].map((i) => helix(i - 15, k, t * 0.25).s.multiply(V(0.52, 0.8, 0.8))); s1.set([P(1)]); s2.set([P(-1)]);
        sore.visible = hurt > 0.02; sore.scale.setScalar(Math.max(0.001, hurt)); sore.position.set(8, 6, 6); pol.visible = v.stalled > 0.02; pol.scale.setScalar(Math.max(0.001, v.stalled)); pol.position.set(-9 - 26 * (1 - ease(v.stalled)), 0, 2);
        bits.forEach((b, k) => { const a = Math.atan2(b.position.y, b.position.x), r = 28.5 * (1 - 0.35 * die); b.position.set(Math.cos(a) * r, Math.sin(a) * r, 2 + Math.sin(t + k)); });
        where.set('cell', V(-24 * sh, 20 * sh, 6)); where.set('nucleus', V(12, 11, 9).multiplyScalar(1 - 0.5 * die)); one.updateMatrixWorld(true); where.set('dna', inner.localToWorld(V(-24, -2, 2)));
        if (hurt > 0.5) where.set('damage', inner.localToWorld(sore.position.clone())); if (v.stalled > 0.6) where.set('stalled', inner.localToWorld(pol.position.clone())); if (die > 0.5) where.set('death', V(14 * sh, -20 * sh, 8));
      } else {
        const tum = ease(v.tumour);
        grid.forEach((c, k) => {
          const gone = die > 0 && (k === victim || c.r > 0.62) ? clamp(die * 1.6 - c.r * 0.5) : 0, near = V(c.x + 3, c.y), d = near.length(), push = tum * 9 * Math.exp(-d / 26);
          c.g.position.set(c.x + (d ? near.x / d * push : 0), c.y + (d ? near.y / d * push : 0) - 0, -5 * gone); c.g.scale.setScalar(Math.max(0.001, (1 - gone) * (k === victim ? 1 - tum : 1))); c.a.material = k === victim && hurt > 0.5 ? bad : cm; c.b.material = k === victim && hurt > 0.5 ? hot : nm;
        });
        clump.forEach((c, k) => c.g.scale.setScalar(Math.max(0.001, clamp(tum * 1.8 - k * 0.05) * 0.85)));
        const q = grid[victim]; where.set('cell', V(grid[34].x, grid[34].y, 4)); if (hurt > 0.5 && tum < 0.3) where.set('damage', V(q.x, q.y, 5)); if (tum > 0.5) where.set('tumour', V(-3, 6, 12)); if (die > 0.6) where.set('lost', V(q.x, q.y, 0));
      }
      rays.forEach((m, k) => { const L = v['light.uv']; m.visible = L > 0.05; if (!m.visible) return; const x = -27 + k * 18, y0 = 40, y1 = single ? 14 : 4, pts: V3[] = []; for (let i = 0; i <= Math.max(2, 40 * L); i++) { const u = i / 40; pts.push(V(x + (1 - u) * 12 + 1.4 * Math.sin(u * 24 - t * 6 + k), y0 + (y1 - y0) * u, 30)); } m.geometry.dispose(); m.geometry = new T.TubeGeometry(new T.CatmullRomCurve3(pts), 80, 0.5, 8); if (!k) where.set('light', V(x + 11, y0 - 4, 30)); });
    },
  };
}
