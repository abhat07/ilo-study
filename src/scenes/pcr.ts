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
  return {
    G, fit: [52, 42], bad: (id) => id === 'dimer', anchor: (id) => where.get(id) ?? null,
    draw(v, t) {
      where.clear(); const c = v.cycles, many = c > 0.02; one.visible = !many; pile.visible = many;
      if (many) {
        const n = 2 ** Math.round(c), cols = n > 8 ? 4 : n > 2 ? 2 : 1, rows = Math.ceil(n / cols), prev = 2 ** Math.max(0, Math.round(c) - 1);
        copies.forEach((g, k) => { g.visible = k < n; if (!g.visible) return; const show = k < prev ? 1 : ease((c - Math.floor(c - 0.001)) * 1.2); g.position.set(((k % cols) - (cols - 1) / 2) * (n > 8 ? 27 : 34), ((rows - 1) / 2 - Math.floor(k / cols)) * Math.min(12, 66 / rows), 0); g.scale.setScalar(0.24 * Math.max(0.01, show)); g.rotation.x = t * 0.3 + k; });
        where.set('copies', copies[Math.min(n - 1, cols - 1)].position.clone()); return;
      }
      const Y = 17 * ease(v.melt), wob = 0.08 * Math.sin(t * 0.6), up = (i: number, k: number): Pose => { const p = helix(i, k, wob + 0.4); p.s.y += Y; return p; }, dn = (i: number, k: number): Pose => { const p = helix(i, k, wob + 0.4); p.s.y -= Y; return p; };
      const on = Math.max(v['primers.bound'], v['primers.mispaired']), dim = v['primers.each other'], bound = ease(Math.max(on, dim)), L = 2 * N + 1, grown = P + v.extend * (L - P) * v['primers.bound'];
      for (const i of ids) {
        top.get(i)!.pose(up(i, 1)); bot.get(i)!.pose(dn(i, -1)); b0.get(i)!.between(top.get(i)!, bot.get(i)!, 1 - clamp(v.melt * 4));
        const kf = i + N, kr = N - i, q = dn(i, 1), w = up(i, -1), far = 30 * (1 - bound);
        if (v['primers.mispaired'] > 0.3) { if (kf >= P - 2 && kf < P) q.s.add(V(1, 5 * (kf - P + 3), 3)); if (kr >= P - 2 && kr < P) w.s.add(V(-1, -5 * (kr - P + 3), 3)); }
        if (dim > 0.3) { const m = helix(kf - 2.5, 1, wob), r = helix(kr < P ? 2.5 - kr : 0, -1, wob); q.s.lerp(m.s, dim); q.q.slerp(m.q, dim); w.s.lerp(r.s, dim); w.q.slerp(r.q, dim); }
        q.s.y -= far; w.s.y += far; const sf = kf < P ? bound : clamp(grown - kf), sr = kr < P ? bound : clamp(grown - kr); fw.get(i)!.pose(q, sf); rv.get(i)!.pose(w, sr);
        const good = (k: number) => v['primers.mispaired'] > 0.3 && k >= P - 2 ? 0 : 1 - dim; b1.get(i)!.between(fw.get(i)!, bot.get(i)!, bound > 0.95 ? good(kf) : 0); b2.get(i)!.between(top.get(i)!, rv.get(i)!, bound > 0.95 ? good(kr) : 0);
      }
      S.t.set([ids.map((i) => top.get(i)!.position.clone())]); S.b.set([ids.map((i) => bot.get(i)!.position.clone())]);
      const line = (m: Map<number, Nt>, f: (i: number) => boolean) => [ids.filter((i) => f(i) && m.get(i)!.visible).map((i) => m.get(i)!.position.clone())]; S.f.set(line(fw, (i) => i + N < P)); S.nf.set(line(fw, (i) => i + N >= P - 1)); S.r.set(line(rv, (i) => N - i < P)); S.nr.set(line(rv, (i) => N - i >= P - 1));
      if (grown <= P + 0.05) { S.nf.set([]); S.nr.set([]); }
      const e = ease(v.enzyme), tipF = Math.min(N, -N + Math.round(grown)), tipR = -tipF; enz.forEach((m, k) => { m.visible = e > 0.02; m.scale.setScalar(Math.max(0.001, e)); m.position.set((k ? tipR : -N + grown) * 3.38 * (k ? 1 : 1), k ? Y : -Y, -9); if (k) m.position.x = -(-N + grown) * 3.38; });
      where.set('template', top.get(-9)!.position); if (on > 0.6 && dim < 0.5) { where.set('forward', fw.get(-N + 1)!.position); where.set('reverse', rv.get(N - 1)!.position); where.set('end', fw.get(v.extend > 0.05 ? tipF - 1 : -N + P - 1)!.position); } if (dim > 0.6) where.set('dimer', V(0, 0, 9)); if (v.extend > 0.4) where.set('new', fw.get(-2)!.position); if (e > 0.6) where.set('enzyme', enz[1].position.clone().add(V(0, 8, 9)));
    },
  };
}
