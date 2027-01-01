/** A thymine dimer kinking the helix (30° bend, 9° unwinding: Park et al. 2002) and CPD photolyase (1TEZ) undoing it. */
import * as T from 'three';
import { BASE, Bonds, ease, type Family, frame, matte, measured, type MeshData, NEW, Nt, OLD, PAIR, type Pose, Strand, V, type V3 } from './kit';

export async function photolyase(): Promise<Family> {
  const d = (await import('./assets/lyase.json')).default as unknown as { mesh: MeshData; com: number[] };
  const G = new T.Group(), turnG = new T.Group(), spin = new T.Group(), n = 11, seq = 'GCATCGGATCTTTCAGCTAGCA'; turnG.rotation.set(0, Math.PI / 2, 0); turnG.add(spin); G.add(turnG);
  const boneN = matte(NEW), boneO = matte(OLD), one = new Strand(boneN), two = new Strand(boneO); spin.add(one, two); const a: Nt[] = [], b: Nt[] = [], bd: Bonds[] = [];
  for (let i = 0; i < 2 * n; i++) { a.push(new Nt(seq[i], boneN)); b.push(new Nt(PAIR[seq[i]], boneO)); bd.push(new Bonds('GC'.includes(seq[i]) ? 3 : 2)); spin.add(a[i], b[i], bd[i]); }
  const hot = matte('#e8542f', { emissive: '#d9481f' }), t1 = a[n - 1], t2 = a[n], tm = matte(BASE.T, { emissive: '#ff5a1f', emissiveIntensity: 0 }); t1.plate.material = t2.plate.material = tm;
  const links = [0, 1].map(() => { const m = new T.Mesh(new T.CylinderGeometry(0.42, 0.42, 1, 12), hot); spin.add(m); return m; });
  const lyase = measured(d.mesh, '#5aa287', '#5aa287'); spin.add(lyase); const com = V(d.com[0], d.com[1], d.com[2]), away = com.clone().setZ(0).normalize().multiplyScalar(75);
  const ray = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial()); G.add(ray);
  const w = (o: T.Object3D) => o.getWorldPosition(V(0)), A = V(30, 27, 30), where = new Map<string, V3>();
  const pose = (p: number, k: number, dm: number): Pose => { // the bend and unwinding are shared over the few steps round the dimer
    const e = ease((p + 2.5) / 5) - 0.5, tw = p * Math.PI / 5 - Math.PI / 20 * dm * e, o = V(0);
    for (let i = 0; i < 24; i++) { const q = p * (i + 0.5) / 24, bb = Math.PI / 6 * dm * (ease((q + 2.5) / 5) - 0.5); o.add(V(Math.sin(bb), 0, Math.cos(bb)).multiplyScalar(3.38 * p / 24)); }
    const rot = new T.Matrix4().makeRotationY(Math.PI / 6 * dm * e), r = (x: number, y: number, z: number) => V(Math.cos(tw) * x - Math.sin(tw) * y, Math.sin(tw) * x + Math.cos(tw) * y, z).applyMatrix4(rot);
    return { s: r(-0.6, 8.6 * k, -k).add(o), q: frame(r(0.6, -k, 0.11 * k), r(0, 0, k)) };
  };
  return {
    G, fit: [52, 42], roll: true, bad: (id) => id === 'dimer', anchor: (id) => where.get(id) ?? null,
    view: (v) => ({ at: V(0, 13 * ease(v.enzyme), 0), near: 1 + 0.32 * ease(v.enzyme), from: V(0, 0, 1) }),
    draw(v, t) {
      where.clear(); const dm = v.dimer;
      for (let i = 0; i < 2 * n; i++) {
        const p = i - n + 0.5, q = pose(p, 1, dm), hit = i === n - 1 || i === n;
        if (hit) { const s = i === n ? -1 : 1; q.s.addScaledVector(V(0, 0, s * dm).applyQuaternion(q.q), 0.55); q.q.multiply(new T.Quaternion().setFromAxisAngle(V(1, 0, 0), s * 0.1 * dm)); }
        a[i].pose(q); b[i].pose(pose(p, -1, dm)); bd[i].between(a[i], b[i], hit ? 1 - 0.75 * dm : 1);
      }
      one.set([a.map((x) => x.position.clone())]); two.set([b.map((x) => x.position.clone())]); tm.emissiveIntensity = 0.55 * dm;
      links.forEach((m, k) => { const at = (q: Nt) => V(k ? 1.1 : -1.1, 4.6, 0).applyQuaternion(q.quaternion).add(q.position), p = at(t1), q = at(t2); m.visible = dm > 0.5; m.position.copy(p).lerp(q, 0.5); m.scale.set(1, p.distanceTo(q), 1); m.quaternion.setFromUnitVectors(V(0, 1, 0), q.sub(p).normalize()); });
      const on = ease(v.enzyme); spin.rotation.z = (4 + 0.5 * Math.sin(t * 0.6)) * (1 - on) + (2 * Math.PI - 0.93) * on;
      lyase.visible = v.enzyme > 0.01; lyase.position.copy(away).multiplyScalar(1 - on); G.updateMatrixWorld(true);
      const mid = w(t1.plate).lerp(w(t2.plate), 0.5), L = Math.max(v['light.uv'], v['light.blue']); ray.visible = L > 0.05;
      if (ray.visible) {
        const blue = v['light.blue'] > v['light.uv'], dir = mid.clone().sub(A), side = V(0.6, -0.4, 0).normalize(), pts: V3[] = []; (ray.material as T.MeshBasicMaterial).color.set(blue ? '#3f8dff' : '#8d5cf0');
        for (let i = 0; i <= Math.max(2, 70 * L); i++) { const u = i / 70; pts.push(A.clone().addScaledVector(dir, u).addScaledVector(side, 2 * Math.sin(u * 34 - t * 9) * Math.min(1, u * 8, (1 - u) * 8 + 0.15))); }
        ray.geometry.dispose(); ray.geometry = new T.TubeGeometry(new T.CatmullRomCurve3(pts), 160, 0.55, 8); where.set(blue ? 'blue' : 'uv', A.clone().add(V(-2, -2, 0)));
      }
      where.set(dm > 0.5 ? 'dimer' : 'thymines', mid); if (v.enzyme > 0.6) where.set('enzyme', lyase.localToWorld(com.clone()));
    },
  };
}
