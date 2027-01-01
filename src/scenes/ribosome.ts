/** Inside a ribosome, drawn cut open: mRNA below (5′ on the left), the E, P and A sites left to right, the protein growing out of the top. */
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { BASE, clamp, ease, type Family, matte, protein, shadow, Strand, V, type V3 } from './kit';

const D = 17, CODON = ['GCU', 'AUG', 'CAG', 'UUC', 'GGA', 'ACU', 'CUG'], HUE = ['#cf6b45', '#4fa088', '#dcab2f', '#8b77cf', '#5b9ac4', '#c4577f'];
export function ribosome(names: Record<string, string>): Family {
  const G = new T.Group(), where = new Map<string, V3>(), add = <M extends T.Object3D>(m: M) => { G.add(m); return m; }, ball = new T.SphereGeometry(1, 28, 20);
  const large = add(protein('large subunit', '#a9bfdc', 27)), small = add(protein('small subunit', '#dcc29a', 20)), line = add(new Strand(matte('#cf8248'), 1)), base = new RoundedBoxGeometry(3.4, 5.4, 3, 3, 0.9);
  const bases = Object.fromEntries(Object.entries(BASE).map(([k, c]) => [k, matte(c)])), codons = CODON.map((c, n) => [...c].map((b, k) => { const m = add(shadow(new T.Mesh(base, bases[b]))); return { m, x: (n - 1) * D + (k - 1) * 4.4 }; })), stops = [...'UAA'].map((b) => bases[b]), senseA = [...CODON[2]].map((b) => bases[b]);
  const trna = (c: string) => { const g = new T.Group(), s = new Strand(matte(c), 2.1), foot = [0, 1, 2].map((k) => { const m = shadow(new T.Mesh(new RoundedBoxGeometry(3.4, 3.4, 3, 3, 0.8), matte(c))); m.position.set((k - 1) * 4.4, 0, 0); return m; }); g.add(s, ...foot); add(g); return { g, s }; }, P = trna('#6fae8a'), A = trna('#6f9ccc'), W = trna('#c9503f');
  const shape = (tip: number): V3[][] => [[V(0, 2), V(0, 8), V(0.5, 13), V(tip * 0.35, 17), V(tip * 0.75, 19), V(tip, 21)], [V(0, 12), V(-tip * 0.5, 15), V(-tip * 0.75, 17.5)]]; P.s.set(shape(5)); A.s.set(shape(-5)); W.s.set(shape(-5));
  const beads = [...Array(9).keys()].map((k) => add(shadow(new T.Mesh(ball, matte(HUE[k % 6]))))), rf = add(protein(names.factor ?? 'factor', '#c4577f', 9));
  return {
    G, fit: [56, 46], bad: (id) => id === 'wrong' || id === 'stop', anchor: (id) => where.get(id) ?? null,
    draw(v, t) {
      where.clear(); const U = (k: string) => v[`units.${k}`], apart = ease(U('apart')), noLarge = ease(U('small only')), sh = ease(v.shift), mv = -D * sh, Y = -11;
      large.visible = noLarge < 0.98; large.scale.set(1.15, 0.64, 0.55).multiplyScalar(Math.max(0.001, 1 - noLarge)); large.position.set(5, 15 + 9 * apart, -24); small.scale.set(1.5, 0.62, 0.55); small.position.set(5, -21 - 6 * apart, -18);
      line.set([[...Array(15).keys()].map((k) => V(-58 + k * 8.3, Y - 3.4, 4))]); const stop = v.stop > 0.5; codons.forEach((c, n) => c.forEach((q, k) => { q.m.position.set(q.x + mv, Y, 4); q.m.visible = Math.abs(q.x + mv) < 56; if (n === 2) q.m.material = stop ? stops[k] : senseA[k]; }));
      const inP = ease(v.p), arr = v['a.arriving'], here = v['a.here'], wrong = v['a.wrong one'], aOn = Math.max(arr, here), bond = ease(v.bond) * here, free = ease(v.free);
      const sit = (q: typeof P, x: number, dy: number, on: number) => { q.g.visible = on > 0.02; q.g.position.set(x + mv, Y + 5 + dy, 5); q.g.scale.setScalar(Math.max(0.001, on)); }; sit(P, 0, 8 * clamp(sh * 2 - 1) + 22 * (1 - inP) + 24 * apart, inP); sit(A, D + 12 * arr, 15 * arr + 24 * (1 - Math.max(aOn, 0)), aOn); sit(W, D + 13 * wrong, 14 * wrong + 4 * Math.sin(t * 2) * wrong, wrong);
      const from = V(5 + mv, Y + 28 + 24 * apart, 5), to = V(D - 5 + mv, Y + 28, 5), hold = from.clone().lerp(to, bond), n = Math.round(v.chain), path = (k: number) => V(hold.x + 3.2 * Math.sin(k * 0.9 + 0.3), hold.y + k * 3.1, 5 + Math.cos(k * 0.9)).add(V(-24 * free, Math.sin(t) * free - 9 * free, 8 * free));
      beads.slice(0, 8).forEach((m, k) => { const on = inP * clamp(v.chain - k); m.visible = on > 0.02; m.scale.setScalar(2.35 * Math.max(0.001, on)); m.position.copy(path(k + (bond > 0 ? bond : 0))); }); const own = beads[8]; own.visible = Math.max(aOn, wrong) > 0.05; own.material = beads[wrong > 0.5 ? 0 : 5].material; own.scale.setScalar(2.35 * Math.max(aOn, wrong, 0.001)); own.position.copy((wrong > 0.5 ? W : A).g.position).add(V(-5, 23, 0));
      const at = { 'A site': V(D, Y + 15, 7), 'small subunit': V(-26, -18, 2), 'on the P tRNA': V(-8, Y + 17, 1) } as Record<string, V3>; let fo = 0; for (const [k, p] of Object.entries(at)) { const o = v[`factor.${k}`]; if (o > fo) { fo = o; rf.position.copy(p).add(V(0, 26 * (1 - ease(o)), 8 * (1 - ease(o)))); } } rf.visible = fo > 0.02; rf.scale.setScalar(Math.max(0.001, fo));
      if (apart < 0.4 && noLarge < 0.5) where.set('large', V(-20, 22, -10)); else if (noLarge < 0.5) where.set('large', V(-16, 30, -10)); where.set('small', V(-15, -25 - 6 * apart, -8)); where.set('mrna', V(-46, Y - 3.4, 5)); where.set('psite', V(0, Y - 3, 6)); where.set('asite', V(D, Y - 3, 6)); where.set('esite', V(-D, Y - 3, 6)); where.set('codon', V(D, Y - 3, 6)); if (stop) where.set('stop', V(D + mv, Y - 3, 6));
      if (inP > 0.6) { where.set('trna', V(mv, Y + 15, 7)); if (n > 0) where.set('chain', path(Math.max(0, n - 1))); } if (aOn > 0.6) where.set('trna2', A.g.position.clone().add(V(1, 10, 2))); if (wrong > 0.6) where.set('wrong', W.g.position.clone().add(V(1, 10, 2))); if (bond > 0.6) where.set('bond', own.position.clone().add(V(0, 2, 2))); if (fo > 0.6) where.set('factor', rf.position.clone().add(V(4, 0, 7))); 
    },
  };
}
