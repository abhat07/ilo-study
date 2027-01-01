/** Simple graphs in the same soft 3D look. Relative heights only: any number shown comes from the step's own words. */
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { clamp, ease, type Family, matte, random, shadow, Strand, V, type V3 } from './kit';

const W = 92, H = 50, X0 = -W / 2, Y0 = -26;
export function chart(names: Record<string, string>): Family {
  const G = new T.Group(), where = new Map<string, V3>(), COL = ['#4b8fd0', '#cf8248', '#4fa088', '#8b77cf'], grey = matte('#a49d90');
  const add = <M extends T.Object3D>(m: M) => { G.add(m); return m; }, box = (w: number, h: number, m: T.Material) => add(shadow(new T.Mesh(new RoundedBoxGeometry(w, h, 7, 4, 0.9), m)));
  const axis = add(new Strand(grey, 0.5)); axis.set([[V(X0, Y0 + H + 4), V(X0, Y0 + H / 2), V(X0, Y0)], [V(X0, Y0), V(0, Y0), V(X0 + W, Y0)]]);
  const count = Math.max(1, ['a', 'b', 'c', 'd'].filter((k) => names[k]).length), bars = COL.map((c) => box(13, 1, matte(c)));
  const cols = [...Array(41).keys()].map(() => add(shadow(new T.Mesh(new T.BoxGeometry(1, 1, 7), matte(COL[0]))))), hot = matte('#e8542f'), blue = matte(COL[0]);
  const l1 = add(new Strand(matte(COL[0]), 1.1)), l2 = add(new Strand(matte(COL[1]), 1.1)), curve = add(new Strand(matte(COL[2]), 1.2)), dash = add(new Strand(matte('#d9632f'), 0.35));
  const snp = [COL[0], '#8fa9c0'].map((c) => { const m = new T.InstancedMesh(new T.SphereGeometry(0.85, 14, 10), matte(c), 420); m.frustumCulled = false; return add(shadow(m)); }), rnd = random('snps'), HITS = [[0.27, 0.66], [0.61, 0.95]], SNPS = [...Array(640).keys()].map((k) => { const u = (k + rnd()) / 640, h = HITS.reduce((m, [x, top]) => Math.max(m, Math.abs(u - x) < 0.016 ? top * (1 - 0.75 * (Math.abs(u - x) / 0.016) ** 0.7) * (0.45 + 0.55 * rnd()) : 0), 0); return { u, h: Math.max(h, 0.02 + 0.3 * rnd() ** 2.2), c: Math.floor(u * 14) % 2, z: rnd() * 2 }; }), M4 = new T.Matrix4();
  HITS.forEach(([x, top]) => { for (let k = 0; k < 22; k++) { const q = k / 21; SNPS.push({ u: x + (rnd() - 0.5) * 0.03 * q, h: top * (1 - 0.72 * q), c: Math.floor(x * 14) % 2, z: 3 }); } });
  const TR = ['#4d9b5e', '#cf5b52', '#dcab2f', '#3a93a0'].map((c) => add(new Strand(matte(c), 0.75))), CALL = [0, 2, 1, 3, 3, 0, 1, 2, 0, 3, 1, 2];
  return {
    G, fit: [58, 40], bad: (id) => id === 'tail' || id === 'threshold', anchor: (id) => where.get(id) ?? null,
    draw(v) {
      where.clear(); const g = ease(v.grow), K = (k: string) => v[`kind.${k}`] > 0.5;
      where.set('x', V(X0 + W * 0.93, Y0)); where.set('y', V(X0, Y0 + H * 0.96));
      bars.forEach((b, k) => { const key = 'abcd'[k], h = Math.max(0.6, v[key] * H * g), x = X0 + W * (k + 0.5) / count; b.visible = K('bars') && k < count; b.scale.y = h; b.position.set(x, Y0 + h / 2 + 0.5, 0); if (b.visible) where.set(key, V(x, Y0 + h, 3)); });
      const sd = 0.09 + 0.13 * v.spread, mu = 0.42 + 0.2 * v.shift, bell = (u: number) => Math.exp(-((u - mu) ** 2) / (2 * sd * sd)) * Math.min(1, 0.14 / sd), cls = 1 + 5 * Math.round(v.steps);
      const two = v.twogenes > 0.5, fq = 0.5 + 0.5 * v.shift, share = (k: number) => [1, 4, 6, 4, 1][k] * fq ** k * (1 - fq) ** (4 - k); // two additive genes: 0 to 4 capital alleles
      cols.forEach((c, k) => { const n = two ? 5 : v.steps > 0.5 ? 9 : 41, u = (k + 0.5) / n, on = K('bell') && k < n; c.visible = on; if (!on) return; const h = Math.max(0.4, (two ? share(k) * 1.4 : bell(u)) * H * 0.95 * clamp(g * 1.8 - u * 0.8)); c.scale.set((W / n) * (two || cls > 1 ? 0.8 : 1.02), h, 1); c.position.set(X0 + W * u, Y0 + h / 2 + 0.4, 0); c.material = v.tail > 0.5 && u > mu + 1.1 * sd ? hot : blue; });
      if (K('bell') && g > 0.5) { where.set('top', V(X0 + W * mu, Y0 + bell(mu) * H * 0.95)); if (v.tail > 0.5) where.set('tail', V(X0 + W * (mu + 1.7 * sd), Y0 + 3, 4)); }
      const line = (p: number, q: number) => { const e = Math.max(0.02, g); return [0, 0.5, 1].map((u) => V(X0 + 8 + (W - 16) * u * e, Y0 + 3 + H * 0.88 * (p + (q - p) * u * e))); };
      l1.set(K('lines') ? [line(v.a, v.b)] : []); l2.set(K('lines') && v.c + v.d > 0.01 ? [line(v.c, v.d).map((p) => p.add(V(0, 0, 1)))] : []);
      if (K('lines') && g > 0.7) { where.set('line1', line(v.a, v.b)[2]); where.set('line2', line(v.c, v.d)[2]); }
      // a sequencing trace: one colour per base. Poor reads have a muddled start, several signals in one place, or a small second peak
      const messy = v['reading.messy start'], over = v['reading.overlapping'], minor = v['reading.small second peak'], at = (u: number, i: number, w = 0.0007) => Math.exp(-((u - (i + 0.5) / 12) ** 2) / w);
      const signal = (u: number, b: number) => CALL.reduce((h, c, i) => {
        const own = (c === b ? at(u, i) : 0) * (0.75 + 0.25 * Math.sin(i * 3)) * (i < 3 ? 1 - messy : 1);
        const mess = i < 3 ? messy * 0.42 * at(u, i + ((b * 7 + i * 3) % 5) * 0.2 - 0.4, 0.0016) * (0.6 + 0.4 * Math.sin(b * 2 + i)) : 0;
        const two = i > 3 && i < 9 ? over * ((c + 1) % 4 === b ? 0.72 : (c + 2) % 4 === b ? 0.5 : 0) * at(u, i + 0.12, 0.0011) : 0;
        return h + own + mess + two + (i === 6 && (c + 2) % 4 === b ? minor * 0.17 * at(u, i) : 0);
      }, 0);
      TR.forEach((s, b) => s.set(K('trace') && g > 0.05 ? [[...Array(181).keys()].filter((k) => k / 180 <= g).map((k) => V(X0 + 2 + (W - 4) * k / 180, Y0 + 2 + H * 0.8 * signal(k / 180, b), b))] : []));
      if (K('trace') && g > 0.7) { const i = messy > 0.5 ? 9 : over > 0.5 ? 5 : 6, p = V(X0 + 2 + (W - 4) * (i + 0.5) / 12, Y0 + 2 + H * 0.8 * (minor > 0.5 ? 0.17 : 0.6), 4); where.set('peak', p); where.set('top', p); if (messy > 0.5) where.set('mess', V(X0 + 2 + (W - 4) * 0.12, Y0 + 2 + H * 0.3, 4)); }
      // measured curves: qPCR, its melt curve, decay, a daily rhythm, and a polysome profile. a and b say how the two samples differ
      const plot = (fn: (u: number) => number, z = 0) => [[...Array(97).keys()].filter((k) => k / 96 <= Math.max(0.04, g)).map((k) => V(X0 + 2 + (W - 4) * k / 96, Y0 + 2 + H * 0.88 * fn(k / 96), z))], at2 = (fn: (u: number) => number, u: number) => V(X0 + 2 + (W - 4) * u, Y0 + 2 + H * 0.88 * fn(u), 2), TH = 0.16;
      const gauss = (u: number, m: number, w: number) => Math.exp(-((u - m) ** 2) / (2 * w * w)), mid = (q: number) => 0.9 - 0.5 * q, amp = (q: number) => (u: number) => 0.02 + 0.84 / (1 + Math.exp(-(u - mid(q)) * 24)), cross = (q: number) => mid(q) - Math.log(0.84 / (TH - 0.02) - 1) / 24;
      const pair = (fa: (u: number) => number, fb: (u: number) => number) => { l1.set(plot(fa)); l2.set(v.b > 0.01 ? plot(fb, 1.5) : []); };
      if (K('amplification')) { const fa = amp(v.a), fb = amp(v.b); pair(fa, fb); if (g > 0.9) { where.set('line1', at2(fa, mid(v.a) + 0.03)); if (v.b > 0.01) where.set('line2', at2(fb, mid(v.b) + 0.03)); where.set('ct', at2(fa, cross(v.a))); if (v.b > 0.01) where.set('ct2', at2(fb, cross(v.b))); where.set('rising', at2(fa, mid(v.a) - 0.02)); if (v.a > 0.3) where.set('plateau', at2(fa, 0.96)); } where.set('threshold', V(X0 + W * 0.1, Y0 + 2 + H * 0.88 * TH)); if (v.c > 0.5) { curve.set(plot(() => 0.02, 3)); if (g > 0.9) where.set('flat', at2(() => 0.02, 0.9)); } }
      if (K('melt')) { const fa = (u: number) => 0.04 + 0.84 * v.a * gauss(u, 0.72, 0.035) + 0.5 * v.b * gauss(u, 0.4, 0.06); l1.set(plot(fa)); l2.set([]); if (g > 0.8) { if (v.a > 0.05) where.set('peak', at2(fa, 0.72)); if (v.b > 0.05) where.set('extra', at2(fa, 0.4)); } }
      if (K('decay')) { const fa = (u: number) => 0.92 * Math.exp(-u * 5 * v.a), fb = (u: number) => 0.92 * Math.exp(-u * 5 * v.b); pair(fa, fb); if (g > 0.9) { where.set('line1', at2(fa, 0.55)); if (v.b > 0.01) where.set('line2', at2(fb, 0.8)); if (v.a > 0.14) where.set('half', at2(fa, Math.LN2 / (5 * v.a))); } }
      if (K('rhythm')) { const w = (q: number) => (u: number) => 0.45 - 0.4 * q * Math.cos(u * 6 * Math.PI), fa = w(v.a), fb = w(v.b - 0.02); pair(fa, fb); if (g > 0.9) { where.set('line1', at2(fa, 0.5)); if (v.b > 0.01) where.set('line2', at2(fb, 0.83)); } }
      if (K('polysome')) { const fa = (u: number) => 0.05 + 0.5 * Math.exp(-u * 26) + 0.16 * gauss(u, 0.2, 0.018) + 0.24 * gauss(u, 0.28, 0.02) + (0.85 - 0.3 * v.a) * gauss(u, 0.39, 0.024) + v.a * 0.72 * [0.54, 0.64, 0.73, 0.81, 0.88].reduce((h, m, i) => h + (1 - i * 0.1) * gauss(u, m, 0.022), 0); l1.set(plot(fa)); l2.set([]); if (g > 0.9) { where.set('free', at2(fa, 0.02)); where.set('subunits', at2(fa, 0.28)); where.set('mono', at2(fa, 0.39)); if (v.a > 0.1) where.set('poly', at2(fa, 0.64)); } }
      const man = K('manhattan'); snp.forEach((m, c) => { m.visible = man; if (!man) return; let n = 0; for (const s of SNPS) if (s.c === c && s.u <= g + 0.001) m.setMatrixAt(n++, M4.makeTranslation(X0 + 2 + (W - 4) * s.u, Y0 + 2 + H * 0.88 * s.h, s.z)); m.count = n; m.instanceMatrix.needsUpdate = true; }); if (man) { where.set('threshold', V(X0 + W * 0.1, Y0 + H * 0.5)); if (g > 0.7) where.set('peak', V(X0 + 2 + (W - 4) * 0.61, Y0 + 2 + H * 0.88 * 0.95, 3)); }
      const f = K('curve') ? (u: number) => u ** 3 * 0.95 : (u: number) => 0.08 + 0.06 * Math.sin(u * 21) + 0.8 * Math.exp(-((u - 0.6) ** 2) / 0.006);
      const on = K('curve') || K('peak'), flat = K('amplification') && v.c > 0.5, pts = [...Array(61).keys()].filter((k) => k / 60 <= Math.max(0.05, g)).map((k) => V(X0 + 2 + (W - 4) * k / 60, Y0 + 2 + H * f(k / 60))); if (!flat) curve.set(on ? [pts] : []); const dh = K('peak') || man ? H * 0.5 : 2 + H * 0.88 * TH; dash.set(K('peak') || man || K('amplification') ? [...Array(15).keys()].map((k) => [V(X0 + W * k / 15, Y0 + dh), V(X0 + W * (k + 0.55) / 15, Y0 + dh)]) : []);
      if (K('peak')) { where.set('threshold', V(X0 + W * 0.12, Y0 + H * 0.5)); if (g > 0.7) where.set('peak', V(X0 + 2 + (W - 4) * 0.6, Y0 + 2 + H * f(0.6))); } if (K('curve') && g > 0.7) where.set('top', pts[pts.length - 1]);
    },
  };
}
