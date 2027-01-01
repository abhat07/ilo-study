/** Where a gene is on in real tissue: a slice across a root, a whole fish embryo, or a whole seedling. */
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { clamp, ease, type Family, matte, random, shadow, Strand, V, type V3 } from './kit';

/** layer of the root, from the middle out: 0 and 1 inner tissue, 2 the layer round it, 3 cortex, 4 skin */
const RINGS: [number, number, number][] = [[0, 4.2, 1], [5, 10.4, 6], [11.2, 15.4, 11], [16.2, 23, 14], [23.8, 28.6, 24]];
export function tissue(): Family {
  const G = new T.Group(), root = new T.Group(), fish = new T.Group(), plant = new T.Group(), where = new Map<string, V3>(), r = random('tissue'); G.add(root, fish, plant);
  const ball = new T.SphereGeometry(1, 28, 20), GREEN = new T.Color('#22a555'), BLUE = new T.Color('#3357b5'), tone = ['#d9c7a6', '#d9c7a6', '#e0b98f', '#e6dcc6', '#cfc19d'].map((c) => new T.Color(c));
  // root slice: every cell is a wedge of its ring
  const cells = RINGS.flatMap(([a, b, n], ring) => [...Array(n).keys()].map((k) => {
    const s = new T.Shape(), w = 2 * Math.PI / n, g0 = 0.42 / Math.max(a, 1), g1 = 0.42 / b, at = (k + (ring % 2) * 0.5) * w;
    if (n === 1) s.absarc(0, 0, b, 0, 2 * Math.PI); else { s.absarc(0, 0, b, at + g1, at + w - g1); s.absarc(0, 0, a, at + w - g0, at + g0, true); }
    const m = shadow(new T.Mesh(new T.ExtrudeGeometry(s, { depth: 5, bevelSize: 0.35, bevelThickness: 0.6, bevelSegments: 4, curveSegments: n > 20 ? 5 : 10 }), matte('#fff'))), mid = at + w / 2, q = n === 1 ? 0 : (a + b) / 2, nuc = shadow(new T.Mesh(ball, matte('#a596c4')));
    nuc.position.set(Math.cos(mid) * q, Math.sin(mid) * q, 5.6); nuc.scale.set(1.25, 1.25, 0.8); root.add(m, nuc); return { m, nuc, ring, k, p: V(Math.cos(mid) * q, Math.sin(mid) * q, 6) };
  }));
  const glass = shadow(new T.Mesh(new RoundedBoxGeometry(100, 62, 2, 3, 0.8), matte('#c3d6e2', { transparent: true, opacity: 0.45 }))), wax = new T.Mesh(new RoundedBoxGeometry(68, 64, 24, 5, 3), matte('#f0e4c4', { transparent: true, opacity: 0.42, depthWrite: false })); glass.position.z = -2.4; wax.position.z = 1; root.add(glass, wax);
  // mRNA in the cells, and probes that pair with it
  const rnaM = matte('#cf8248'), prM = matte('#7b5bc4'), wave = (n: number, h: number) => [...Array(n).keys()].map((k) => V((k - (n - 1) / 2) * 0.75, h + 0.45 * Math.sin(k * 1.5)));
  const strand = (m: T.Material, h: number) => { const s = new Strand(m, 0.34); s.set([wave(6, h)]); root.add(s); return s; };
  const spots = cells.filter((c) => c.ring).flatMap((c) => [0, 1].map((j) => ({ c, a: strand(rnaM, 0), b: strand(prM, 0.95), at: c.p.clone().add(V((r() - 0.5) * 2.6, (j ? 1.7 : -1.7) + (r() - 0.5), 1)), from: V((r() - 0.5) * 90, 22 + r() * 24, 24), rot: r() * 0.9 - 0.45, d: r() })));
  const loose = [...Array(16).keys()].map(() => { const s = strand(prM, 0); return { s, at: V((r() - 0.5) * 50, (r() - 0.5) * 48, 9), rot: r() * 3 }; });
  // fish embryo: curled body on its yolk
  const skin = matte('#e5d3ae'), body = [...Array(40).keys()].map((k) => { const u = k / 39, a = 2.5 - u * 3.9; return V(Math.cos(a) * 21, Math.sin(a) * 21 - 1, 0); }), curve = new T.CatmullRomCurve3(body), bodyG = new T.TubeGeometry(curve, 160, 1, 24), bp = bodyG.getAttribute('position'), c0 = V(0), q0 = V(0);
  const fat = (u: number) => 1.1 + 5.2 * Math.sqrt(Math.sin(Math.PI * clamp(0.1 + 0.9 * (1 - u) * 0.96))) * (1 - 0.55 * u) + 0.22 * Math.sin(u * 150) * +(u > 0.3 && u < 0.92);
  for (let i = 0; i < bp.count; i++) { const u = Math.floor(i / 25) / 160; curve.getPointAt(u, c0); q0.fromBufferAttribute(bp, i).sub(c0).multiplyScalar(fat(u)).add(c0); bp.setXYZ(i, q0.x, q0.y, q0.z); } bodyG.computeVertexNormals();
  const fishC = new Float32Array(bp.count * 3), bodyM = matte('#fff', { vertexColors: true }); bodyG.setAttribute('color', new T.BufferAttribute(fishC, 3));
  const yolk = shadow(new T.Mesh(ball, matte('#e9c86f', { transparent: true, opacity: 0.92 }))), head = shadow(new T.Mesh(ball, skin)), eye = shadow(new T.Mesh(ball, matte('#3b3531'))); yolk.scale.setScalar(14.5); yolk.position.y = -1; const h0 = curve.getPointAt(0.02); head.position.copy(h0); head.scale.set(7.4, 6.6, 6.4); eye.position.copy(h0).add(V(-1.2, 1.2, 5.3)); eye.scale.setScalar(2.1); fish.add(shadow(new T.Mesh(bodyG, bodyM)), yolk, head, eye);
  // seedling: rosette on a stem with roots
  const leafG = new T.SphereGeometry(1, 40, 24), lp = leafG.getAttribute('position'); for (let i = 0; i < lp.count; i++) { const x = lp.getX(i), y = lp.getY(i), w = Math.sqrt(clamp(1 - x * x)) * (0.75 + 0.35 * x); lp.setXYZ(i, x * 11 + 11, y * 5.6 * (0.6 + 0.5 * w), lp.getZ(i) * 0.8 - 0.02 * y * y * 20 + 1.5 * Math.sin(x * 1.4)); } leafG.computeVertexNormals();
  const leafM = matte('#6fa65a', { emissive: '#b8f25a', emissiveIntensity: 0 }), stemM = matte('#8dbb70', { emissive: '#b8f25a', emissiveIntensity: 0 }), rootM = matte('#e9dfc8'), vein = new Strand(matte('#3357b5'), 0.42), stem = new Strand(stemM, 1.5), roots = new Strand(rootM, 0.7);
  const leaves = [[-0.15, 9, 1], [3.3, 9, 1], [0.62, 14, 0.86], [2.5, 14, 0.9], [1.25, 17, 0.66], [1.95, 17, 0.62]].map(([a, y, s], k) => { const m = shadow(new T.Mesh(leafG, leafM)); m.rotation.set(0, 0, a); m.position.set(0, y - 8, k * 0.9); m.scale.setScalar(s * 1.15); plant.add(m); return m; });
  stem.set([[V(0, 11), V(0.4, 2), V(0, -7)]]); roots.set([[V(0, -7), V(0.8, -16), V(-0.5, -30)], ...[-10, -14, -18, -22].map((y, k) => [V(0, y), V((k % 2 ? 1 : -1) * 6, y - 3), V((k % 2 ? 1 : -1) * (12 - k), y - 8)])]); plant.add(stem, roots, vein); plant.updateMatrixWorld(true);
  const veins = leaves.flatMap((m) => [[0, 1, 2, 3, 4].map((k) => V(3 + k * 4, 0, 1.5 + 0.35 * k)), ...[5, 9, 13].flatMap((x) => [1, -1].map((s) => [V(x, 0, 1.6), V(x + 2, s * 1.7, 1.6), V(x + 3.6, s * 3, 1.3)]))].map((l) => l.map((p) => m.localToWorld(p)))); vein.set(veins);
  const col = new T.Color();
  return {
    G, fit: [58, 41], bad: () => false, anchor: (id) => where.get(id) ?? null,
    view: (v) => ({ at: V(0), near: 1, from: v['sample.root slice'] > 0.5 ? V(-0.12, -0.38, 1) : V(0, 0, 1) }),
    draw(v, t) {
      where.clear(); const S = (k: string) => v[`sample.${k}`] > 0.5, green = v['signal.glow'], blue = v['signal.blue'], sig = Math.max(green, blue) * v.level, few = v['where.a few cells'], next = v['where.inner cells and nuclei of the next layer'], inner = Math.max(v['where.inner cells'], next), skinOn = v['where.outer layer'], all = v['where.everywhere'];
      root.visible = S('root slice'); fish.visible = S('fish embryo'); plant.visible = S('seedling');
      const on = (c: { ring: number; k: number }) => Math.max(all, c.ring < 2 ? inner : 0, c.ring === 3 && [1, 2, 8].includes(c.k) ? few : 0, c.ring === 4 ? skinOn : 0);
      if (root.visible) {
        const thin = ease(v.slide), wx = ease(v.wax) * (1 - thin); glass.visible = thin > 0.02; glass.scale.setScalar(Math.max(0.001, thin)); wax.visible = wx > 0.02; (wax.material as T.Material).opacity = 0.42 * wx; let hit: V3 | null = null, nucOn: V3 | null = null;
        cells.forEach((c) => { const q = on(c) * sig, m = c.m.material as T.MeshPhysicalMaterial, nm = c.nuc.material as T.MeshPhysicalMaterial, nq = Math.max(q, c.ring === 2 ? next * sig : 0), hue = blue > green ? BLUE : GREEN; c.m.scale.z = 1 - 0.75 * thin; c.nuc.position.z = 5.6 * (1 - 0.72 * thin) + 0.1; c.nuc.scale.z = 0.8 - 0.4 * thin;
          m.color.copy(tone[c.ring]).lerp(hue, q * 0.85); m.emissive.copy(GREEN); m.emissiveIntensity = green * q * 0.16; nm.color.set('#a596c4').lerp(hue, nq * (c.ring === 2 ? 1 : 0.6)); nm.emissive.copy(GREEN); nm.emissiveIntensity = green * nq * 0.35;
          if (q > 0.5 && (!hit || c.p.y > hit.y)) hit = c.p; if (c.ring === 2 && next * sig > 0.5 && c.k === 9) nucOn = c.p; });
        const pr = ease(v.probe), z = -3.6 * thin; let m1: V3 | null = null, p1: V3 | null = null;
        spots.forEach((s) => { const o = on(s.c), show = o * v.mrna, b = o * clamp(pr * 1.5 - s.d * 0.5); s.a.visible = show > 0.03; s.a.scale.setScalar(Math.max(0.001, show)); s.a.position.copy(s.at).setZ(s.at.z + z); s.a.rotation.z = s.rot; s.b.visible = o > 0.5 && pr > 0.02; s.b.position.copy(s.from).lerp(s.a.position, ease(b)); s.b.rotation.z = s.rot; if (show > 0.6 && !m1) m1 = s.a.position; if (o > 0.5 && pr > 0.8 && s.c.k > 1) p1 = s.b.position; });
        loose.forEach((s, k) => { const o = pr * (1 - ease(v.wash)); s.s.visible = o > 0.03; s.s.position.copy(s.at).add(V(Math.sin(t + k) * 0.8 + 60 * ease(v.wash), Math.cos(t * 0.8 + k) * 0.8, 10 * (1 - pr))); s.s.rotation.z = s.rot; }); if (pr > 0.6 && v.wash < 0.4) where.set('loose', loose[3].s.position);
        where.set('inner', V(3, 7, 6 + z)); where.set('next', V(0, 13.3, 6 + z)); where.set('cortex', V(-13, -14.5, 6 + z)); where.set('outer', V(12, -23, 6 + z)); if (hit) where.set('signal', hit); if (nucOn) where.set('nuclei', nucOn); if (m1) where.set('mrna', m1); if (p1) where.set('probe', p1); if (thin > 0.6) where.set('slide', V(42, -22, -1)); if (wx > 0.6) where.set('wax', V(-30, 26, 10));
      }
      if (fish.visible) {
        const q = sig, hue = blue > green ? BLUE : GREEN; for (let i = 0; i < bp.count; i++) { const u = Math.floor(i / 25) / 160, band = Math.max(all, Math.max(few, inner) * Math.max(Math.exp(-((u - 0.22) ** 2) / 0.0007), Math.exp(-((u - 0.55) ** 2) / 0.0009), 0.9 * Math.exp(-((u - 0.95) ** 2) / 0.0012)), skinOn * 0.7); col.set('#e5d3ae').lerp(hue, clamp(band * q)).toArray(fishC, i * 3); } bodyG.getAttribute('color').needsUpdate = true;
        where.set('embryo', curve.getPointAt(0.4).add(V(0, 0, 4))); where.set('yolk', V(4, -9, 12)); if (q > 0.5) where.set('signal', curve.getPointAt(0.22).add(V(0, 0, 4)));
      }
      if (plant.visible) {
        const beat = v.rhythm > 0.02 ? 1 - v.rhythm * (0.5 - 0.5 * Math.cos(t * 2.4)) : 1, lit = green * v.level * beat, clear = ease(v.clear); leafM.color.set('#6fa65a').lerp(new T.Color('#efe9d2'), clear).lerp(new T.Color('#a9dc3c'), lit * 0.85); stemM.color.set('#8dbb70').lerp(new T.Color('#efe9d2'), clear).lerp(new T.Color('#a9dc3c'), lit * 0.85); leafM.emissiveIntensity = stemM.emissiveIntensity = lit * 0.34;
        rootM.color.set('#e9dfc8').lerp(new T.Color('#d9ee9a'), lit * 0.7); vein.visible = blue * v.level * clear > 0.05; (vein.children as T.Mesh[]).forEach((m) => { const x = m.material as T.MeshPhysicalMaterial; x.transparent = true; x.opacity = clear * blue * v.level; });
        where.set('plant', V(-9, 16, 3)); if (lit > 0.3 || vein.visible) where.set('signal', V(14, 3.5, 4)); if (clear < 0.5) where.set('pigment', V(-15, 0, 3));
      }
    },
  };
}
