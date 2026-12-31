/** One or two groups of individuals. Colour is an allele, or two halves for a genotype. */
import * as T from 'three';
import { clamp, ease, type Family, matte, random, shadow, V, type V3 } from './kit';

const N = 40;
export function population(): Family {
  const G = new T.Group(), where = new Map<string, V3>(), A = matte('#d98a4e'), B = matte('#4b8fd0'), half = [new T.SphereGeometry(2.7, 28, 20, 0, Math.PI), new T.SphereGeometry(2.7, 28, 20, Math.PI, Math.PI)];
  const group = (seed: string) => { const r = random(seed), at: V3[] = []; let tries = 0; while (at.length < N && tries++ < 9000) { const a = r() * 6.283, q = Math.sqrt(r()) * 25, p = V(Math.cos(a) * q, Math.sin(a) * q); if (at.every((o) => o.distanceTo(p) > 6.1 - tries * 0.0002)) at.push(p); } const who = at.map((p, k) => { const g = new T.Group(), h = half.map((x) => { const m = shadow(new T.Mesh(x, A)); g.add(m); return m; }); G.add(g); return { g, h, p, u: (k * 0.618034 + 0.13) % 1, w: (k * 0.7548777 + 0.41) % 1, s: ((k * 0.569840 + 0.07) % 1), ph: r() * 6.28 }; }); const dish = new T.Mesh(new T.CircleGeometry(30.5, 80), new T.MeshStandardMaterial({ color: '#8f8778', transparent: true, opacity: 0.14 })); dish.position.z = -4; G.add(dish); return { who, dish }; };
  const one = group('north'), two = group('south'), wall = shadow(new T.Mesh(new T.BoxGeometry(3, 60, 9), matte('#8a8275'))); G.add(wall);
  const movers = [...Array(6).keys()].map((k) => { const m = shadow(new T.Mesh(new T.SphereGeometry(2.7, 28, 20), k % 2 ? B : A)); G.add(m); return m; });
  return {
    G, fit: [66, 37], bad: () => false, anchor: (id) => where.get(id) ?? null,
    draw(v, t) {
      where.clear(); const tw = ease(v.two), gen = v.genotypes > 0.5;
      const paint = (g: typeof one, x: number, f: number, size: number, on: number, id: string) => {
        g.dish.visible = on > 0.02; g.dish.position.x = x; g.dish.scale.setScalar(Math.max(0.001, on)); if (on > 0.5) where.set(id, V(x, -29, 0)); const FIS = 0.85 * v.inbred;
        // two alleles a head: the second repeats the first when inbred, otherwise it is drawn at random
        g.who.forEach((q) => { const keep = clamp((size * 1.03 - q.s) * 60) * on; q.g.visible = keep > 0.02; if (!q.g.visible) return; q.g.scale.setScalar(keep); q.g.position.set(x + q.p.x + 0.7 * Math.sin(t * 0.8 + q.ph), q.p.y + 0.7 * Math.cos(t * 0.7 + q.ph), 0); q.g.rotation.set(0.2, gen ? 0.25 * Math.sin(t * 0.6 + q.ph) - Math.PI / 2 + Math.PI / 2 : 0, 0);
          const a = q.u < f, b = gen ? (q.w < FIS ? a : ((q.w - FIS) / (1 - FIS)) < f) : a; q.h[0].material = a ? A : B; q.h[1].material = b ? A : B; q.g.rotation.y += gen ? Math.PI / 2 : 0; const c = q.g.position.clone().add(V(0, 0, 2.7)); if (keep > 0.8) { if (a && b) where.has('orange') || where.set('orange', c); else if (!a && !b) where.has('blue') || where.set('blue', c); else if (gen) where.has('hetero') || where.set('hetero', c); } });
      };
      paint(one, -33 * tw, v.freq, v.size, 1, 'pop1'); paint(two, 33, v.freq2, v.size2, tw, 'pop2');
      wall.visible = v.barrier > 0.02 && tw > 0.5; wall.scale.y = Math.max(0.001, ease(v.barrier)); if (wall.visible && v.barrier > 0.5) where.set('barrier', V(0, 24, 4));
      const both = v['migrate.both ways'], mv = Math.max(both, v['migrate.one way']); movers.forEach((m, k) => { const back = k % 2 === 1, f = (t * 0.16 + k / 6) % 1, on = mv * tw * (back ? both : 1) * clamp(Math.min(f, 1 - f) * 9); m.visible = on > 0.02; m.scale.setScalar(Math.max(0.001, on)); m.material = back ? (v.freq2 > 0.5 ? A : B) : v.freq > 0.5 ? A : B; const x = -22 + 44 * f; m.position.set(back ? -x : x, (k - 2.5) * 5 + 5 * Math.sin(f * 3.14), 6); }); if (mv > 0.5) where.set('migrant', V(0, 9, 6));
    },
  };
}
