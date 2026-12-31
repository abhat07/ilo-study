/** The DNA family: one duplex, the damage in it, the proteins on it, and (for recombination) its sister. States are in catalogue.ts. */
import * as T from 'three';
import { BASE, Bonds, clamp, ease, type Family, frame, helix, matte, mix, NEW, Nt, OLD, PAIR, type Pose, protein, random, shadow, SISTER, Strand, V, type V3 } from './kit';

const N = 15, SEQ = 'GATCCAGTACGTCAGTTCAGCTGACGATCAG'; // position 15 is the middle
const at = (i: number) => SEQ[i + N];
const COLORS = ['#4b8fd0', '#8b77cf', '#4fa088', '#c9807a'];
const PLACES: Record<string, V3> = {
  middle: V(0, 0, -7), left: V(-21, 0, -7), right: V(21, 0, -7), 'left end': V(-39, 0, -6), 'right end': V(39, 0, -6), above: V(0, 32, -4), off: V(0, 78, -12),
};
const ids = [...Array(2 * N + 1).keys()].map((k) => k - N);

/** Small damage with nothing else going on is seen from closer. */
const close = (v: Record<string, number>) => Math.max(v['lesion.mismatch'], v['lesion.altered'], v['lesion.lost'], v['lesion.alkyl'], v['lesion.dimer'] * 0.6)
  * [1, 2, 3, 4].reduce((s, k) => s * v[`p${k}.off`], 1) * clamp(1 - v.gap) * (1 - v.apart) * (1 - v.open) * v['light.none'] * (v.copied > 0.99 ? 1 : 0) * v['methyl.none'];

export function dna(names: Record<string, string>): Family {
  const G = new T.Group(), isNew = (k: string) => /\bnew\b/i.test(names[k] ?? ''), bone = { top: matte(isNew('top') ? NEW : OLD), bottom: matte(isNew('bottom') ? NEW : OLD), fresh: matte(NEW), sister: matte(SISTER) };
  const hot = matte('#e8542f', { emissive: '#d9481f', emissiveIntensity: 0.4 }), pMat = matte('#e0b03c'), meMat = matte('#7b5bc4');
  const strands = { top: new Strand(bone.top), bottom: new Strand(bone.bottom), fresh: new Strand(bone.fresh), s1: new Strand(bone.sister), s2: new Strand(bone.sister), copy: new Strand(bone.fresh), rna: new Strand(matte('#c4577f'), 1.2) };
  G.add(...Object.values(strands));
  const make = (f: (i: number) => string, m: T.Material) => new Map(ids.map((i) => { const n = new Nt(f(i), m); G.add(n); return [i, n]; }));
  const top = make(at, bone.top), bottom = make((i) => PAIR[at(i)], bone.bottom), fresh = make(at, bone.fresh);
  const s1 = make(at, bone.sister), s2 = make((i) => PAIR[at(i)], bone.sister), copy = make(at, bone.fresh);
  const mk = () => new Map(ids.map((i) => { const b = new Bonds('GC'.includes(at(i)) ? 3 : 2); G.add(b); return [i, b]; }));
  const b0 = mk(), b1 = mk(), b2 = mk(), b3 = mk();
  const ball = (r: number, m: T.Material) => { const x = shadow(new T.Mesh(new T.SphereGeometry(r, 24, 16), m)); G.add(x); return x; };
  // damage: each kind has its own look, on the middle base of the top strand
  const wrong = new Nt('T', bone.top); G.add(wrong); // T opposite the G that pairs with the middle C
  const alkyl = ball(1.7, hot), bulky = shadow(new T.Mesh(new T.IcosahedronGeometry(4.6, 3), hot)); G.add(bulky);
  { const p = bulky.geometry.getAttribute('position'), r = random('lesion'), seen = new Map<string, number>(); for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((x) => x.toFixed(2)).join(); const f = seen.get(k) ?? 0.82 + 0.3 * r(); seen.set(k, f); p.setXYZ(i, p.getX(i) * f, p.getY(i) * f, p.getZ(i) * f); } bulky.geometry.computeVertexNormals(); }
  const t1 = top.get(0)!, t2 = top.get(1)!; // the lesion sits on 0; a dimer also takes +1
  const dimer = [new Nt('T', bone.top), new Nt('T', bone.top)]; G.add(...dimer);
  const dMat = matte(BASE.T, { emissive: '#ff5a1f', emissiveIntensity: 0.5 }), aMat = matte('#e8542f', { emissive: '#d9481f', emissiveIntensity: 0.35 });
  dimer.forEach((d) => { d.plate.material = dMat; });
  const altered = new Nt(at(0), bone.top); altered.plate.material = aMat; G.add(altered);
  const link = shadow(new T.Mesh(new T.CylinderGeometry(0.5, 0.5, 1, 12), hot)); G.add(link);
  const phos = [ball(2.2, pMat), ball(2.2, pMat)];
  const ME = [-10, 10], meOld = ME.map(() => ball(1.6, meMat)), meNew = ME.map(() => ball(1.6, meMat));
  const coat = [...Array(8).keys()].map((k) => { const p = protein(`${names.coat ?? 'coat'}${k % 3}`, '#4fa088', 5.2); G.add(p); return p; });
  const prots = [1, 2, 3, 4].map((k) => { const n = names[`p${k}`]; if (!n) return null; const p = protein(n, COLORS[k - 1], 14.5); G.add(p); return p; });
  const ray = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ color: '#8d5cf0' })); G.add(ray);
  const where = new Map<string, V3>();

  function draw(v: Record<string, number>, t: number) {
    where.clear();
    const turn = 0.1 * Math.sin(t * 0.7), apart = ease(v.apart), over = 4 * (v["ends.5' overhang"] - v["ends.3' overhang"]);
    const split = apart > 0.001, trim = v.trim * 8, inv = ease(v.invade), sis = ease(v.sister), Y = sis * 17;
    // a duplex point, with the bend, the bubble and the break applied. half: which side of the break it belongs to
    const bend = v.bend * (v.gap > 0 ? clamp(1 - v.gap / 4) : 1); // once the damage is cut out the helix is straight
    const duplex = (i: number, k: number, half: number): Pose => {
      const base = helix(i, k, -0.55 + turn), w = v.open * ease((6.5 - Math.abs(i)) / 2.2);
      let q = base;
      if (w > 0) q = mix(base, { s: V(i * 3.9, k * 15, 3), q: frame(V(0, -k, 0.15), V(k, 0, 0)) }, w);
      const be = bend * 0.3 * ease((Math.abs(i) + 0.5) / 3) * Math.sign(i), rot = new T.Quaternion().setFromAxisAngle(V(0, 0, 1), -be);
      const s = q.s.clone().applyQuaternion(rot).add(V(0, bend * 5, 0)), p = { s, q: q.q.clone().premultiply(rot) };
      p.s.x += half * apart * 13; p.s.y += Y;
      return p;
    };
    const gapN = Math.round(v.gap * 10) / 10, g0 = -Math.floor(gapN / 2), g1 = g0 + gapN; // removed: g0 <= i < g1
    const filled = g0 + v.fill * gapN;
    const halfTop = (i: number) => split ? (i < -over / 2 ? -1 : 1) : 0, halfBot = (i: number) => split ? (i < over / 2 ? -1 : 1) : 0;
    const topGone = (i: number) => clamp(1 - Math.min(i - g0 + 1, g1 - i)) , live = (i: number) => gapN > 0 && i >= g0 && i < g1 ? topGone(i) : 1;
    const showDimer = v['lesion.dimer'], single = 1 - Math.max(v['lesion.mismatch'], v['lesion.altered'], v['lesion.lost'], showDimer);
    const P1 = new Map<number, Pose>(), P2 = new Map<number, Pose>();
    const sisterAt = (i: number, k: number) => { const p = helix(i, k, 0.9 + turn); p.s.y += -17 - 60 * (1 - sis); return p; };
    for (const i of ids) {
      let p = duplex(i, 1, halfTop(i)), q = duplex(i, -1, halfBot(i));
      // invasion: the left half's 3' end (top strand, up to the break) crosses to the sister
      if (inv > 0 && i < 0) { const w = inv * ease((i + 9) / 4); if (w > 0) p = mix(p, sisterAt(i, 1), w); }
      if (split && inv > 0 && i >= -9 && i < 0) q = duplex(i, -1, -1);
      P1.set(i, p); P2.set(i, q);
      const cutTop = split && trim > 0 && i >= 0 ? clamp(i - trim + 1) : 1, cutBot = split && trim > 0 && i < 0 ? clamp(-i - trim) : 1;
      top.get(i)!.pose(p, live(i) * cutTop); bottom.get(i)!.pose(q, cutBot * clamp(i - (N + 1 - v.copied * (2 * N + 1)) + 1));
      const f = gapN > 0 && i >= g0 && i < g1 ? clamp(filled - i) : 0; fresh.get(i)!.pose(p, f);
    }
    // damage
    const mid = P1.get(0)!, here = live(0), put = (n: Nt, on: number, i: number) => n.pose(P1.get(i)!, on * live(i));
    t1.pose(mid, here * clamp(single)); t2.pose(P1.get(1)!, live(1) * (1 - showDimer) * (split && trim > 0 ? 0 : 1));
    put(wrong, v['lesion.mismatch'], 0); put(altered, v['lesion.altered'], 0); dimer.forEach((d, k) => put(d, showDimer, k));
    link.visible = showDimer > 0.4 && here > 0.5;
    if (link.visible) { const a = V(0, 4.6, 0).applyQuaternion(dimer[0].quaternion).add(dimer[0].position), b = V(0, 4.6, 0).applyQuaternion(dimer[1].quaternion).add(dimer[1].position); link.position.copy(a).lerp(b, 0.5); link.scale.set(1.3, a.distanceTo(b), 1.3); link.quaternion.setFromUnitVectors(V(0, 1, 0), b.sub(a).normalize()); }
    const onBase = (m: T.Mesh, on: number, x: number, y: number) => { m.visible = on * here > 0.02; m.scale.setScalar(Math.max(0.001, on * here)); m.position.copy(V(x, y, 0).applyQuaternion(mid.q).add(mid.s)); };
    onBase(alkyl, v['lesion.alkyl'], 3.2, 6); onBase(bulky, v['lesion.bulky'], 4.4, 4);
    if (here > 0.4 && v['lesion.none'] < 0.5) where.set(v['lesion.lost'] > 0.5 ? 'lost' : 'lesion', V(0, 3, 0).applyQuaternion(mid.q).add(mid.s));
    // backbones, broken where there are nicks, gaps and breaks
    const runs = (P: Map<number, Pose>, has: (i: number) => boolean, breakAt: (i: number) => boolean) => { const out: V3[][] = [[]]; for (const i of ids) { if (!has(i)) { if (out[out.length - 1].length) out.push([]); continue; } if (breakAt(i) && out[out.length - 1].length) out.push([]); out[out.length - 1].push(P.get(i)!.s); } return out; };
    const nl = Math.max(v['nick.left'], v['nick.both']), nr = Math.max(v['nick.right'], v['nick.both']), eL = gapN >= 1 ? g0 : -6, eR = gapN >= 1 ? Math.ceil(g1) : 7;
    // a nick is drawn by easing the two ends slightly apart
    const lift = (i: number, e: number, n: number) => { const p = P1.get(i); if (p && n > 0) p.s.add(V((i < e ? -1 : 1) * 0.9 * n, 1.1 * n, 0)); };
    lift(eL - 1, eL, nl); lift(eL, eL, nl); lift(eR - 1, eR, nr); lift(eR, eR, nr);
    const has1 = (i: number) => top.get(i)!.visible || (i === 0 && here > 0.5) || (i === 1 && live(1) > 0.5 && showDimer > 0.5);
    const cut1 = (i: number) => (nl > 0.05 && i === eL) || (nr > 0.05 && i === eR) || (split && i > -N && halfTop(i) !== halfTop(i - 1));
    strands.top.set(runs(P1, has1, cut1));
    strands.bottom.set(runs(P2, (i) => bottom.get(i)!.visible, (i) => split && i > -N && halfBot(i) !== halfBot(i - 1)));
    const freshIds = ids.filter((i) => fresh.get(i)!.visible), joined = [...(freshIds.length && nl < 0.05 && g0 > -N ? [P1.get(g0 - 1)!.s] : []), ...freshIds.map((i) => P1.get(i)!.s), ...(freshIds.length && v.fill > 0.98 && nr < 0.05 && Math.ceil(g1) <= N ? [P1.get(Math.ceil(g1))!.s] : [])];
    strands.fresh.set([joined]);
    for (const i of ids) {
      const w = 1 - v.open * ease((6.5 - Math.abs(i)) / 2.2), same = halfTop(i) === halfBot(i) ? 1 : 0, off = inv > 0 && i < 0 && i > -9 ? 1 - inv : 1;
      const dmg = i === 0 ? 1 - Math.max(v['lesion.mismatch'], v['lesion.altered'], v['lesion.lost'], showDimer, 0.6 * v['lesion.bulky']) : i === 1 ? 1 - showDimer : 1;
      const n = fresh.get(i)!.visible ? fresh.get(i)! : top.get(i)!; b0.get(i)!.between(n, bottom.get(i)!, w * same * off * (n === top.get(i) ? dmg : 1));
    }
    // sister, D-loop and copying
    const on = sis > 0.01, S1 = new Map<number, Pose>(), copied = v.copy * 8;
    for (const i of ids) {
      const p = sisterAt(i, 1), q = sisterAt(i, -1), loop = inv * ease((7.5 - Math.abs(i + 0.5)) / 3) * (i < copied + 1 || i < 0 ? 1 : 0.9);
      const r = loop > 0 ? mix(p, { s: V(p.s.x, -44 + 0.12 * i * i, 8), q: frame(V(0, 1, 0), V(1, 0, 0)) }, loop) : p; S1.set(i, r);
      s1.get(i)!.pose(r, on ? 1 : 0); s2.get(i)!.pose(q, on ? 1 : 0);
      copy.get(i)!.pose(sisterAt(i, 1), i >= 0 && inv > 0.9 ? clamp(copied - i) : 0);
      b1.get(i)!.between(s1.get(i)!, s2.get(i)!, on ? 1 - clamp(loop * 2) : 0); b2.get(i)!.between(copy.get(i)!, s2.get(i)!, 1);
      b3.get(i)!.between(top.get(i)!, s2.get(i)!, i < 0 && i >= -6 ? ease((inv - 0.8) / 0.2) : 0);
    }
    strands.s1.set(on ? [ids.map((i) => S1.get(i)!.s)] : []); strands.s2.set(on ? [ids.map((i) => sisterAt(i, -1).s)] : []);
    const cp = ids.filter((i) => copy.get(i)!.visible).map((i) => copy.get(i)!.position.clone()); strands.copy.set(cp.length ? [[P1.get(-1)!.s, ...cp]] : []);
    // small marks
    const e1 = split ? (trim > 0 ? Math.min(N, Math.ceil(trim)) : Math.ceil(-over / 2)) : eR, e2 = split ? (trim > 0 ? -Math.ceil(trim) - 1 : Math.ceil(over / 2) - 1) : eL;
    [[P1.get(e1), 0], [split ? P2.get(e2) : undefined, 1]].forEach(([p, k]) => { const m = phos[k as number]; m.visible = !!p && v.phosphate > 0.02; if (m.visible) { m.position.copy((p as Pose).s).add(V(k ? 2.6 : -2.6, 1.2, 1)); m.scale.setScalar(v.phosphate); } });
    ME.forEach((i, k) => { const old = Math.max(v['methyl.old strand'], v['methyl.both strands']), both = v['methyl.both strands']; ([[meOld[k], P2.get(i)!, old], [meNew[k], P1.get(i)!, both]] as [T.Mesh, Pose, number][]).forEach(([m, p, x]) => { m.visible = x > 0.02; m.scale.setScalar(Math.max(0.001, x)); m.position.copy(V(3.4, 5, 0).applyQuaternion(p.q).add(p.s)); }); });
    // coating proteins ride on whatever is single-stranded
    const bare: V3[] = split && trim > 0.5 ? [-7, -5, -3, -1].map((i) => P1.get(i)!.s).concat([0, 2, 4, 6].map((i) => P2.get(i)!.s)) : v.open > 0.1 ? [-5, -3, -1, 1, 3, 5].map((i) => P2.get(i)!.s) : gapN > 2 ? [-4, -2, 0, 2, 4].map((i) => P2.get(i)!.s) : [];
    coat.forEach((c, k) => { const p = bare[k], x = ease(v.coat * 1.6 - k * 0.08); c.visible = !!p && x > 0.02; if (c.visible) { c.position.copy(p).add(V(0, (p.y > Y ? 3 : -3) + 26 * (1 - x) * (p.y > Y ? 1 : -1), 0)); c.scale.setScalar(x); } });
    // RNA grows out of the bubble
    const rn = v.rna * 11, rp: V3[] = []; for (let i = 0; i < rn; i++) rp.push(i < 4 ? V(5 + i * 3.6, 4 + Y, 7) : V(19 + (i - 4) * 4.2, 2 - 15 * Math.sin((i - 4) * 0.3) + Y, 13 + (i - 4) * 1.2)); strands.rna.set([rp]);
    // proteins: a weighted place, so moving between two places is one smooth path
    prots.forEach((p, k) => {
      if (!p) return; const id = `p${k + 1}`, off = v[`${id}.off`]; p.visible = off < 0.985; if (!p.visible) return;
      const s = V(0); for (const [name, q] of Object.entries(PLACES)) s.addScaledVector(q, v[`${id}.${name}`] ?? 0);
      const share = prots.filter((_, j) => j < k && names[`p${j + 1}`] && ['middle', 'left', 'right', 'left end', 'right end', 'above'].some((x) => v[`${id}.${x}`] > 0.5 && v[`p${j + 1}.${x}`] > 0.5)).length;
      s.x += share * 19 * (share % 2 ? 1 : -0.5) + Math.sign(Math.round(s.x)) * apart * 9; s.y += Y + share * 7; p.position.copy(s); p.scale.setScalar(1 - 0.35 * off); p.rotation.set(0.05 * Math.sin(t + k), 0.08 * Math.sin(t * 0.8 + k), 0);
      if (off < 0.4) where.set(id, s.clone().add(V(0, 9, 11)));
    });
    // light
    const L = Math.max(v['light.uv'], v['light.blue']); ray.visible = L > 0.05;
    if (ray.visible) { (ray.material as T.MeshBasicMaterial).color.set(v['light.blue'] > v['light.uv'] ? '#3f8dff' : '#8d5cf0'); const A = V(26, 27 + Y, 26), B = mid.s.clone().add(V(0, 2, 2)), d = B.clone().sub(A), pts: V3[] = []; for (let i = 0; i <= 70 * L; i++) { const u = i / 70; pts.push(A.clone().addScaledVector(d, u).add(V(0.8, 0.8, 0).multiplyScalar(2 * Math.sin(u * 32 - t * 7) * Math.min(1, u * 8, (1 - u) * 8)))); } ray.geometry.dispose(); ray.geometry = new T.TubeGeometry(new T.CatmullRomCurve3(pts.length > 1 ? pts : [A, B]), 140, 0.6, 8); where.set('light', A.clone().add(V(-3, -4, 0))); }
    // where labels point
    where.set('top', P1.get(-12)!.s); where.set('bottom', P2.get(9)!.s);
    if (nl > 0.4 || nr > 0.4) where.set('nick', P1.get(nr > 0.4 ? eR : eL)!.s);
    if (gapN >= 1 && v.fill < 0.5) where.set('gap', P1.get(0)!.s);
    if (v.fill > 0.4) where.set('fill', P1.get(Math.max(-N, g0))!.s);
    if (apart > 0.4) { where.set('ends', P1.get(Math.min(N, e1))!.s); if (trim > 3 || over) where.set('overhang', trim > 3 ? P1.get(-1)!.s : P1.get(over > 0 ? -1 : 1)!.s); }
    if (v.phosphate > 0.4) where.set('phosphate', phos[0].position); if (v['methyl.none'] < 0.5) where.set('methyl', meOld[0].position);
    if (coat[0].visible && v.coat > 0.5) where.set('coat', coat[0].position); if (sis > 0.5) where.set('sister', S1.get(11)!.s);
    if (inv > 0.6) where.set('loop', S1.get(0)!.s); if (v.copy > 0.4) where.set('copy', copy.get(2)!.position); if (rn > 6) where.set('rna', rp[rp.length - 1]);
  }
  return {
    G, draw, anchor: (id) => where.get(id) ?? null,
    // room for a protein waiting above, a break moving apart or a sister below
    view: (v) => { const two = Math.max(ease(v.sister), ...[1, 2, 3, 4].map((k) => v[`p${k}.above`])), up = Math.max(...[1, 2, 3, 4].map((k) => v[`p${k}.above`])); return { at: V(0, up * 12 * (1 - ease(v.sister)) - 5 * ease(v.sister), 0), near: 1 - 0.4 * ease(close(v)) + 0.18 * ease(v.apart) + 0.3 * two + 0.12 * ease(v.sister), from: V(0, 0, 1) }; },
    fit: [57, 33], bad: (id) => id === 'lesion' || id === 'lost' || id === 'nick' };
}
