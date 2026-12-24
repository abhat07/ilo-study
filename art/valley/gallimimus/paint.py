"""Colour by body region, computed from the shape, so it re-applies itself after any shape change.
A bird of open ground: streaked dove-grey coat, pale neck with a russet nape, cream-tipped wing fringe and tail plume, bare rose-grey legs, slate-blue face with a horn beak. No colour is known; all of it is a guess.
python paint.py BUILDDIR  -> writes colour + roughness ('C') into every piece in that folder."""
import sys, numpy as np
from skin import noise, smoothstep as S
from bits import mix
from quad import finish, fold_y, lin, paint_parts
from body import vanes
from head import EYE, ER, NOS, SKULLISH, near, skull_uv

PAL = dict(cream=lin(222, 208, 182), ash=lin(176, 164, 146), mid=lin(136, 124, 110), slate=lin(92, 84, 80), night=lin(54, 50, 52), dark=lin(36, 34, 37), rust=lin(150, 100, 68), skin=lin(118, 128, 140), skin2=lin(74, 84, 98), rose=lin(178, 112, 98), horn=lin(138, 124, 102), horn2=lin(62, 57, 56), flesh=lin(158, 126, 116), flesh2=lin(112, 94, 94), leg=lin(128, 112, 108), leg2=lin(76, 70, 74),
           hoof=lin(46, 42, 42), hoof2=lin(126, 114, 98), mouth=lin(150, 92, 90), throat=lin(64, 36, 40), tongue=lin(166, 104, 102))


def tile(q):
    """Which of the eight painted plumes a loose lock uses: four for the arm, four for the tail."""
    return (0 if q['kind'] == 0 else 4) + int(q['order'] * 3.999)


def feather(t, c, k):
    """Colour of one loose lock: t along it, c across (-1..1), k = which tile. Used for the full-detail plumes and for the small picture the light version shares."""
    P, o = PAL, np.ones((len(t), 1)); n = noise(np.c_[t * .7, c * .9, k * 7.3 + 0 * t], .16, 31, 2); st = noise(np.c_[t * .5, c * 1.6, k * 5.1 + 0 * t], .085, 32, 3)
    root, mid_, tip, a, b = (('slate', 'mid', 'cream', .42, .86) if k < 4 else ('slate', 'ash', 'cream', .30, .75)); C = mix(P[root] * o, P[mid_], S(.05, .45, t + .12 * n)); C = mix(C, P[tip], (.80 + .06 * (k % 3)) * S(a, b, t + .16 * n)); C = C * (1 + .30 * st + .05 * (k % 4 - 1.5))[:, None]; return C * (1 - .24 * S(.7, 1, np.abs(c)))[:, None]


def skin(V, F, G, c):
    W, N = c['base'].astype(float), c['N'].astype(float); P, one = PAL, np.ones((len(V), 1)); A, NA = fold_y(W, N); x, y, z = A.T; u, v = skull_uv(A); fe, ft, fc_, fr, fid, s, t = (c[k].astype(float) for k in ('fe', 'ft', 'fc', 'fr', 'fid', 's', 't')); bare = c['z_bare'].astype(float); fe = fe * (fid >= 0); hz = near(A)
    n1, n2, n3 = noise(W, .80, 61, 3), noise(W, .24, 62, 3), noise(W, .06, 63, 2); leg, arm = c['leg'].astype(float), c['arm'].astype(float); r = np.random.default_rng(4).random(int(fid.max()) + 2); jit = (r[fid.astype(int)] - .5) * fe
    ht = t * (1 - leg) + leg * np.interp(z, [1.8, 2.2, 2.7], [.36, .44, .58]); ht = ht * (1 - arm) + arm * np.interp(z, [1.1, 1.6, 2.2], [.74, .62, .48]) + .07 * n1 + .06 * n2 + .22 * jit
    C = mix(P['ash'] * one, P['mid'], S(.18, .46, ht)); C = mix(C, P['slate'], .92 * S(.46, .78, ht)); C = mix(C, P['night'], .62 * S(.80, 1.05, ht))
    # scattered dark streaks: single locks a shade darker or paler than their neighbours
    body = S(-3.0, -1.5, s) * S(2.3, 1.8, s); C = mix(C, P['night'], .62 * (jit > .33) * S(.25, .5, t) * body); C = mix(C, P['ash'], .45 * (jit < -.36) * S(.95, .6, t) * body)
    # neck: pale, a white collar where it meets the coat, a russet stripe down the nape
    nk = S(1.95, 2.55, s + .12 * n2 + .20 * jit) * (1 - arm); C = mix(C, P['cream'], .88 * nk); C = mix(C, P['ash'], .55 * S(2.9, 3.7, s) * S(.2, .5, t + .1 * n2)); C = mix(C, P['rust'], .80 * S(2.25, 2.9, s) * S(.66, .92, t + .10 * n2 + .10 * jit)); C = mix(C, P['slate'], .40 * S(3.3, 4.2, s) * S(.80, 1.0, t + .1 * n2))
    band = S(.35, .8, np.cos(2 * np.pi * (s + .08 * n2 + .06 * jit) / .52)) * S(-1.8, -2.7, s) * S(.30, .55, t); C = mix(C, P['night'], .50 * band); C = mix(C, P['cream'], .55 * S(-2.4, -3.4, s) * S(.45, .15, t + .1 * n2))
    # every lock: dark root, paler end, fine strands along it
    strand = noise(np.c_[ft * .8, fc_ * .9, fid * 1.71], .075, 5, 3) * fe; C = mix(C, C * .52, fe * .60 * S(.50, .10, ft)); C = mix(C, .55 * C + .45 * P['cream'], .45 * fe * S(.60, 1.0, ft) * S(1.1, .5, ht)); C = C * (1 + .30 * jit + .40 * strand)[:, None]; C = mix(C, C * .55, fe * .5 * S(.72, 1., np.abs(fc_)))
    C = mix(C, C * .55, c['fe'].astype(float) * (fid < 0))                                                                     # undercoat, where no lock lies
    # bare flank, thighs and shins: thin warm skin, greyer and darker towards the feet
    pores = noise(W, .014, 66, 2); low = mix(P['flesh'] * one, P['flesh2'], np.clip(.35 + .5 * n2 + .35 * S(2.3, 1.7, z) * (c['z_leg'] > .3), 0, 1)); low = mix(low, P['leg'], S(1.55, 1.05, z + .1 * n2)); low = mix(low, P['leg2'], np.clip(S(.95, .15, z + .08 * n2) * .8 + .3 * S(.4, .9, c['rnd'].astype(float)) * S(1.0, .8, z), 0, 1)); low = mix(low, P['leg2'], .30 * S(.1, .6, n1 + .6 * n2)); C = mix(C, low * (1 + .10 * pores)[:, None], bare * ~hz)
    # bare face: slate blue, darker on top, a rose flush behind the mouth and round the eye, horn beak
    fc = np.minimum.reduce([G[k] for k in SKULLISH]); hd = S(.045, .0, fc) * hz * bare; Hc = mix(P['skin'] * one, P['skin2'], np.clip(.75 * S(70, 165, v + 16 * n2) + .35 * S(.5, 1, c['rnd'].astype(float)) + .2 * n2, 0, 1)); Hc = mix(Hc, P['rose'], .60 * S(1, .30, np.hypot((u - 345) / 92, (v - 40 - .20 * (u - 345)) / 36) + .4 * n3)); Hc = mix(Hc, P['cream'], .45 * S(-8, -56, v + 10 * n2))
    bk = c['z_beak'].astype(float); Bk = mix(P['horn'] * one, P['horn2'], np.clip(S(20, 66, v) + .8 * S(34, 0, u) + .30 * n3, 0, 1)); Hc = mix(Hc, Bk, bk); C = mix(C, Hc, hd)
    rr = np.hypot((u - EYE[0]) / 1.15, v - EYE[1]) * 1e-3 / ER; C = mix(C, P['dark'], .60 * (y > .03) * hz * S(1.30, 1.02, rr + .10 * n2) * S(.05, 0, fc)); C = mix(C, P['dark'], .7 * S(22, 9, np.hypot((u - NOS[0]) * .7, (v - NOS[1]) * 1.6) + 2 * n2) * (fc < .02) * hz)
    q = dict(c); q['bd'] = np.where(fe > .3, .55 + .4 * ft, c['bd']); q['rnd'] = np.where(fe > .3, fr, c['rnd']); C, wash = finish(V, F, C, q, 0 * x, .1, 1.2); line = c['line'].astype(float)
    M = mix(P['mouth'] * one, P['throat'], S(140, 260, u)); C = mix(C, M, line * S(40, 95, u + 24 * n3)); C = mix(C, P['throat'] * .35, S(.003, -.004, G['nostril']) * (u < 160) * hz)
    rough = np.where(fe > .3, .88, .62) + .05 * n2 + .06 * wash - .22 * bk * hd; return np.c_[np.clip(C, 0, 1), np.clip(rough * (1 - line) + .28 * line, .2, .95)]


if __name__ == '__main__':
    D = sys.argv[1]; s, g, c = np.load(f'{D}/skin.npz'), np.load(f'{D}/groups.npz'), dict(np.load(f'{D}/cells.npz')); d = dict(s); d['C'] = skin(s['V'].astype(float), s['F'], dict(zip(g['names'], g['G'].T)), c).astype('f4'); np.savez(f'{D}/skin.npz', **d)
    paint_parts(D, PAL, ER, ((176, 98, 36), (104, 50, 20), (214, 150, 70)), pupil=(.44, .44)); d = dict(np.load(f'{D}/vane.npz')); C = np.zeros((len(d['V']), 4)); K = np.array([tile(q) for q in vanes()])[d['K']]
    for k in range(8): m = K == k; C[m] = np.c_[feather(d['U'][m, 0].astype(float), d['U'][m, 1].astype(float), k), np.full(m.sum(), .84)] if m.any() else 0
    d['C'] = np.clip(C, 0, 1).astype('f4'); np.savez(f'{D}/vane.npz', **d)
