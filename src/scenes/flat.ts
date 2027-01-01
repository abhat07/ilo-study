/**
 * The flat drawings: DNA, a polymerase proofreading, and bar charts. Same states as the catalogue, drawn as an SVG with lettered
 * bases and pale enzymes, because the lifelike 3D shapes hid the one small thing a step is about. No three.js here.
 */
import { CATALOGUE } from './catalogue';
import type { Player } from './stage';
import { type Scene, stateAt } from './spec';

type Vals = Record<string, number>;
interface Label { id: string; x: number; y: number; up: boolean; bad?: boolean }
/** `k` enlarges the words on a narrow screen, where the whole drawing is shrunk to fit. */
type Draw = (v: Vals, names: Record<string, string>, scene: Scene, k: number) => { svg: string; labels: Label[]; rows: [number, number] };

const W = 640, H = 380;
const clamp = (x: number) => Math.max(0, Math.min(1, x)), ease = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); }, mix = (a: number, b: number, k: number) => a + (b - a) * k;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!), f1 = (x: number) => x.toFixed(1);
const PAIR: Record<string, string> = { A: 'T', T: 'A', G: 'C', C: 'G' };
const path = (ps: [number, number][], cls: string, o = 1) => (ps.length > 1 && o > 0.01 ? `<polyline class="${cls}" points="${ps.map(([x, y]) => `${f1(x)},${f1(y)}`).join(' ')}" opacity="${f1(o)}"/>` : '');
const words = (x: number, y: number, s: string, cls = '', o = 1) => (o > 0.02 ? `<text x="${f1(x)}" y="${f1(y)}" class="${cls}" opacity="${o.toFixed(2)}">${esc(s)}</text>` : '');
/** A name over at most two lines. */
const lines = (s: string, n: number) => { if (s.length <= n) return [s]; const ws = s.split(' '); let a = ws.shift()!; while (ws.length && `${a} ${ws[0]}`.length <= Math.max(n, s.length / 2)) a += ` ${ws.shift()}`; return ws.length ? [a, ws.join(' ')] : [a]; };
/** One nucleotide: a lettered block hanging from its bead on the backbone (dir 1: the base hangs down). `red` 0 to 1 marks it wrong. */
const nt = (x: number, y: number, dir: number, c: string, cls: string, o = 1, red = 0, turn = 0, k = 1) => {
  if (o < 0.02) return '';
  const block = (z: string, q: number) => `<rect class="${z}" x="${-10 * k}" y="${dir > 0 ? 4 : -4 - 25 * k}" width="${20 * k}" height="${25 * k}" rx="${4 * k}" opacity="${q.toFixed(2)}"/>`;
  return `<g transform="translate(${f1(x)} ${f1(y)}) rotate(${f1(turn)})" opacity="${o.toFixed(2)}">${block(cls, 1)}${red > 0 ? block('red', red) : ''}<circle class="${cls} bead" r="${3.6 * k}"/><text class="${red > 0.5 ? 'on' : `${cls} on`}" y="${dir * (4 + 12.5 * k)}" style="font-size:${13 * k}px">${c}</text></g>`;
};
const bond = (x: number, y: number, o: number, h = 9) => (o > 0.05 ? `<path class="bond" d="M${f1(x - 4)} ${f1(y - h / 2)}v${h}M${f1(x + 4)} ${f1(y - h / 2)}v${h}" opacity="${o.toFixed(2)}"/>` : '');
/** A protein: a pale shape with its name on it, behind the DNA. */
const protein = (x: number, y: number, rx: number, ry: number, name: string, o: number, k: number, z: number) => {
  if (o < 0.02) return ['', ''];
  const ls = lines(name, 17 / z), ty = ry < 50 ? y + 4 - (ls.length - 1) * 7 * z : y + ry - 12 - (ls.length - 1) * 14 * z;
  return [`<ellipse class="enz e${k}" cx="${f1(x)}" cy="${f1(y)}" rx="${f1(rx)}" ry="${f1(ry)}" opacity="${o.toFixed(2)}"/>`, ls.map((l, i) => words(x, ty + i * 14 * z, l, `en e${k}`, o)).join('')];
};

// ---- DNA ----
const N = 11, SEQ = 'AGATCAGTACGTTCAGCAGATCT', IDS = [...SEQ].map((_, k) => k - N), SP = 26, HALF = 34;
const PLACES: Record<string, [number, number, number, number]> = { middle: [320, 0, 80, 94], left: [148, 0, 76, 94], right: [492, 0, 76, 94], 'left end': [88, 0, 74, 94], 'right end': [552, 0, 74, 94], above: [320, -148, 92, 24] };
const most = (s: Scene, k: string) => Math.max(0, ...[s.start, ...s.stages.map((g) => g.set)].map((x) => Number(x?.[k] ?? 0))), ever = (s: Scene, k: string, is: string) => [s.start, ...s.stages.map((g) => g.set)].some((x) => x?.[k] === is);

const dna: Draw = (v, names, scene, z) => {
  const isNew = (k: string) => /\bnew\b/i.test(names[k] ?? ''), cls = { top: isNew('top') ? 'new' : 'one', bottom: isNew('bottom') ? 'new' : 'two' };
  const ap = ease(v.apart), split = v.apart > 0.001, sis = ease(v.sister), inv = ease(v.invade), Y = mix(198, 104, sis), SY = 292, sp = SP - 2.4 * ap;
  const top = (i: number) => (i === 0 && ever(scene, 'lesion', 'alkyl') ? 'G' : SEQ[i + N]), low = (i: number) => PAIR[top(i)];
  const over = 5 * (v["ends.5' overhang"] - v["ends.3' overhang"]), hT = (i: number) => (split ? (i < -over / 2 ? -1 : 1) : 0), hB = (i: number) => (split ? (i < over / 2 ? -1 : 1) : 0);
  const size = most(scene, 'gap') || 6, g0 = -Math.floor(size / 2), g1 = g0 + Math.round(size), out = clamp(v.gap / size), inGap = (i: number) => i >= g0 && i < g1, filled = g0 + v.fill * (g1 - g0);
  const bend = v.bend * (1 - out), rise = (i: number) => -24 * bend * Math.exp(-i * i / 7), wide = (i: number) => 24 * v.open * ease((6.6 - Math.abs(i)) / 2);
  const X = (i: number, h: number) => 320 + i * sp + h * ap * 30, tY = (i: number) => Y - HALF + rise(i) - wide(i), bY = (i: number) => Y + HALF + rise(i) * 0.6 + wide(i);
  const cut = 5 * v.trim, tTrim = (i: number) => (split && hT(i) > 0 ? clamp(cut - i) : 0), bTrim = (i: number) => (split && hB(i) < 0 ? clamp(cut + 1 + i) : 0);
  const from = N - (2 * N + 1) * v.copied, made = (i: number) => clamp(i - from + 0.5);
  let back = '', s = '', front = ''; const labels: Label[] = [], tag = (id: string, x: number, y: number, up: boolean, bad = false) => labels.push({ id, x, y, up, bad });
  // the sister, its D-loop, and the strand copied from it
  const over5 = (i: number) => hT(i) < 0 && i >= -5, tip = -0.5 + 6 * v.copy, sx = (i: number) => 320 + i * SP;
  if (sis > 0.01) {
    const loop = (i: number) => -46 * inv * ease((i + 6) / 1.5) * ease((Math.max(tip, 0) + 2 - i) / 1.5);
    s += path(IDS.map((i) => [sx(i), SY - HALF + loop(i)]), 'bb sis', sis) + path(IDS.map((i) => [sx(i), SY + HALF]), 'bb sis', sis);
    for (const i of IDS) { const c = v.copy * 6 > i && i >= 0; s += nt(sx(i), SY - HALF + loop(i), 1, top(i), 'sis', sis) + nt(sx(i), SY + HALF, -1, low(i), 'sis', sis) + bond(sx(i), SY, sis * (1 - clamp(-loop(i) / 12))); if (c) s += nt(sx(i), SY - HALF, 1, top(i), 'new', clamp(v.copy * 6 - i)) + bond(sx(i), SY, clamp(v.copy * 6 - i)); }
    if (v.copy > 0.02) { s += path([...IDS.filter((i) => i >= -1 && i <= tip + 0.5)].map((i) => [sx(i), SY - HALF]), 'bb new'); tag('copy', sx(Math.max(0, tip - 1)), SY - 8, false); }
    tag('sister', sx(8), SY + HALF, false); if (inv > 0.8) tag('loop', sx(1), SY - HALF - 46, false);
  }
  const tp = (i: number): [number, number] => { const k = over5(i) ? inv : 0; return [mix(X(i, hT(i)), sx(i), k), mix(tY(i), SY - HALF, k)]; }, bp = (i: number): [number, number] => [X(i, hB(i)), bY(i)];
  // backbones, broken at a break, a cut or a gap
  const runs = (on: (i: number) => boolean, at: (i: number) => [number, number], stop: (i: number) => boolean, c: string, o = 1) => { let run: [number, number][] = [], r = ''; for (const i of IDS) { if (!on(i) || stop(i)) { r += path(run, `bb ${c}`, o); run = []; } if (on(i)) run.push(at(i)); } return r + path(run, `bb ${c}`, o); };
  const nl = v['nick.left'] + v['nick.both'], nr = v['nick.right'] + v['nick.both'], open = (i: number) => (i === g0 && (nl > 0.5 || (out > 0.02 && v.fill < 0.02))) || (i === g1 && (nr > 0.5 || (out > 0.02 && v.fill < 0.98)));
  const jumpT = (i: number) => split && hT(i) !== hT(i - 1), jumpB = (i: number) => split && hB(i) !== hB(i - 1);
  s += runs((i) => !(inGap(i) && out > 0.02) && tTrim(i) < 0.5, tp, (i) => open(i) || jumpT(i), cls.top);
  s += runs((i) => bTrim(i) < 0.5 && made(i) > 0.5, bp, jumpB, cls.bottom);
  if (out > 0.02) s += runs((i) => inGap(i) && i < filled, tp, () => false, 'new');
  // the cut-out piece lifts away
  const gone = (i: number): [number, number] => [tp(i)[0], tp(i)[1] - 70 * out], stay = 1 - clamp(out * 1.25 - 0.25);
  if (out > 0.02 && out < 0.99) front += runs(inGap, gone, () => false, cls.top, stay);
  const L = (k: string) => v[`lesion.${k}`] ?? 0, wrong = Math.max(L('mismatch'), L('altered'), L('alkyl') * 0), sick = Math.max(L('mismatch'), L('dimer'), L('lost'));
  for (const i of IDS) {
    const [x, y] = inGap(i) && out > 0.02 ? gone(i) : tp(i), lost = i === 0 ? L('lost') : 0, o = (inGap(i) ? stay : 1) * (1 - tTrim(i)) * (1 - lost), red = i === 0 ? Math.max(wrong, L('dimer'), L('bulky')) : i === 1 ? L('dimer') : 0;
    const piece = nt(x, y + 0, 1, i === 0 && L('mismatch') > 0.5 ? 'G' : top(i), cls.top, o, red);
    if (inGap(i) && out > 0.02) front += piece; else s += piece;
    if (lost > 0.05) s += `<circle class="${cls.top} bead" cx="${f1(x)}" cy="${f1(y)}" r="3.6"/><rect class="hole" x="${f1(x - 10)}" y="${f1(y + 4)}" width="20" height="25" rx="4" opacity="${lost.toFixed(2)}"/>`;
    const isIn = inGap(i) && out > 0.02 ? clamp(filled - i) : 0; if (isIn > 0) s += nt(tp(i)[0], tp(i)[1] - 20 * (1 - isIn), 1, top(i), 'new', isIn);
    s += nt(bp(i)[0], bp(i)[1], -1, low(i), cls.bottom, (1 - bTrim(i)) * made(i));
    const there = (inGap(i) && out > 0.02 ? Math.max(isIn >= 1 ? 1 : 0, 0) : 1 - tTrim(i)) * (1 - bTrim(i)) * (made(i) > 0.9 ? 1 : 0) * (over5(i) ? 1 - inv : 1) * (hT(i) === hB(i) ? 1 : 0);
    s += bond((tp(i)[0] + bp(i)[0]) / 2, (tp(i)[1] + bp(i)[1]) / 2, there * (1 - clamp(wide(i) / 8)) * (i === 0 || (i === 1 && L('dimer') > 0) ? 1 - (out > 0.5 ? 0 : sick) : 1));
  }
  const [lx, ly] = out > 0.02 ? gone(0) : tp(0), hurt = Math.max(0, ...['mismatch', 'alkyl', 'dimer', 'bulky', 'altered'].map(L)) * (out > 0.02 ? stay : 1), mark = (q: string, o: number) => { if (o > 0.02) front += `<g opacity="${o.toFixed(2)}">${q}</g>`; };
  mark(`<path class="link" d="M${f1(lx + 8)} ${f1(ly + 12)}H${f1(lx + sp - 8)}M${f1(lx + 8)} ${f1(ly + 21)}H${f1(lx + sp - 8)}"/>`, L('dimer') * (out > 0.02 ? stay : 1));
  mark(`<path class="redline" d="M${f1(lx)} ${f1(ly - 4)}c-16 2-22-10-14-18c2-12 14-12 18-8c10-4 18 6 12 14c4 8-6 14-16 12Z"/>`, L('bulky') * (out > 0.02 ? stay : 1));
  mark(`<circle class="red" cx="${f1(lx + 11)}" cy="${f1(ly + 29)}" r="6.5"/>`, L('alkyl'));
  if (hurt > 0.5) tag('lesion', lx + (L('dimer') > 0.5 ? sp / 2 : L('alkyl') > 0.5 ? 11 : 0), ly + (L('bulky') > 0.5 ? -22 : L('alkyl') > 0.5 ? 29 : 6), true, true);
  if (L('lost') > 0.5 && out < 0.5) tag('lost', lx, ly + 12, true, true);
  const nickAt = (i: number): [number, number] => [(tp(i)[0] + tp(i - 1)[0]) / 2, (tp(i)[1] + tp(i - 1)[1]) / 2];
  for (const [o, i] of [[nl, g0], [nr, g1]] as const) if (o > 0.05 && out < 0.98) { const [x, y] = nickAt(i); front += `<path class="cut" d="M${f1(x - 5)} ${f1(y - 9)}L${f1(x + 5)} ${f1(y + 9)}" opacity="${o.toFixed(2)}"/>`; }
  if (nl + nr > 0.5) { const [x, y] = nickAt(nl > 0.5 ? g0 : g1); tag('nick', x, y - 9, true, true); }
  if (out > 0.9 && v.fill < 0.5) tag('gap', 320 + 2 * sp, Y - 22, true); if (v.fill > 0.3) tag('fill', X(Math.min(filled, g1) - 2, 0), tY(0), true);
  tag('top', X(-8, hT(-8)), tY(-8), true); if (made(-8) > 0.5 || v.copied < 0.99) { const i = made(-8) > 0.5 ? -8 : Math.min(9, Math.ceil(from) + 3); tag('bottom', X(i, hB(i)), bY(i), false); }
  if (split && ap > 0.3) tag('ends', 320 - 30 * ap, Y - 20, true); if (split && v.trim > 0.6 && inv < 0.3) tag('overhang', X(-3, -1), tY(-3), true);
  if (v.phosphate > 0.05) for (const [x, y] of [bp(-1), tp(0)]) front += `<circle class="phos" cx="${f1(x)}" cy="${f1(y)}" r="8" opacity="${v.phosphate.toFixed(2)}"/>${words(x, y + 4, 'P', 'on', v.phosphate)}`;
  if (v.phosphate > 0.5) tag('phosphate', tp(0)[0], tp(0)[1] - 8, true);
  const meth = (x: number, y: number, o: number) => { if (o > 0.02) front += `<circle class="meth" cx="${f1(x)}" cy="${f1(y)}" r="7" opacity="${o.toFixed(2)}"/>`; }, both = v['methyl.both strands'], old = v['methyl.old strand'] + both;
  for (const i of [-8, 9]) { meth(bp(i)[0], bp(i)[1] + 5, old); meth(tp(i - 1)[0], tp(i - 1)[1] - 5, both); } if (old > 0.5) tag('methyl', bp(9)[0], bp(9)[1] + 12, false);
  // small proteins along bare single strand
  const bare = IDS.filter((i) => (v.trim > 0.5 ? over5(i) : v.copied < 0.99 ? made(i) < 0.5 : v.open > 0.5 && Math.abs(i) < 5)), bare2 = v.trim > 0.5 ? IDS.filter((i) => hB(i) > 0 && i < 5) : [];
  if (v.coat > 0.02) { for (const [x, y] of [...bare.map(tp), ...bare2.map(bp)]) back += `<circle class="enz e3" cx="${f1(x)}" cy="${f1(y)}" r="13" opacity="${v.coat.toFixed(2)}"/>`; const c = bare[bare.length >> 1]; if (c !== undefined && v.coat > 0.5) tag('coat', tp(c)[0], tp(c)[1] - 12, tp(c)[1] < 200); }
  if (v.rna > 0.02) { const end = 6 - 5 * v.rna, on = IDS.filter((i) => i >= end - 0.5 && i <= 5); s += path([...on.map((i) => [X(i, 0), Y - 4] as [number, number]), [X(7, 0), Y + 8]], 'bb rna'); for (const i of on) s += nt(X(i, 0), Y - 4, -1, low(i) === 'T' ? 'U' : low(i), 'rna', clamp(i - end + 1)); tag('rna', X(4, 0), Y, false); }
  for (const [k, c] of [['uv', 'uv'], ['blue', 'blue']] as const) { const o = v[`light.${k}`]; if (o > 0.02) { front += `<path class="ray ${c}" d="M${f1(lx - 110)} ${f1(ly - 96)}l14 2 4 12 14 2 4 12 14 2 4 12 14 2 4 12 L${f1(lx - 14)} ${f1(ly - 14)}" opacity="${o.toFixed(2)}"/>`; if (o > 0.5) tag('light', lx - 110, ly - 92, true); } }
  // proteins, each sliding between its places and fading in and out
  [1, 2, 3, 4, 5].forEach((k) => {
    const n = names[`p${k}`]; if (!n) return;
    const on = 1 - v[`p${k}.off`]; if (on < 0.02) return; const q = [0, 0, 0, 0]; for (const [pl, at] of Object.entries(PLACES)) at.forEach((z, j) => { q[j] += z * v[`p${k}.${pl}`] / on; });
    if (split) q[0] += (v[`p${k}.left end`] * (320 - 62 - 30 * ap - 88) + v[`p${k}.right end`] * (320 + 62 + 30 * ap - 552)) / on;
    const [a, b] = protein(q[0], Y + q[1], q[2], q[3], n, clamp(on), k, z); back += a; front += b;
  });
  const end = (x: number, y: number, t: string) => words(x, y + 5, t, 'prime');
  const x0 = X(-N, hT(-N)) - 17, x1 = X(N, hT(N)) + 17; s += end(x0, tY(-N), '5′') + end(x1, tY(N), '3′') + (made(-N) > 0.5 ? end(x0, bY(-N), '3′') : '') + (v.copied > 0.05 ? end(x1, bY(N), '5′') : '');
  return { svg: back + s + front, labels, rows: [Y - (sis > 0.5 ? 82 : 112), sis > 0.5 ? 362 : Y + 116] };
};

// ---- a polymerase copying and proofreading ----
const TEMPLATE = 'TGACGTACGTAC', BAD = 6, PX = (i: number) => 50 + 47 * i, NY = 226, TY = 334;
const UP: Record<number, [number, number, number]> = { 4: [-92, -28, -38], 5: [-62, -72, -58], 6: [-26, -112, -62] };
const polymerase: Draw = (v, names, scene) => {
  const checks = most(scene, 'wrong') + most(scene, 'back') > 0; // copying alone needs no proofreading site
  const has = (i: number) => (i < 4 ? 1 : clamp(v.added - (i - 4))), bad = clamp(v.wrong), up = ease(v.back), off = clamp(v.cut), e = 4 + Math.min(5, v.added), ex = PX(Math.min(e, 8.6));
  const at = (i: number, tilt = 0): [number, number, number] => { const u = UP[i]; return u && up > 0 ? [mix(PX(i), PX(BAD) + u[0], up), mix(NY, NY + u[1], up), mix(tilt, u[2], up)] : [PX(i), NY, tilt]; };
  const label = (id: string) => names[id] ?? CATALOGUE.polymerase.labels[id];
  let s = `<g transform="translate(${f1(ex)} -6)"><path class="enz" d="M-118 262C-136 214-124 176-96 150C-104 104-66 44 0 32C66 22 128 52 140 104C150 142 126 166 124 196C142 236 142 306 108 344C62 380-62 380-98 344C-120 322-112 288-118 262Z"/>${checks ? `<rect class="site${up > 0.9 ? ' busy' : ''}" x="-26" y="86" width="64" height="62" rx="16"/>` : ''}<rect class="site" x="-21" y="222" width="42" height="66" rx="9"/>${words(6, 58, 'DNA polymerase', 'en')}${(checks ? lines(label('exo'), 13) : []).map((l, i) => words(90, 110 + 17 * i, l, 'en')).join('')}${words(76, 246, 'copying', 'en')}${words(76, 263, 'site', 'en')}</g>`;
  s += path([[PX(0) - 20, TY], [PX(11) + 20, TY]], 'bb two') + [...TEMPLATE].map((c, i) => nt(PX(i), TY, -1, c, 'two', 1, 0, 0, 1.5)).join('');
  const line: [number, number][] = [[PX(0) - 14, NY]]; let fresh = '';
  const coming = (i: number, p: [number, number, number], k: number, c: string, red = 0) => { const q = 1 - ease(k); return nt(p[0] + 110 * q, p[1] - 92 * q, 1, c, 'new', clamp(k * 4), red, p[2] + 20 * q, 1.5); };
  TEMPLATE.split('').forEach((c, i) => { const k = has(i); if (k <= 0 || i > 8) return; const p = at(i === 4 || i === 5 ? i : -1 - i); const pos: [number, number, number] = i === 4 || i === 5 ? p : [PX(i), NY, 0]; if (k > 0.97) line.push([pos[0], pos[1]]); fresh += coming(i, pos, k, PAIR[c]); s += bond(PX(i), (NY + TY) / 2, (k > 0.97 ? 1 : 0) * (i === 4 || i === 5 ? 1 - clamp(up * 3) : 1), 12); });
  const labels: Label[] = [];
  if (bad > 0.01 && off < 0.99) {
    const p = at(BAD, -13 * ease(bad * 3 - 2)), g = ease(off); if (bad > 0.97 && off < 0.3) line.push([p[0], p[1]]);
    fresh += off > 0 ? nt(p[0] - 96 * g, p[1] - 14 * g, 1, 'C', 'new', 1 - clamp(off * 3 - 2), 1, p[2] - 30 * g, 1.5) : coming(BAD, p, bad, 'C', clamp(bad * 8 - 7));
    if (bad > 0.9 && up < 0.1) labels.push({ id: 'wrong', x: p[0] + 4, y: p[1], up: true, bad: true }); if (off > 0.3) labels.push({ id: 'out', x: p[0] - 96 * g, y: p[1] - 14 * g, up: true, bad: true });
    if (off > 0.01 && off < 0.5) fresh += `<path class="cut" d="M${f1(PX(BAD) - 53)} ${NY - 101}l18 18m0-18l-18 18"/>`;
  }
  const last = line[line.length - 1]; s += path(line, 'bb new') + fresh + words(PX(0) - 32, NY + 5, '5′', 'prime') + words(PX(0) - 36, TY + 5, '3′', 'prime') + words(PX(11) + 32, TY + 5, '5′', 'prime') + words(last[0] + (up > 0.5 ? -16 : 22), last[1] - 8, '3′', 'prime') + words(PX(1), NY - 20, label('new')) + words(PX(1) + 4, TY + 30, label('template'));
  if (v.added >= 2.97 && up < 0.05) labels.push({ id: 'right', x: PX(BAD), y: NY - 6, up: true });
  return { svg: s, labels: labels.filter((l) => l.id !== 'right' || v.added < 3.5), rows: [16, 372] };
};

// ---- bars: always there from the start, heights to scale ----
const chart: Draw = (v, names, _scene, z) => {
  const on = ['a', 'b', 'c', 'd'].filter((k) => names[k]), gap = 540 / on.length, w = Math.min(104, gap * 0.56), base = z > 1 ? 296 : 312, tall = z > 1 ? 190 : 214;
  let s = `${words(40, 26, names.y ?? '', 'axis')}<path class="base" d="M40 ${base}H610"/>`;
  on.forEach((k, i) => {
    const x = 55 + gap * (i + 0.5), h = Math.max(2.5, v[k] * tall), ls = lines(names[k], Math.floor(gap / (8.2 * z)));
    s += `<rect class="fbar b${i}" x="${f1(x - w / 2)}" y="${f1(base - h)}" width="${f1(w)}" height="${f1(h)}" rx="${Math.min(3, h / 2)}"/>${ls.map((l, j) => words(x, base + (22 + 17 * j) * z, l, 'name')).join('')}${names[`${k}2`] ? words(x, base - h - 12, names[`${k}2`], 'num') : ''}`;
  });
  return { svg: s, labels: [], rows: [0, 0] };
};

const FLAT: Partial<Record<Scene['f'], Draw>> = { dna, polymerase, chart };
/** Whether this scene is a flat drawing. Graphs other than bars are still drawn by the 3D view, held still. */
export const isFlat = (s: Scene) => !!FLAT[s.f] && (s.f !== 'chart' || !most2(s));
const most2 = (s: Scene) => [s.start, ...s.stages.map((g) => g.set)].some((x) => x?.kind && x.kind !== 'bars');

/** The whole drawing for a moment, as SVG: labels sit in a row above and a row below, spread so none overlap. */
export function picture(scene: Scene, n: number, t: number, k = 1): string {
  const names = scene.names ?? {}, show = scene.stages[n].show ?? [], { svg, labels, rows } = FLAT[scene.f]!(stateAt(scene, n, t), names, scene, k);
  let out = '';
  for (const up of [true, false]) {
    const row = labels.filter((l) => l.up === up && show.includes(l.id)).sort((a, b) => a.x - b.x).map((l) => { const text = names[l.id] ?? CATALOGUE[scene.f].labels[l.id]; return { ...l, text, w: text.length * 7.1 * k + 6 }; });
    let from = 4;
    row.forEach((l, i) => {
      const rest = row.slice(i).reduce((a, b) => a + b.w + 10, 0), x = Math.max(from, Math.min(l.x - l.w / 2, W - rest)), y = up ? Math.max(16, rows[0] - (k - 1) * 16) : Math.min(374, rows[1] + (k - 1) * 10), mid = Math.max(x + 6, Math.min(x + l.w - 6, l.x)); from = x + l.w + 10;
      out += `<path class="lead${l.bad ? ' bad' : ''}" d="M${f1(mid)} ${f1(up ? y + 5 : y - 13)}L${f1(l.x)} ${f1(l.y)}"/>${words(x + l.w / 2, y, l.text, l.bad ? 'tag bad' : 'tag')}`;
    });
  }
  return svg + out;
}

export function play(box: HTMLElement, scene: Scene): Player {
  const el = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); el.setAttribute('viewBox', `0 0 ${W} ${H}`); el.setAttribute('class', 'scene-flat'); box.prepend(el);
  return { draw(n, t) { const k = box.clientWidth < 480 ? 1.5 : 1; el.style.setProperty('--k', String(k)); el.innerHTML = picture(scene, n, t, k); }, home() {}, close() { el.remove(); } };
}
