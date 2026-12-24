"""Colour by body region, computed from the shape, so it re-applies itself after any shape change.
A cold-country hunter: thick pale coat, smoky along the back, with broken charcoal bars; dark face, dull amber horns and crest, black tail plume. No colour is known; all of it is a guess.
python paint.py BUILDDIR  -> writes colour + roughness ('C') into every piece in that folder."""
import sys, numpy as np
from skin import noise, smoothstep as S
from bits import mix
from quad import finish, fold_y, lin, paint_parts
from body import vanes
from head import EYE, ER, H_, NOS, SKULLISH, near, skull_uv

PAL = dict(cream=lin(232, 221, 198), ash=lin(200, 188, 166), mid=lin(158, 145, 126), slate=lin(104, 95, 86), night=lin(52, 47, 46), dark=lin(34, 32, 34), skin=lin(92, 92, 96), skin2=lin(54, 54, 59), amber=lin(178, 124, 66), amber2=lin(104, 68, 46), leg=lin(98, 92, 88), leg2=lin(58, 54, 55),
           hoof=lin(40, 36, 36), hoof2=lin(118, 104, 88), mouth=lin(150, 88, 84), throat=lin(62, 34, 38), tongue=lin(162, 100, 98), tooth=lin(226, 214, 186))


def tile(q):
    """Which of the eight painted plumes a loose lock uses: two for the arm, two for throat and breast, four for the tail."""
    if q['kind'] == 0: return int(q['order'] * 1.999)
    if q['kind'] == 3: return 2 + int(q['order'] * 1.999)
    return 4 + int(q['order'] * 1.999) + (2 if q['root'][0] < -3.35 else 0)


def feather(t, c, k):
    """Colour of one loose lock: t along it, c across (-1..1), k = which tile. Used for the full-detail plumes and for the small picture the light version shares."""
    P, o = PAL, np.ones((len(t), 1)); n = noise(np.c_[t * .7, c * .9, k * 7.3 + 0 * t], .16, 31, 2); st = noise(np.c_[t * .5, c * 1.6, k * 5.1 + 0 * t], .085, 32, 3)
    root, mid_, tip, a, b = (('mid', 'ash', 'cream', .35, .85), ('mid', 'ash', 'cream', .30, .80), ('mid', 'mid', 'ash', .35, .85), ('night', 'night', 'slate', .55, 1.0))[k // 2]; C = mix(P[root] * o, P[mid_], S(.05, .45, t + .12 * n)); C = mix(C, P[tip], (.72 + .10 * (k % 2)) * S(a, b, t + .16 * n)); C = C * (1 + .26 * st + .08 * (k % 2 - .5))[:, None]; return C * (1 - .24 * S(.7, 1, np.abs(c)))[:, None]


def skin(V, F, G, c):
    W, N = c['base'].astype(float), c['N'].astype(float); P, one = PAL, np.ones((len(V), 1)); A, NA = fold_y(W, N); x, y, z = A.T; u, v = skull_uv(A); fe, ft, fc_, fr, fid, s, t = (c[k].astype(float) for k in ('fe', 'ft', 'fc', 'fr', 'fid', 's', 't')); bare = c['z_bare'].astype(float); fe = fe * (fid >= 0); hz = near(A)
    n1, n2, n3 = noise(W, .80, 61, 3), noise(W, .24, 62, 3), noise(W, .06, 63, 2); leg, arm = c['leg'].astype(float), c['arm'].astype(float); r = np.random.default_rng(4).random(int(fid.max()) + 2); jit = (r[fid.astype(int)] - .5) * fe
    ht = t * (1 - leg) + leg * np.interp(z, [.6, 1.1, 1.5, 1.9], [.30, .34, .44, .60]) - .12 * leg * S(.2, -.5, NA[:, 1]); ht = ht * (1 - arm) + arm * np.interp(z, [1.1, 1.4, 1.8], [.62, .52, .46]) + .07 * n1 + .06 * n2 + .20 * jit
    C = mix(P['cream'] * one, P['ash'], S(.20, .50, ht)); C = mix(C, P['mid'], .90 * S(.52, .84, ht)); C = mix(C, P['slate'], .55 * S(.84, 1.06, ht))
    # broken charcoal bars, made of whole locks: over back and flank, down the haunch, closing to rings on the tail
    ph = (s + .22 * (t - .6) * (s > -1) + .24 * n1 + .10 * n2 + .05 * jit) / np.interp(s, [-4.5, -2, 0, 2.2], [.34, .40, .42, .34]); bar = S(.10, .72, np.cos(2 * np.pi * ph) + .55 * jit + .75 * n2); reach = np.interp(s, [-4.2, -2.6, -.8, .4, 1.4, 2.3], [-.2, .22, .44, .50, .52, .62]); bar = bar * S(reach, reach + .20, t + .16 * n2 + .22 * jit) * (1 - arm); body = bar * (1 - leg)
    ph2 = (z + .30 * x + .08 * n2 + .04 * jit) / .27; hbar = S(.15, .75, np.cos(2 * np.pi * ph2) + .55 * jit) * leg * S(.85, 1.15, z + .15 * n2) * S(.0, .5, NA[:, 1] + .3 * n2); C = mix(C, P['night'], .84 * np.maximum(body, .80 * hbar)); C = mix(C, P['night'], .88 * S(-3.35, -3.85, s + .16 * n2 + .25 * jit))
    nk = S(1.55, 2.2, s) * (1 - arm); C = mix(C, P['cream'], .60 * nk * S(.80, .50, t + .1 * n2) * (1 - .8 * bar)); C = mix(C, P['night'], .55 * nk * S(.86, 1.0, t + .08 * n2 + .12 * jit))
    # every lock: dark root, paler end, fine strands along it
    strand = noise(np.c_[ft * .8, fc_ * .9, fid * 1.71], .075, 5, 3) * fe; C = mix(C, C * .55, fe * .58 * S(.50, .10, ft)); C = mix(C, .60 * C + .40 * P['cream'], .42 * fe * S(.60, 1.0, ft) * S(1.1, .5, ht) * (1 - .8 * bar)); C = C * (1 + .26 * jit + .36 * strand)[:, None]; C = mix(C, C * .58, fe * .5 * S(.72, 1., np.abs(fc_)))
    C = mix(C, C * .55, c['fe'].astype(float) * (fid < 0))                                                                     # undercoat, where no lock lies
    # bare feet and hands
    low = mix(P['leg'] * one, P['leg2'], np.clip(.55 * S(.36, .04, z) + .45 * S(-.2, .5, n2) + .35 * S(.3, .9, c['rnd'].astype(float)), 0, 1)); C = mix(C, low, bare * ~hz)
    # bare face: charcoal, lighter along the lips; amber horns, brow and crest
    fc = np.minimum.reduce([G[k] for k in SKULLISH]); hd = S(.05, .0, fc) * hz * bare; Hc = mix(P['skin'] * one, P['skin2'], np.clip(.70 * S(30, 200, v + 30 * n2) + .35 * S(.5, 1, c['rnd'].astype(float)) + .25 * n2, 0, 1)); Hc = mix(Hc, P['ash'], .42 * S(-10, -90, v + 26 * n2) + .16 * S(40, -30, v + 20 * n3) * S(560, 300, u))
    topv = v - np.interp(u, H_.UP[:, 0], H_.UP[:, 1]); hn = np.maximum(c['z_horn'].astype(float), .85 * S(-52, -16, topv + 12 * n3) * S(90, 170, u) * S(640, 540, u)); Hc = mix(Hc, mix(P['amber'] * one, P['amber2'], np.clip(.45 + .8 * n3 - .5 * S(370, 405, v), 0, 1)), .90 * hn); C = mix(C, Hc, hd)
    rr = np.hypot((u - EYE[0]) / 1.15, v - EYE[1]) * 1e-3 / ER; C = mix(C, P['dark'], .70 * (y > .05) * hz * S(1.55, 1.10, rr + .10 * n2) * S(.05, 0, fc)); C = mix(C, P['dark'], .7 * S(34, 16, np.hypot((u - NOS[0]) * 1.1, (v - NOS[1]) * .9) + 2 * n2) * (fc < .02) * hz)
    q = dict(c); q['bd'] = np.where(fe > .3, .55 + .4 * ft, c['bd']); q['rnd'] = np.where(fe > .3, fr, c['rnd']); C, wash = finish(V, F, C, q, 0 * x, .1, 1.5); line = c['line'].astype(float)
    M = mix(P['mouth'] * one, P['throat'], S(380, 640, u)); C = mix(C, M, line); C = mix(C, P['throat'] * .35, S(.003, -.004, G['nostril']) * (u < 200) * hz)
    rough = np.where(fe > .3, .88, .62) + .05 * n2 + .06 * wash - .14 * c['z_horn'] * hd; return np.c_[np.clip(C, 0, 1), np.clip(rough * (1 - line) + .28 * line, .2, .95)]


if __name__ == '__main__':
    D = sys.argv[1]; s, g, c = np.load(f'{D}/skin.npz'), np.load(f'{D}/groups.npz'), dict(np.load(f'{D}/cells.npz')); d = dict(s); d['C'] = skin(s['V'].astype(float), s['F'], dict(zip(g['names'], g['G'].T)), c).astype('f4'); np.savez(f'{D}/skin.npz', **d)
    paint_parts(D, PAL, ER, ((226, 170, 52), (140, 78, 24), (246, 214, 112)), look=(.16, .97, -.04), pupil=(.34, .34)); d = dict(np.load(f'{D}/vane.npz')); C = np.zeros((len(d['V']), 4)); K = np.array([tile(q) for q in vanes()])[d['K']]
    for k in range(8): m = K == k; C[m] = np.c_[feather(d['U'][m, 0].astype(float), d['U'][m, 1].astype(float), k), np.full(m.sum(), .84)] if m.any() else 0
    d['C'] = np.clip(C, 0, 1).astype('f4'); np.savez(f'{D}/vane.npz', **d)
