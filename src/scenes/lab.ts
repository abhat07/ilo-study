/** Gel, plate and tube, seen a little from above. */
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { clamp, ease, type Family, matte, random, shadow, V, type V3 } from './kit';

const LANES: [number, number][][] = [[[0.15, 1], [0.3, 1], [0.45, 1], [0.62, 1], [0.8, 1]], [[0.36, 1.3], [0.2, 0.8], [0.58, 0.9], [0.75, 0.7]], [[0.22, 1], [0.7, 0.9], [0.42, 0.8], [0.55, 0.7]], [[0.55, 1.2], [0.3, 0.8], [0.68, 0.8]]]; // how far down, how bright
export function lab(): Family {
  const G = new T.Group(), gel = new T.Group(), plate = new T.Group(), tube = new T.Group(), sheet = new T.Group(), where = new Map<string, V3>(); G.add(gel, plate, tube, sheet); G.rotation.x = -0.42;
  const box = (g: T.Group, w: number, h: number, d: number, m: T.Material, r = 1) => { const x = shadow(new T.Mesh(new RoundedBoxGeometry(w, h, d, 4, r), m)); g.add(x); return x; }, glass = (c: string, o: number) => matte(c, { transparent: true, opacity: o, depthWrite: false, roughness: 0.2 });
  // gel: wells at the top, bands run down
  box(gel, 66, 58, 5, matte('#3d4b66')).position.z = -2.5; const band = new T.MeshStandardMaterial({ color: '#ff9d5c', emissive: '#ff8a3d', emissiveIntensity: 0.9 }), bandG = new RoundedBoxGeometry(9.5, 1.9, 1, 3, 0.45);
  const wellM = new T.MeshBasicMaterial({ color: '#1d2536' }), lanes = LANES.map((l, k) => { const x = (k - 1.5) * 15, w = new T.Mesh(new T.PlaneGeometry(10, 2.6), wellM); w.position.set(x, 25, 0.15); gel.add(w); return l.map(([y, s]) => { const m = new T.Mesh(bandG, band); gel.add(m); return { m, x, y, s }; }); });
  const smear = new T.Mesh(new T.PlaneGeometry(9.5, 40), new T.ShaderMaterial({ transparent: true, uniforms: { a: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u; uniform float a; void main(){float s=smoothstep(0.,.3,u.y)*smoothstep(1.,.75,u.y); gl_FragColor=vec4(1.,.62,.36,s*a*.8);}' })); smear.position.set(7.5, 0, 0.6); gel.add(smear);
  // plate
  const agar = shadow(new T.Mesh(new T.CylinderGeometry(29, 29, 4, 96), matte('#e6cf9c'))), wall = new T.Mesh(new T.CylinderGeometry(31, 31, 8, 96, 1, true), glass('#9fb4c6', 0.4)); agar.rotation.x = wall.rotation.x = Math.PI / 2; agar.position.z = -2; (wall.material as T.Material).side = T.DoubleSide; const lip = new T.Mesh(new T.TorusGeometry(31, 0.7, 12, 96), matte('#b9c8d4')); lip.position.z = 4; plate.add(agar, wall, lip);
  const white = matte('#f7f3ea'), blue = matte('#3f73c4'), hole = matte('#fbf3dc'), r = random('plate'), spots: { m: T.Mesh; x: number; y: number; s: number; b: boolean; keep: boolean }[] = [], ball = new T.SphereGeometry(1, 24, 16);
  while (spots.length < 34) { const x = (r() * 2 - 1) * 25, y = (r() * 2 - 1) * 25; if (x * x + y * y > 640 || spots.some((q) => (q.x - x) ** 2 + (q.y - y) ** 2 < 36)) continue; const m = shadow(new T.Mesh(ball, white)); plate.add(m); spots.push({ m, x, y, s: 1.5 + r() * 0.8, b: r() < 0.62, keep: spots.length % 6 === 0 }); }
  const lawn = new T.Mesh(new T.CircleGeometry(28.6, 96), matte('#b79f68')); lawn.position.z = 0.1; plate.add(lawn);
  // the membrane lifted off a gel or plate, with the probe's signal
  const paper = matte('#f3efe6', { side: T.DoubleSide }), sq = new T.Mesh(new RoundedBoxGeometry(66, 58, 0.8, 3, 0.35), paper), rd = new T.Mesh(new T.CylinderGeometry(29, 29, 0.8, 96), paper); rd.rotation.x = Math.PI / 2; for (const m of [sq, rd]) { shadow(m); sheet.add(m); } const ink = matte('#26221d'), sig = [...Array(3).keys()].map(() => { const m = new T.Mesh(ball, ink); sheet.add(m); return m; });
  // tube
  const prof = [[0, -30], [2, -29.5], [4, -26], [9.5, -8], [10.5, -4], [10.5, 24], [12.5, 25], [12.5, 27]].map(([x, y]) => new T.Vector2(x, y)), shell = new T.Mesh(new T.LatheGeometry(prof, 64), glass('#a9bccb', 0.35)); (shell.material as T.Material).side = T.DoubleSide; tube.add(shell);
  const liq = [[0, -29], [1.6, -28.5], [3.6, -25.6], [9, -8], [9.9, -4], [9.9, 0], [0, 0]].map(([x, y]) => new T.Vector2(x, y)), lowM = matte('#8fb8d8', { transparent: true, opacity: 0.75 }), topM = matte('#e8d9a8', { transparent: true, opacity: 0.8 }), low = new T.Mesh(new T.LatheGeometry(liq, 64), lowM), upper = new T.Mesh(new T.CylinderGeometry(9.9, 9.9, 13, 64), topM); upper.position.y = 6.5; tube.add(low, upper);
  const dots = [...Array(26).keys()].map((k) => { const m = shadow(new T.Mesh(ball, matte(k % 3 ? '#cf8248' : '#8b77cf'))); tube.add(m); m.userData = { a: r() * 6.28, h: r(), d: r() }; return m; }), hotC = new T.Color('#e88a5e'), coolC = new T.Color('#8fb8d8'); tube.rotation.x = 0.3;
  // microarray: a glass slide with a grid of known sequences; the brighter the spot, the more labelled cDNA has stuck
  const chip = new T.Group(); G.add(chip); box(chip, 92, 50, 2.5, matte('#2f3b52')).position.z = -1.3; const CX = 12, CY = 6, pads = [...Array(CX * CY).keys()].map((k) => { const m = new T.Mesh(ball, matte('#55627c', { emissive: '#ffb14a', emissiveIntensity: 0 })); chip.add(m); m.position.set((k % CX - (CX - 1) / 2) * 7, (Math.floor(k / CX) - (CY - 1) / 2) * 7.2, 0.2); m.scale.set(2.3, 2.3, 0.7); return { m, b: k === 19 ? 1 : k === 33 ? 0.12 : r() ** 2 }; }), OFF = new T.Color('#55627c'), LIT = new T.Color('#ffb14a');
  const float = [...Array(18).keys()].map((k) => { const m = new T.Mesh(ball, matte('#ffb14a', { emissive: '#ff9a2a', emissiveIntensity: 0.6 })); chip.add(m); m.scale.setScalar(1); return { m, to: pads[(k * 11 + 5) % pads.length], x: (r() - 0.5) * 80, y: 14 + r() * 20 }; });
  return {
    G, fit: [56, 45], bad: () => false, anchor: (id) => where.get(id) ?? null,
    draw(v, t) {
      where.clear(); const K = (k: string) => v[`kind.${k}`] > 0.5, lift = ease(v.transfer); gel.visible = K('gel'); plate.visible = K('plate'); tube.visible = K('tube'); chip.visible = K('microarray'); sheet.visible = lift > 0.02 && !K('tube') && !K('microarray'); const sc = 1 - 0.36 * lift; gel.scale.setScalar(sc); plate.scale.setScalar(sc); gel.position.x = plate.position.x = -25 * lift;
      const put = (id: string, p: V3, g: T.Object3D) => where.set(id, g.localToWorld(p.clone())); G.updateMatrixWorld(true);
      if (K('gel')) {
        const one = v['sizes.one band'], many = v['sizes.many bands'] > 0.5, no = v['sizes.no band'] > 0.5, rna = v['sizes.two bands'] + v['sizes.two bands over a smear'] > 0.5, faint = v['sizes.two bands over a smear'], sm = v['sizes.smear'], run = ease(v.run);
        lanes.forEach((l, k) => l.forEach((b, j) => { const vis = k === 0 || (rna ? j < 2 : no ? false : one > 0.5 ? j === 0 : sm > 0.5 ? k === 1 && j === 0 : many || j < [9, 1, 2, 1][k]), y = rna && k ? [0.3, 0.52][j] : one > 0.5 && k ? 0.45 : b.y; b.m.visible = vis; b.m.position.set(b.x, 24 - 46 * y * run - 1, 0.4); b.m.scale.set(1, b.s, 1); })); smear.visible = sm > 0.5 || faint > 0.02; smear.scale.y = Math.max(0.05, run); smear.position.y = 24 - 23 * run; (smear.material as T.ShaderMaterial).uniforms.a.value = Math.max(sm, faint * 0.45);
        put('wells', V(7.5, 25, 1), gel); if (run > 0.5) { if (rna) { put('large', V(-7.5, 9.2, 1), gel); put('small', V(-7.5, -0.9, 1), gel); } else { put('small', V(-22.5, -14, 1), gel); put('large', V(-22.5, 16, 1), gel); } if (sm > 0.5 || faint > 0.5) put('smear', V(7.5, -8, 1), gel); put('ladder', V(-22.5, 3, 1), gel); }
      }
      if (K('plate')) {
        const g = ease(v.grown), pl = v['spots.plaques'] > 0.5, bw = v['spots.blue and white'] > 0.5; lawn.visible = pl; let w: V3 | null = null, bl: V3 | null = null;
        spots.forEach((s) => { const k = g * (v.few > 0.5 && !s.keep ? 1 - v.few : 1); s.m.visible = k > 0.02; s.m.material = pl ? hole : bw && s.b ? blue : white; s.m.position.set(s.x, s.y, 0.2); s.m.scale.set(s.s * k + 0.001, s.s * k + 0.001, pl ? 0.12 : s.s * 0.5 * k + 0.001); if (s.m.visible) { if (bw && s.b) bl ??= s.m.position; else w ??= s.m.position; } });
        put('plate', V(-22, -19, 2), plate); if (g > 0.5) { if (w) put(pl ? 'plaque' : bw ? 'white' : 'spot', w, plate); if (bl) put('blue', bl, plate); }
      }
      if (K('microarray')) { const h = ease(v.bound); pads.forEach((q) => { const m = q.m.material as T.MeshPhysicalMaterial, x = h * q.b; m.color.copy(OFF).lerp(LIT, x); m.emissiveIntensity = 0.9 * x; }); float.forEach((q, k) => { const f = clamp(h * 1.6 - k * 0.035), sc = h > 0.01 ? 1 - ease((f - 0.75) * 4) : 0; q.m.visible = sc > 0.02; q.m.scale.setScalar(Math.max(0.001, sc)); q.m.position.set(q.x, q.y, 26).lerp(q.to.m.position, ease(f)); }); put('spots', pads[56].m.position, chip); if (h > 0.6) { put('bright', pads[19].m.position, chip); put('dim', pads[33].m.position, chip); } }
      if (sheet.visible) { sq.visible = K('gel'); rd.visible = !sq.visible; sheet.position.set(25 * lift, 10 * Math.sin(Math.PI * lift), 4 + 8 * Math.sin(Math.PI * lift)); sheet.scale.setScalar(0.64); const at = K('gel') ? [V(-7.5, 24 - 46 * 0.36 - 1), V(-22.5, 60), V(-22.5, 60)] : [spots[0], spots[6], spots[12]].map((s) => V(s.x, s.y)); sig.forEach((m, k) => { m.visible = v.probe > 0.03 && (!K('gel') || !k); m.position.copy(at[k]).setZ(0.5); m.scale.set(K('gel') ? 5 : 2, K('gel') ? 1.3 : 2, 0.3).multiplyScalar(Math.max(0.001, v.probe)); }); G.updateMatrixWorld(true); if (lift > 0.6) put('membrane', V(16, -17, 1), sheet); if (v.probe > 0.5) put('probe', sig[0].position, sheet); }
      if (K('tube')) {
        lowM.color.copy(coolC).lerp(hotC, v.hot); upper.visible = v.layers > 0.02; upper.scale.y = Math.max(0.01, v.layers); upper.position.y = 6.5 * v.layers;
        dots.forEach((m, k) => { const u = m.userData as { a: number; h: number; d: number }, y = -20 + 19 * u.h, rad = Math.min(8, 2 + (y + 28) * 0.33) * Math.sqrt(u.d), sp = 0.4 + 1.8 * v.hot; m.visible = v.dots > 0.03; m.scale.setScalar(0.85 * v.dots + 0.001); m.position.set(rad * Math.cos(u.a + t * sp * 0.3), y + Math.sin(t * sp + k), rad * Math.sin(u.a + t * sp * 0.3)); });
        put('tube', V(10.5, 18, 0), tube); if (v.layers > 0.5) { put('top', V(4, 8, 9), tube); put('bottom', V(3, -8, 8), tube); } if (v.dots > 0.5) put('dots', dots[3].position, tube);
      }
    },
  };
}
