/** PCR on one molecule, then the pile of copies. The top strand runs 5′ to 3′ left to right, so the forward primer sits on the bottom strand and grows right. */
import * as T from 'three';
import { Bonds, clamp, ease, type Family, helix, matte, NEW, Nt, OLD, PAIR, type Pose, protein, Strand, V, type V3 } from './kit';

export function pcr(names: Record<string, string>): Family {
  const G = new T.Group(), one = new T.Group(), pile = new T.Group(), where = new Map<string, V3>(), N = 13, P = 6, seq = (i: number) => 'GATCCAGTACGTCAGTTCAGCTGACGAT'[i + N]; G.add(one, pile);
  const old = matte(OLD), fresh = matte(NEW), pf = matte('#4fa05f'), pr = matte('#8b77cf'), ids = [...Array(2 * N + 1).keys()].map((k) => k - N);
  const S = { t: new Strand(old), b: new Strand(old), f: new Strand(pf), r: new Strand(pr), nf: new Strand(fresh), nr: new Strand(fresh) }; one.add(...Object.values(S));
  const mk = (f: (i: number) => string, m: (i: number) => T.Material) => new Map(ids.map((i) => { const n = new Nt(f(i), m(i)); one.add(n); return [i, n]; }));
  const top = mk(seq, () => old), bot = mk((i) => PAIR[seq(i)], () => old), fw = mk(seq, (i) => i < -N + P ? pf : fresh), rv = mk((i) => PAIR[seq(i)], (i) => i > N - P ? pr : fresh);
  const bm = () => new Map(ids.map((i) => { const b = new Bonds('GC'.includes(seq(i)) ? 3 : 2); one.add(b); return [i, b]; })), b0 = bm(), b1 = bm(), b2 = bm();
  const enz = [0, 1].map(() => { const p = protein(names.enzyme ?? 'Taq', '#4b8fd0', 11.5); one.add(p); return p; });
  const copies = [...Array(32).keys()].map((k) => { const g = new T.Group(), a = new Strand(k ? fresh : old, 1.5), b = new Strand(k < 2 ? old : fresh, 1.5); a.set([ids.map((i) => helix(i, 1).s)]); b.set([ids.map((i) => helix(i, -1).s)]); g.add(a, b); g.scale.setScalar(0.24); pile.add(g); return g; });
  const tails = [new Strand(pf, 1.1), new Strand(pr, 1.1)], hair = [new Strand(pf, 1.3), new Strand(pr, 1.3)]; one.add(...tails, ...hair); const dotM = matte('#d9432f'), specks = [3, 7, 11, 14, 18, 22, 26, 29].map((k) => { const m = new T.Mesh(new T.SphereGeometry(1.5, 20, 14), dotM); pile.add(m); return { m, k }; });
  const loop = new T.Group(), kn = new Strand(matte('#7f9fc4'), 1.5), un = new Strand(old, 1.5), pa = [new Strand(pf, 1.5), new Strand(pr, 1.5)], heads = [pf, pr].map((m) => new T.Mesh(new T.ConeGeometry(2.7, 5.4, 24), m)), seam = new T.Mesh(new T.SphereGeometry(2.3, 24, 16), matte('#d9632f')); loop.add(kn, un, ...pa, ...heads, seam); G.add(loop); const arc = (r: number, a: number, b: number): V3[] => [...Array(33).keys()].map((k) => { const q = a + (b - a) * k / 32; return V(Math.sin(q) * r, Math.cos(q) * r); });
  return {
    G, fit: [58, 42], bad: (id) => ['dimer', 'hairpin', 'error'].includes(id), anchor: (id) => where.get(id) ?? null,
    draw(v, t) {
      where.clear(); const c = v.cycles, many = c > 0.02, ring = v.circle > 0.02; one.visible = !many && !ring; pile.visible = many && !ring; loop.visible = ring;
      if (ring) {
        const o = ease(v.circle), cut = 0.5 * (1 - o), R = 27, pb = v['primers.bound'] > 0.5, x = 0.35 + 1.9 * v.extend; kn.set([arc(R, -0.62, 0.62)]); un.set([arc(R, 0.62, Math.PI - cut), arc(R, -0.62, -Math.PI + cut)]); seam.visible = o > 0.8; seam.position.set(0, -R, 0); pa.forEach((s, k) => { const d = k ? -1 : 1; s.set(pb ? [arc(R - 5 * d, 0.3 * d, (0.3 + x) * d)] : []); heads[k].visible = pb; const q = (0.3 + x) * d, rr = R - 5 * d; heads[k].position.set(Math.sin(q) * rr, Math.cos(q) * rr, 0); heads[k].rotation.z = -q - d * Math.PI / 2; });
        where.set('known', V(0, R, 2)); where.set('unknown', V(R * Math.sin(-2), R * Math.cos(-2), 2)); if (o > 0.8) where.set('circle', V(0, -R, 2)); if (pb) { where.set('forward', arc(R - 5, 0.3, 0.6)[16]); where.set('reverse', arc(R + 5, -0.3, -0.6)[16]); } return;
      }
      if (many) {
        const n = 2 ** Math.round(c), cols = n > 8 ? 4 : n > 2 ? 2 : 1, rows = Math.ceil(n / cols), prev = 2 ** Math.max(0, Math.round(c) - 1);
        copies.forEach((g, k) => { g.visible = k < n; if (!g.visible) return; const show = k < prev ? 1 : ease((c - Math.floor(c - 0.001)) * 1.2); g.position.set(((k % cols) - (cols - 1) / 2) * (n > 8 ? 27 : 34), ((rows - 1) / 2 - Math.floor(k / cols)) * Math.min(12, 66 / rows), 0); g.scale.setScalar(0.24 * Math.max(0.01, show)); g.rotation.x = t * 0.3 + k; });
        where.set('copies', copies[Math.min(n - 1, cols - 1)].position.clone()); specks.forEach(({ m, k }) => { m.visible = v.errors > 0.03 && k < n; m.scale.setScalar(Math.max(0.001, v.errors)); m.position.copy(copies[k].position).add(V((k % 5) * 3 - 6, 0, 4)); }); if (v.errors > 0.5 && n > 3) where.set('error', specks[0].m.position); return;
      }
      const Y = 17 * ease(v.melt), wob = 0.08 * Math.sin(t * 0.6), up = (i: number, k: number): Pose => { const p = helix(i, k, wob + 0.4); p.s.y += Y; return p; }, dn = (i: number, k: number): Pose => { const p = helix(i, k, wob + 0.4); p.s.y -= Y; return p; };
      const inn = v['primers.inner'], fold = v['primers.folded'], on = Math.max(v['primers.bound'], v['primers.mispaired'], inn), dim = v['primers.each other'], bound = ease(Math.max(on, dim)), L = 2 * N + 1, grown = P + v.extend * (L - P) * Math.max(v['primers.bound'], inn), skip = inn > 0.5 ? 6 : 0;
      for (const i of ids) {
        top.get(i)!.pose(up(i, 1)); bot.get(i)!.pose(dn(i, -1)); b0.get(i)!.between(top.get(i)!, bot.get(i)!, 1 - clamp(v.melt * 4));
        const kf = i + N - skip, kr = N - i - skip, q = dn(i, 1), w = up(i, -1), far = 30 * (1 - bound);
        if (v['primers.mispaired'] > 0.3) { if (kf >= P - 2 && kf < P) q.s.add(V(1, 5 * (kf - P + 3), 3)); if (kr >= P - 2 && kr < P) w.s.add(V(-1, -5 * (kr - P + 3), 3)); }
        if (dim > 0.3) { const m = helix(kf - 2.5, 1, wob), r = helix(kr < P ? 2.5 - kr : 0, -1, wob); q.s.lerp(m.s, dim); q.q.slerp(m.q, dim); w.s.lerp(r.s, dim); w.q.slerp(r.q, dim); }
        q.s.y -= far; w.s.y += far; const sf = kf < 0 ? 0 : kf < P ? bound : clamp(grown - kf), sr = kr < 0 ? 0 : kr < P ? bound : clamp(grown - kr); fw.get(i)!.pose(q, sf); rv.get(i)!.pose(w, sr);
        const good = (k: number) => v['primers.mispaired'] > 0.3 && k >= P - 2 ? 0 : 1 - dim; b1.get(i)!.between(fw.get(i)!, bot.get(i)!, bound > 0.95 ? good(kf) : 0); b2.get(i)!.between(top.get(i)!, rv.get(i)!, bound > 0.95 ? good(kr) : 0);
      }
      S.t.set([ids.map((i) => top.get(i)!.position.clone())]); S.b.set([ids.map((i) => bot.get(i)!.position.clone())]);
      const line = (m: Map<number, Nt>, f: (i: number) => boolean) => [ids.filter((i) => f(i) && m.get(i)!.visible).map((i) => m.get(i)!.position.clone())]; S.f.set(line(fw, (i) => i + N - skip < P)); S.nf.set(line(fw, (i) => i + N - skip >= P - 1)); S.r.set(line(rv, (i) => N - i - skip < P)); S.nr.set(line(rv, (i) => N - i - skip >= P - 1));
      if (grown <= P + 0.05) { S.nf.set([]); S.nr.set([]); }
      const e = ease(v.enzyme), tipF = Math.min(N, -N + skip + Math.round(grown)); enz.forEach((m, k) => { m.visible = e > 0.02; m.scale.setScalar(Math.max(0.001, e)); m.position.set((-N + skip + Math.min(grown, L - skip)) * 3.38 * (k ? -1 : 1), k ? Y : -Y, -9); });
      const tl = ease(v.tail) * bound; tails.forEach((s, k) => { const a = (k ? rv.get(N) : fw.get(-N))!.position, d = k ? 1 : -1; s.set(tl > 0.03 && !skip && dim < 0.5 ? [[0, 1, 2, 3, 4].map((q) => a.clone().add(V(d * q * 2.6 * tl, -d * q * 1.7 * tl + Math.sin(q + t) * 0.5, 0)))] : []); }); if (tl > 0.5) where.set('tail', fw.get(-N)!.position.clone().add(V(-7, 4, 0)));
      hair.forEach((s, k) => { const x = k ? 14 : -14; s.set(fold > 0.05 ? [[...Array(25).keys()].map((q) => { const u = q / 24, a = u < 0.38 ? V(-1.9, -7 + 12 * u / 0.38) : u > 0.62 ? V(1.9, 5 - 12 * (u - 0.62) / 0.38) : V(-Math.cos((u - 0.38) / 0.24 * Math.PI) * 3.4, 5 + Math.sin((u - 0.38) / 0.24 * Math.PI) * 5.5); return a.multiplyScalar(ease(fold) * 0.95).add(V(x, -1 + Math.sin(t + k), 4)); })] : []); }); if (fold > 0.5) where.set('hairpin', V(14, 5, 5));
      where.set('template', top.get(-9)!.position); if (on > 0.6 && dim < 0.5) { where.set('forward', fw.get(-N + skip + 1)!.position); where.set('reverse', rv.get(N - skip - 1)!.position); where.set('end', fw.get(v.extend > 0.05 ? tipF - 1 : -N + skip + P - 1)!.position); } if (dim > 0.6) where.set('dimer', V(0, 0, 9)); if (v.extend > 0.4) where.set('new', fw.get(-2)!.position); if (e > 0.6) where.set('enzyme', enz[1].position.clone().add(V(0, 8, 9)));
    },
  };
}
