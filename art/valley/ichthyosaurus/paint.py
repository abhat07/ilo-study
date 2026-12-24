"""Colour by body region, computed from the shape, so it re-applies itself after any shape change.
Dark umber and slate above, cream below, with a soft pale sweep along the flank and over the hips. Dark above and pale below is known from a close relative (Lindgren and others 2018); the exact colours, the sweep and the spots are guesses.
python paint.py BUILDDIR  -> writes colour + roughness ('C') into every piece in that folder."""
import sys, numpy as np
from scipy.spatial import cKDTree
from skin import noise, smoothstep as S
from bits import mix
from quad import finish, fold_y, lin, paint_parts
from head import EYE, ER, NOS, skull_uv
from body import X
from sculpt import height

PAL = dict(cream=lin(232, 224, 204), sand=lin(206, 190, 160), buff=lin(176, 156, 126), umber=lin(130, 110, 90), slate=lin(94, 86, 80), deep=lin(62, 57, 56), dark=lin(24, 23, 26), pale=lin(178, 170, 152),
           hoof=lin(70, 60, 48), hoof2=lin(150, 134, 104), tooth=lin(232, 222, 196), mouth=lin(172, 112, 104), throat=lin(58, 32, 36), tongue=lin(172, 114, 108))


def spots(W, gap, size, seed):
    """Soft round spots of mixed size scattered over the skin, a little longer than wide."""
    r = np.random.default_rng(seed); q = W * [.72, 1, 1]; pick = q[r.choice(len(q), 24000)]; key = np.floor(pick / gap).astype(int); C = pick[np.unique(key, axis=0, return_index=True)[1]]; C = C[r.random(len(C)) < .62]
    d, i = cKDTree(C).query(q, workers=-1); w = r.uniform(*size, len(C))[i]; return S(1.25, .55, d / w) * r.uniform(.45, 1, len(C))[i]


def skin(V, F, G, c):
    W, N = c['base'].astype(float), c['N'].astype(float); P, one = PAL, np.ones((len(V), 1)); A, NA = fold_y(W, N); x, y, z = A.T; u, v = skull_uv(A); Z = {k[2:]: c[k].astype(float) for k in c if k.startswith('z_')}
    n1, n2, n3 = noise(W, 1.2, 61, 3), noise(W, .36, 62, 3), noise(W, .10, 63, 2); hd = Z['hd']; fin = S(X(2190), X(2300), x); q = np.clip(height(x, z), -1.2, 1.2) * .75 + .32 * NA[:, 2]
    # edge of the dark back: low over the shoulder, lowest under the back fin, then swept up over the hips
    p_ = 1050 - x / .003; edge = np.interp(p_, [420, 560, 760, 1000, 1240, 1420, 1600, 1760, 1950, 2150], [.02, .12, .04, -.08, -.20, -.06, .30, .34, .10, -.20]); h = q - edge + .10 * n1 + .07 * n2
    C = mix(P['cream'] * one, P['sand'], .75 * S(-.62, -.30, h + .08 * n3)); C = mix(C, P['buff'], .85 * S(-.34, -.10, h + .05 * n3)); C = mix(C, P['umber'], .95 * S(-.12, .08, h + .04 * n3)); C = mix(C, P['slate'], .92 * S(.08, .34, h + .05 * n3)); C = mix(C, P['deep'], .85 * S(.42, .90, q + .16 * n2))
    band = np.exp(-((h + .20) / .13) ** 2) * S(560, 760, p_) * S(1560, 1380, p_); C = mix(C, P['cream'], .55 * band)                                                          # a clean pale line just below the dark
    sad = np.exp(-(((p_ - 1660) / 170) ** 2)) * S(.05, .45, q); C = mix(C, P['pale'], .55 * sad * S(-.5, .3, n2 + .4 * n1))                                                     # pale saddle behind the back fin
    C = mix(C, P['pale'], .50 * spots(W, .115, (.013, .034), 74) * S(-.02, .26, h) * (1 - fin) * S(2.80, 2.70, z) * S(-.7, .1, n2 + .5 * n1)); C = mix(C, P['umber'], .42 * spots(W, .13, (.010, .022), 75) * S(-.44, -.16, h) * S(.04, -.10, h))      # small pale spots above, a few dark ones along the edge
    up = S(-.2, .5, z - 2.05); Cf = mix(P['slate'] * one, P['deep'], S(-.3, .5, n2 + 1.4 * np.abs(z - 2.05) - .5)); C = mix(C, Cf, fin * .95)                                      # fluke
    df = S(X(1080), X(1140), x) * S(X(1470), X(1430), x) * S(2.72, 2.84, z); C = mix(C, P['deep'], .8 * df)                                                                       # back fin
    # paddles: dark above, pale below, darker towards the tip
    top = .5 + .5 * NA[:, 2] + .08 * n2; Ct = mix(P['slate'] * one, P['deep'], S(-.2, .6, n2 + .9 * (Z['t'] - .4))); Cb = mix(P['sand'] * one, P['umber'], np.clip(.85 * S(.25, .85, Z['t'] + .2 * n2), 0, 1)); Cp = mix(Cb, Ct, S(.32, .52, top)); C = mix(C, Cp, S(.05, -.006, np.minimum(G['fore'], G['hind'])) * S(.10, .30, Z['t'] + .06 * n2))
    # head: dark roof and snout, a dark mask through the eye, cream throat and lower cheek
    s = v - np.interp(u, [0, 500, 850, 1072, 1300, 1560], [6, 8, 30, 70, 100, 150]) + 12 * n3 + 26 * n2; Hc = mix(P['cream'] * one, P['sand'], .6 * S(-120, -50, s)); Hc = mix(Hc, P['buff'], .8 * S(-52, -14, s)); Hc = mix(Hc, P['umber'], .95 * S(-18, 12, s)); Hc = mix(Hc, P['slate'], .92 * S(16, 62, s)); Hc = mix(Hc, P['deep'], .8 * S(90, 190, s + 30 * n1)); Hc = mix(Hc, P['umber'], .85 * S(230, 40, u + 30 * n2))
    Hc = mix(Hc, P['slate'], .85 * S(760, 420, u + 60 * n2) * S(-70, -30, v)); C = mix(C, Hc, hd * S(1540, 1260, u + 120 * n2)); r = Z['r']; e = (y > .06) * hd
    C = mix(C, P['dark'], .72 * e * S(1.62, 1.22, r + .10 * n3)); C = mix(C, P['deep'], .60 * np.exp(-((v - EYE[1] + .22 * (u - EYE[0])) / 40) ** 2) * S(EYE[0] + 60, EYE[0] + 130, u) * S(1440, 1240, u) * hd)
    C, wash = finish(V, F, C, c, 0 * x, .05, 2.); line = c['line']; M = mix(P['mouth'] * one, P['throat'], S(640, 1040, u)); C = mix(C, M, line); C = mix(C, P['throat'] * .35, S(.004, -.006, G['nostril']) * hd)
    rough = .40 + .05 * n2 + .08 * wash; return np.c_[np.clip(C, 0, 1), np.clip(rough * (1 - line) + .28 * line, .2, .95)]


if __name__ == '__main__':
    D = sys.argv[1]; s, g, c = np.load(f'{D}/skin.npz'), np.load(f'{D}/groups.npz'), dict(np.load(f'{D}/cells.npz')); d = dict(s); d['C'] = skin(s['V'].astype(float), s['F'], dict(zip(g['names'], g['G'].T)), c).astype('f4'); np.savez(f'{D}/skin.npz', **d)
    paint_parts(D, PAL, ER, ((98, 64, 34), (40, 26, 17), (138, 100, 56)), pupil=(.46, .44))
