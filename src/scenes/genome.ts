/** Chromosomes drawn as strips of blocks. */
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { clamp, ease, type Family, matte, random, shadow, V, type V3 } from './kit';

const N = 14, W = 6.7, GEO = new RoundedBoxGeometry(6.1, 7.2, 7.2, 4, 1.3), AT = 5; GEO.userData.keep = true;
const HUE = ['#d79a63', '#6f9ccc', '#8fb58a', '#a898cf'];
export function genome(): Family {
  const G = new T.Group(), where = new Map<string, V3>(), M = HUE.map((c) => matte(c)), pale = HUE.map((c) => matte('#' + new T.Color(c).lerp(new T.Color('#fff'), 0.35).getHexString())), red = matte('#c9503f'), new3 = ['#4fa088', '#8b77cf', '#dcab2f'].map((c) => matte(c)), rep = matte('#7b5bc4'), flagM = matte('#dcab2f'), add = <X extends T.Object3D>(m: X) => { G.add(m); return m; }, mesh = (g: T.BufferGeometry, m: T.Material) => add(shadow(new T.Mesh(g, m)));
  const strips = [0, 1, 2, 3].map(() => [...Array(N).keys()].map(() => mesh(GEO, M[0]))), extra = [0, 1, 2].map(() => mesh(GEO, red)), pole = new T.CylinderGeometry(0.35, 0.35, 8, 10), flag = new T.SphereGeometry(1.8, 20, 14), flags = [1, 4, 8, 12].map((k) => ({ k, a: mesh(pole, flagM), b: mesh(flag, flagM) }));
  const r = random('reads'), bar = new RoundedBoxGeometry(1, 2.3, 2.3, 3, 0.45), rm = [matte('#4fa088'), matte('#77b8a5')], short = [...Array(26).keys()].map((k) => ({ m: mesh(bar, rm[k % 2]), u: (k % 13) / 12.4, row: Math.floor(k / 13) * 2 + (k % 2), w: 11 + 3 * r() })), long = [...Array(4).keys()].map((k) => ({ m: mesh(bar, rm[k % 2]), u: [0.24, 0.66, 0.44, 0.8][k], row: k, w: [44, 50, 58, 34][k] }));
  return {
    G, fit: [58, 38], bad: (id) => id === 'gap', anchor: (id) => where.get(id) ?? null,
    draw(v, t) {
      where.clear(); const n = Math.max(1, v.copies), rd = Math.max(v['reads.short'], v['reads.long']), dup = v.duplicate * clamp(v.target * 3), wide = N + dup, X = (i: number) => (i - (wide - 1) / 2) * W * Math.min(1, 15 / wide), sq = Math.min(1, 15 / wide), pitch = n > 2 ? 15 : 21, top = (n - 1) / 2 * pitch + 13 * rd, cr = ease(v.cross);
      strips.forEach((s, k) => { const on = clamp(n - k), y = top - k * pitch; s.forEach((m, i) => {
        m.visible = on > 0.02; if (!m.visible) return; const inv = v.invert > 0.02 && k === 0 && i >= 8 && i <= 11, tg = i === AT && v.target > 0.5, own = v.differ > 0.5 ? k : 0, sw = cr > 0.5 && k < 2 && i >= 7 ? 1 - own : own; let slot = i > AT ? i + dup : i; if (inv) { const c = 9.5 + dup, a = Math.PI * ease(v.invert); slot = c + (i - 9.5) * Math.cos(a); m.position.z = 9 * Math.sin(a) * Math.sign(i - 9.5); } else m.position.z = 0;
        m.position.x = X(slot) + (v.broken > 0.02 ? (Math.floor(i / 3.5) - 1.5) * 5 * ease(v.broken) : 0); m.position.y = y + (v.broken > 0.02 ? 3 * ease(v.broken) * Math.sin(Math.floor(i / 3.5) * 2.4 + t * 0.6) : 0) + (cr > 0.02 && cr < 0.98 && k < 2 && i >= 7 && v.differ > 0.5 ? (k ? 1 : -1) * pitch * (cr < 0.5 ? cr : cr - 1) : 0); m.scale.set(sq * on, on, on);
        m.material = tg ? red : v.repeats > 0.5 && [1, 3, 8, 10, 13].includes(i) ? rep : (inv ? i === 8 || i === 9 : i % 2 === 0) ? M[sw] : pale[sw]; }); if (on > 0.5) where.set(k ? 'second' : 'first', V(X(0), y, 4)); if (!k) { const e = strips[0]; where.set('strip', V(X(12 + dup), y, 4)); if (v.target > 0.5) where.set('target', e[AT].position.clone().setZ(4)); if (v.repeats > 0.5) where.set('repeat', e[10].position.clone().setZ(4)); if (v.invert > 0.6) where.set('invert', V(X(9.5 + dup), y, 4)); if (v.broken > 0.5) where.set('fragments', e[11].position.clone().setZ(4)); } });
      extra.forEach((m, k) => { const on = clamp(dup - k); m.visible = on > 0.02; m.scale.set(sq * Math.max(0.001, on), Math.max(0.001, on), Math.max(0.001, on)); m.position.set(X(AT + 1 + k), top + 12 * (1 - ease(on)), 0); m.material = v.diverge > 0.5 ? new3[k] : red; if (on > 0.6 && !k) where.set('copy', m.position.clone().setZ(4)); });
      flags.forEach((f, q) => { const on = ease(v.marker); f.a.visible = f.b.visible = on > 0.02; const x = X(f.k > AT ? f.k + dup : f.k); f.a.position.set(x, top + 7, 0); f.b.position.set(x, top + 11, 0); f.a.scale.setScalar(Math.max(0.001, on)); f.b.scale.setScalar(Math.max(0.001, on)); if (q === 2 && on > 0.5) where.set('marker', f.b.position); });
      if (cr > 0.6) where.set('cross', V(X(6.5), top - pitch / 2, 2)); const span = wide * W * sq, y0 = top - (n - 1) * pitch - 11, inGap = (x: number, w: number) => v.gap > 0.5 && x - w / 2 < X(8.6) && x + w / 2 > X(7.4);
      for (const [list, on, isLong] of [[short, v['reads.short'], false], [long, v['reads.long'], true]] as const) list.forEach((q, k) => { const x = -span / 2 + q.w / 2 + (span - q.w) * Math.min(1, q.u), o = clamp(on * 1.7 - k * (isLong ? 0.15 : 0.027)) * (!isLong && inGap(x, q.w) ? 0 : 1); q.m.visible = o > 0.02; q.m.scale.set(q.w, Math.max(0.001, o), Math.max(0.001, o)); q.m.position.set(x, y0 - q.row * 3.9 - 14 * (1 - ease(o)), 0); });
      if (rd > 0.6) { where.set('reads', V(-span / 2 + 9, y0 - (v['reads.long'] > 0.5 ? 0 : 7.8), 2)); if (v.gap > 0.5) where.set('gap', V(X(8), y0 - 4, 1)); }
    },
  };
}
