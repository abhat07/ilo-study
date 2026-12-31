/** A gene, its mRNA and its protein, for what a mutation changes. */
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { BASE, Bonds, clamp, ease, type Family, helix, matte, Nt, OLD, PAIR, shadow, Strand, V, type V3 } from './kit';

export function gene(): Family {
  const G = new T.Group(), N = 22, seq = (i: number) => 'GATCCAGTACGTCAGTTCAGCTGACGATC'[(i + 58) % 29], where = new Map<string, V3>();
  const bone = matte(OLD), exon = matte('#cf8248'), intronM = matte('#8f8a80'), rnaM = matte('#c4577f'), hot = matte('#e8542f', { emissive: '#d9481f', emissiveIntensity: 0.35 }), tn = matte('#7b5bc4');
  const add = <M extends T.Object3D>(m: M) => { G.add(m); return m; };
  // DNA: a slim helix, its exons and intron shown by the colour of the backbone
  const dna = add(new T.Group()); dna.scale.setScalar(0.62); dna.position.y = 24;
  const parts = [0, 1, 2, 3, 4].map(() => ({ e: new Strand(exon), i: new Strand(intronM), t: new Strand(tn) })), back = new Strand(bone); parts.forEach((p) => dna.add(p.e, p.i, p.t)); dna.add(back);
  const a = new Map<number, Nt>(), b = new Map<number, Nt>(), h = new Map<number, Bonds>();
  for (let i = -N; i <= N; i++) { const x = new Nt(seq(i), bone), y = new Nt(PAIR[seq(i)], bone), z = new Bonds('GC'.includes(seq(i)) ? 3 : 2); a.set(i, x); b.set(i, y); h.set(i, z); dna.add(x, y, z); }
  const strip = (w: number, m: T.Material) => add(shadow(new T.Mesh(new RoundedBoxGeometry(w, 4.4, 4.4, 4, 1.6), m)));
  const left = strip(36, exon), right = strip(36, exon), mid = strip(18, intronM), cap = add(shadow(new T.Mesh(new T.SphereGeometry(2.9, 24, 16), rnaM))), tail = strip(12, rnaM), mark = strip(3.4, hot), ins = strip(8, hot);
  const ticks = [...Array(25).keys()].map(() => add(new T.Mesh(new T.BoxGeometry(0.35, 6, 5), new T.MeshBasicMaterial({ color: '#fff' }))));
  const AA = ['#5aa287', '#6d9ed0', '#d9b04a', '#b98bc9', '#7fb069'].map((c) => matte(c)), bead = new T.SphereGeometry(3, 28, 18), beads = [...Array(16).keys()].map((k) => add(shadow(new T.Mesh(bead, AA[(k * 3) % 5])))), extra = [0, 1].map(() => add(shadow(new T.Mesh(bead, hot)))), chain = add(new Strand(matte('#b7b1a5'), 0.8));
  return {
    G, fit: [58, 47], bad: (id) => ['change', 'effect', 'site', 'kept'].includes(id), anchor: (id) => where.get(id) ?? null,
    draw(v, t) {
      where.clear();
      const has = 1 - v['intron.none'], broken = v['intron.broken site'], tp = v['change.transposon'], one = v['change.one base'], insert = v['change.insertion'];
      const pose = (i: number, k: number) => helix(i, k, 0.12 * Math.sin(t * 0.6) + 0.4);
      for (let i = -N; i <= N; i++) { const inT = Math.abs(i) <= 7; a.get(i)!.pose(pose(i, 1)); b.get(i)!.pose(pose(i, -1)); h.get(i)!.between(a.get(i)!, b.get(i)!, 1); const lit = (one > 0.5 && i === 3) || (insert > 0.5 && i >= 1 && i <= 6) || (broken > 0.5 && i === -5); a.get(i)!.plate.material = lit || (tp > 0.5 && inT) ? (tp > 0.5 ? tn : hot) : BASEM[seq(i)]; }
      const run = (from: number, to: number) => { const o: V3[] = []; for (let i = from; i <= to; i++) o.push(pose(i, 1).s); return o; }, cutAt = 5;
      const middle = tp > 0.5 ? 't' : has > 0.5 ? 'i' : 'e'; parts[0].e.set([run(-N, -cutAt)]); parts[1].e.set([run(cutAt, N)]); for (const k of ['e', 'i', 't'] as const) parts[2][k].set(k === middle ? [run(-cutAt, cutAt)] : []);
      back.set([Array.from({ length: 2 * N + 1 }, (_, k) => pose(k - N, -1).s)]);
      const up = (i: number) => pose(i, 1).s.clone().multiplyScalar(0.62).add(V(0, 24, 0));
      where.set('gene', up(-17)); if (one + insert + tp > 0.5) where.set('change', up(tp > 0.5 ? 0 : 3)); if (has > 0.5) { where.set('intron', up(0)); where.set('site', up(-5)); where.set('exon', up(15)); }
      // mRNA: copied left to right out of the gene, then the intron loops out and the exons join
      const m = ease(v.mrna), sp = ease(v.spliced) * (has > 0.5 ? 1 : 0), wide = has > 0.5 ? 18 * (1 - sp) : 0, y = 1, grow = (q: T.Mesh, x: number, w: number, full: number, on = 1) => { const s = clamp((m * 100 - (x - w / 2 + 50)) / w); q.visible = s > 0.02 && on > 0.02; q.scale.set(Math.max(0.001, s) * w / full, on, on); q.position.set(x - w / 2 + w * s / 2, y, 0); };
      grow(left, -18 - wide / 2, 36, 36); grow(right, 18 + wide / 2, 36, 36); mid.visible = false;
      if (has > 0.5) { grow(mid, 0, 18, 18); if (sp > 0.01) { mid.position.set(0, y + 0.01 - 0, 12 * sp); mid.position.y = y + 9 * sp; mid.position.x = 24 * sp; mid.scale.setScalar(Math.max(0.001, 1 - sp)); mid.visible = sp < 0.97; } }
      const xL = -36 - wide / 2, xR = 36 + wide / 2; cap.visible = m > 0.1; cap.position.set(xL - 3, y, 0); grow(tail, xR + 6.5, 12, 12); tail.scale.y = tail.scale.z = 0.55;
      const site = tp > 0.5 ? 0 : 6; mark.visible = m > 0.7 && (one > 0.5 || broken > 0.5); mark.position.set(broken > 0.5 ? -wide / 2 + 1.7 : site + 3, y, 0.5); mark.scale.setScalar(1.06); ins.visible = m > 0.7 && insert > 0.5; ins.position.set(site, y, 0.5); ins.scale.setScalar(1.06);
      ticks.forEach((q, k) => { const x = -36 + k * 3; q.visible = v.codons > 0.05 && m > 0.95 && has < 0.5; q.position.set(x, y, 0.4); q.scale.y = Math.max(0.001, v.codons); });
      if (m > 0.6) { where.set('mrna', V(xL + 10, y - 2, 2)); if (has > 0.5 && sp < 0.3) where.set('kept', V(0, y - 2, 2)); if (v.codons > 0.5) where.set('codons', V(-7, y - 3, 2)); }
      // protein
      const p = v.protein * 17, short = v['effect.cut short'], two = v['effect.two extra'], X = (k: number) => (k - 7.5) * 6 + (k > 7 ? 6 : -6) * two, Yp = (k: number) => -23 + 2.2 * Math.sin(k * 0.9 + t * 0.5), link: V3[] = [];
      beads.forEach((q, k) => { const on = clamp(p - k) * (k > 6 ? 1 - short : 1); q.visible = on > 0.02; q.position.set(X(k), Yp(k), 0); q.scale.setScalar(Math.max(0.001, on)); q.material = k === 8 && v['effect.swapped'] > 0.5 ? hot : AA[(k * 3) % 5]; if (q.visible) { link.push(q.position.clone()); if (k === 7 && two > 0.9) link.push(V(-3 , Yp(7.3), 0), V(3, Yp(7.7), 0)); } });
      extra.forEach((q, k) => { q.visible = two > 0.05 && p > 9; q.position.set(k ? 3 : -3, Yp(7.3 + 0.4 * k), 0); q.scale.setScalar(Math.max(0.001, two)); }); chain.set([link]);
      if (p > 4) where.set('protein', V(X(2), Yp(2), 2)); if (p > 10 && v['effect.none'] < 0.5) where.set('effect', V(short > 0.5 ? X(6) : two > 0.5 ? 0 : X(8), Yp(7) - 1, 2));
    },
  };
}
const BASEM = Object.fromEntries(Object.entries(BASE).map(([k, c]) => [k, matte(c)]));
