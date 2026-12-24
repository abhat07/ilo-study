// The Quetzalcoatlus on the ground: it walks on its feet and knuckles, with each wing folded up along the outside of the arm. Everything but the wing finger is walk4.ts. No drawing code.
import { add, basis, cross, dot, mul, norm, qinv, qmul, rot, sub, type Command, type Joint, type V } from './motion.ts';
import { Walker4, type Gait4 } from './walk4.ts';

/** Turn that lays one direction on another, keeping its own sideways axis as level as it was. */
const aim = (a: V, b: V, side: V) => { const z = (d: V) => norm(cross(d, cross(side, d))); return qmul(basis(norm(b), z(norm(b))), qinv(basis(norm(a), z(norm(a))))); };

export class Stalker extends Walker4 {
  private readonly wings: { n: string; fore: string; hand: string; root: V; dir: V; by: V; side: number; gap: number }[];

  constructor(joints: Joint[], seed: number, gait: Gait4) {
    super(joints, seed, gait); const P = (n: string) => joints[this.names[n]].pos;
    this.wings = ['L', 'R'].map((s) => { const root = P('wing' + s), tip = P('wingtip' + s), E = P('fore' + s), dir = sub(tip, root), k = (E[1] - root[1]) / dir[1], H = P('hand' + s), side = H[2] > 0 ? 1 : -1; return { side, gap: (root[2] + (dir[2] * (H[1] - root[1])) / dir[1] - H[2]) * side, n: 'wing' + s, fore: 'fore' + s, hand: 'hand' + s, root: sub(root, P('hand' + s)), dir, by: sub(add(root, [dir[0] * k, dir[1] * k, dir[2] * k]), E) }; });
  }

  protected pose(cmd: Command) {
    super.pose(cmd); const { names: N } = this, chest = this.wq[N.spine3];
    for (const w of this.wings) { // the long finger hinges at the knuckle and always lies just outside the elbow, whatever the palm bone does
      const h = this.wq[N[w.hand]], from = add(this.wp[N[w.hand]], rot(h, w.root)), to = add(this.wp[N[w.fore]], rot(chest, w.by));
      const wrist = this.wp[N[w.hand]], out = rot(chest, [0, 0, w.side]), k = Math.max(0.3, (wrist[1] - from[1]) / (to[1] - from[1])), short = w.gap - dot(sub(add(from, mul(sub(to, from), k)), wrist), out);
      if (short > 0) for (let i = 0; i < 3; i++) to[i] += (out[i] * short) / k; // when the arm leans, the wrist can stand out further than the elbow
      this.set(w.n, qmul(qinv(h), aim(w.dir, sub(to, from), [0, 0, 1])));
    }
    this.fk(N.wingL);
  }
}
