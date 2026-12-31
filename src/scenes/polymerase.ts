/** DNA polymerase I (1KLN, with the DNA of 1L3S) copying and proofreading. The path into the proofreading part is the measured one. */
import * as T from 'three';
import { Bonds, clamp, ease, type Family, frame, matte, measured, type MeshData, mix, NEW, Nt, OLD, PAIR, type Pose, shadow, Strand, V, type V3 } from './kit';

type Known = { c: number[]; b: number[]; n: number[] };
export async function polymerase(): Promise<Family> {
  const d = (await import('./assets/pol.json')).default as unknown as { R: number[][]; t: number[]; over: Known[]; edit: Known[]; mesh: MeshData };
  const A3 = (a: number[]) => V(a[0], a[1], a[2]), G = new T.Group(), inner = new T.Group(); inner.position.set(-1, -5, -4); G.add(inner);
  const HR = new T.Matrix4().set(...([...d.R[0], 0, ...d.R[1], 0, ...d.R[2], 0, 0, 0, 0, 1] as Parameters<T.Matrix4['set']>)).transpose(), off = A3(d.t);
  const helix = (p: number, k: number): Pose => { const a = p * Math.PI / 5, r = (x: number, y: number, z: number) => V(Math.cos(a) * x - Math.sin(a) * y, Math.sin(a) * x + Math.cos(a) * y, z).applyMatrix4(HR); return { s: r(-0.6, 8.6 * k, 3.38 * p - k).add(off), q: frame(r(0.6, -k, 0.11 * k), r(0, 0, k)) }; };
  const nt = (e: Known): Pose => ({ s: A3(e.c).addScaledVector(A3(e.b), -2.6), q: frame(A3(e.b), A3(e.n)) });
  const over = d.over.map(nt), edit = d.edit.map(nt), run = V(0.86, -0.16, 0.42).normalize();
  for (let i = 4; i < 9; i++) over.push({ s: over[3].s.clone().addScaledVector(run, (i - 3) * 6.4), q: over[3].q.clone().premultiply(new T.Quaternion().setFromAxisAngle(run, (i - 3) * 0.45)) });
  // keep neighbouring plates from flipping over between known positions
  const alike = (a: Pose, b: Pose): Pose => { const alt = b.q.clone().multiply(new T.Quaternion(0, 1, 0, 0)); return a.q.angleTo(alt) < a.q.angleTo(b.q) ? { s: b.s, q: alt } : b; };
  for (let i = 0; i < over.length; i++) over[i] = alike(i ? over[i - 1] : helix(0, -1), over[i]);
  for (let i = 0; i < 4; i++) edit[i] = alike(helix(i - 3, 1), edit[i]);
  const tpl = (p: number): Pose => { if (p <= 0) return helix(p, -1); const i = Math.min(Math.floor(p), over.length - 1); return mix(i ? over[i - 1] : helix(0, -1), over[i], ease(p - i)); };
  const lo = -13, hi = 11, seq = (i: number) => i === 3 ? 'A' : 'TGACCATGTCAG'[(((i * 5) % 12) + 12) % 12];
  const enz = measured(d.mesh, '#4b8fd0', '#8b77cf'), em = enz.material as T.MeshPhysicalMaterial, boneO = matte(OLD), boneN = matte(NEW); inner.add(enz);
  const oldT = new Strand(boneO), newT = new Strand(boneN); inner.add(oldT, newT);
  const old = new Map<number, Nt>(), neu = new Map<number, Nt>(), bd = new Map<number, Bonds>();
  for (let i = lo; i <= hi; i++) { const o = new Nt(seq(i), boneO); old.set(i, o); inner.add(o); if (i <= 6) { const n = new Nt(PAIR[seq(i)], boneN), b = new Bonds('GC'.includes(seq(i)) ? 3 : 2); neu.set(i, n); bd.set(i, b); inner.add(n, b); } }
  const bad = new Nt('C', boneN); inner.add(bad);
  const cone = (c: string) => { const m = shadow(new T.Mesh(new T.ConeGeometry(2.6, 6.5, 28), matte(c, { emissive: c, emissiveIntensity: 0.25 }))); inner.add(m); return m; }, go = cone('#22a397'), un = cone('#d9632f');
  const from = V(26, -30, 46), where = new Map<string, V3>(), out = (v: V3) => v.clone().add(inner.position);
  return {
    G, fit: [52, 60], bad: (id) => ['wrong', 'out', 'removes'].includes(id), anchor: (id) => where.get(id) ?? null,
    view: (v) => { const c = ease(v.close); return { at: V(0).lerp(out(V(-3, -6, 9)), c), near: 1 - 0.56 * c, from: V(0, 0, 1).lerp(V(0.12, 0.86, 0.5), c) }; },
    draw(v, t) {
      where.clear();
      const x = v.added, k = Math.floor(x), fr = x - k, wr = v.wrong * (v.cut < 1 ? 1 : 0), f = v.back, step = k + clamp(fr * 2.4);
      const A = wr > 0 ? Math.max(step, 2 + clamp(v.wrong * 2)) - (step < 3 ? f : 0) : step;
      const n = (i: number) => i <= k ? 1 : i === k + 1 ? clamp((fr - 0.3) / 0.7) : 0;
      for (let i = lo; i <= hi; i++) { const p = i - A; old.get(i)!.pose(tpl(p), clamp((p + 13.4) * 2) * clamp(6.6 - p)); }
      oldT.set([Array.from({ length: 39 }, (_, j) => tpl(-13 + j / 2).s)]);
      const slot = (i: number): Pose => { const h = helix(i - A, 1); return i >= 0 && i <= 3 && f > 0 ? mix(h, edit[i], ease(f * 1.25 - (3 - i) * 0.08)) : f > 0 && (i === -1 || i === -2) ? mix(h, edit[0], ease(f) * (i === -1 ? 0.45 : 0.12)) : h; };
      const fly = (m: Nt, a: number, to: Pose) => m.pose(mix({ s: to.s.clone().add(from), q: to.q.clone().multiply(new T.Quaternion().setFromEuler(new T.Euler(1.2, 0.8, 0.9))) }, to, ease(a)), clamp(a * 6));
      const pts = [helix(-13, 1).s]; for (let i = lo; i <= 0; i++) if (i - A > -12.6) pts.push(slot(i).s);
      let end = slot(0).s; const add = (a: number, q: Pose) => { if (a > 0.86) { const p = end.clone().lerp(q.s, ease((a - 0.86) / 0.14)); pts.push(p); end = p; } };
      bad.visible = false;
      for (let i = lo; i <= 6; i++) {
        const q = slot(i), m = neu.get(i)!;
        if (i <= 0) m.pose(q, clamp((i - A + 13.4) * 2)); else { fly(m, n(i), q); add(n(i), q); }
        if (i === 3 && wr > 0) {
          const w = slot(3); w.q.multiply(new T.Quaternion().setFromAxisAngle(V(0, 0, 1), (0.32 + 0.05 * Math.sin(t * 9)) * (1 - f))); w.s.add(V(0, 1.6 * (1 - f), 0)); fly(bad, v.wrong, w);
          if (v.cut > 0) { bad.position.add(V(-34, -6, 48).multiplyScalar(ease(v.cut))); bad.rotateX(v.cut * 3); bad.scale.setScalar(clamp((1 - v.cut) * 3)); } else add(v.wrong, w);
        }
        bd.get(i)!.between(m, old.get(i)!, (i >= -1 && i <= 3 ? clamp(1 - f * 3) : 1) * ease(((i <= 0 ? 1 : n(i)) - 0.9) / 0.1));
      }
      newT.set([pts]);
      const crv = new T.CatmullRomCurve3(pts), along = (m: T.Mesh, on: number, a: number, b: number) => { m.visible = on > 0.05; if (!m.visible) return; const u = a + (b - a) * ease((t % 2.4) / 2.4), tan = crv.getTangentAt(u).multiplyScalar(Math.sign(b - a)); m.position.copy(crv.getPointAt(u)).add(V(0, 1.5, 5)); m.quaternion.setFromUnitVectors(V(0, 1, 0), tan); m.scale.setScalar(on * Math.min(1, (t % 2.4) * 3, (2.4 - (t % 2.4)) * 3) + 0.001); };
      along(go, v['arrow.builds'], 0.42, 0.86); along(un, v['arrow.removes'], 0.99, 0.74);
      const thin = v.close > 0.02; if (em.transparent !== thin) { em.transparent = thin; em.needsUpdate = true; } em.opacity = 1 - 0.93 * v.close; em.depthWrite = enz.castShadow = v.close < 0.4;
      where.set('pol', out(V(18, -17, 14))); where.set('exo', out(edit[3].s.clone().add(V(8, 7, 4)))); where.set('new', out(helix(-9, 1).s)); where.set('template', out(tpl(6).s));
      if (wr > 0 && v.wrong > 0.85 && f < 0.3) where.set('wrong', out(bad.position.clone().lerp(old.get(3)!.position, 0.5)));
      if (v.cut > 0.15 && v.cut < 0.9) where.set('out', out(bad.position));
      if (n(3) > 0.9 && f < 0.3) where.set('right', out(neu.get(3)!.position.clone().lerp(old.get(3)!.position, 0.5)));
      if (go.visible) where.set('builds', out(go.position)); if (un.visible) where.set('removes', out(un.position));
    },
  };
}
