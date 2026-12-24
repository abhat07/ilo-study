"""Colour by body region, computed from the shape, so it re-applies itself after any shape change.
Dark olive-brown above, carried well down the flank with a ragged edge, cream below, a few small dark flecks and a dark fluke. No colour is known from any fossil of this group: dark above and pale below is usual in open-water hunters, the rest is a guess. No bands or rows of blotches: they read as the Mosasaurus's bars, and close up as armour, which this animal had lost.
python paint.py BUILDDIR  -> writes colour + roughness ('C') into every piece in that folder."""
import sys, numpy as np
from scipy.spatial import cKDTree
from skin import noise, smoothstep as S
from bits import mix
from quad import finish, fold_y, lin, paint_parts
from head import EYE, ER, NOS, skull_uv
from body import X
from sculpt import height, Z0

PAL = dict(cream=lin(214, 207, 188), sand=lin(180, 169, 143), buff=lin(142, 131, 106), umber=lin(112, 103, 80), slate=lin(90, 84, 65), deep=lin(68, 64, 51), ink=lin(38, 36, 30), dark=lin(24, 23, 26), pale=lin(178, 170, 152),
           hoof=lin(70, 60, 48), hoof2=lin(150, 134, 104), tooth=lin(232, 222, 196), mouth=lin(172, 112, 104), throat=lin(58, 32, 36), tongue=lin(172, 114, 108))


def flecks(W, gap, size, seed, thick):
    """Soft-edged flecks of mixed size, longer across the body than along it; `thick` (0 to 1 at each point) is how crowded they are."""
    r = np.random.default_rng(seed); q = W * [1.35, 1, .8]; pick = r.choice(len(q), 60000); key = np.floor(q[pick] / gap).astype(int); at = pick[np.unique(key, axis=0, return_index=True)[1]]; at = at[r.random(len(at)) < thick[at]]
    d, i = cKDTree(q[at]).query(q, k=2, workers=-1); w = (r.uniform(*size, len(at)) * (.7 + .5 * thick[at]))[i]; return np.max(S(1.15, .70, d / w + .25 * noise(W, .05, seed + 1, 2)[:, None]) * r.uniform(.6, 1, len(at))[i], axis=1)


def skin(V, F, G, c):
    W, N = c['base'].astype(float), c['N'].astype(float); P, one = PAL, np.ones((len(V), 1)); A, NA = fold_y(W, N); x, y, z = A.T; u, v = skull_uv(A); Z = {k[2:]: c[k].astype(float) for k in c if k.startswith('z_')}
    n1, n2, n3 = noise(W, 1.2, 61, 3), noise(W, .36, 62, 3), noise(W, .10, 63, 2); hd = Z['hd']; fin = S(X(2650), X(2760), x); q = np.clip(height(x, z), -1.2, 1.2) * .75 + .32 * NA[:, 2]
    p_ = 1230 - x / .003; edge = np.interp(p_, [480, 700, 900, 1250, 1600, 1900, 2300, 2650], [-.12, -.26, -.36, -.42, -.34, -.26, -.26, -.36]); h = q - edge + .20 * n1 + .20 * n2 + .05 * n3      # edge of the darker back
    C = mix(P['cream'] * one, P['sand'], .75 * S(-.66, -.32, h + .08 * n3)); C = mix(C, P['buff'], .85 * S(-.36, -.10, h + .05 * n3)); C = mix(C, P['umber'], .95 * S(-.12, .10, h + .04 * n3)); C = mix(C, P['slate'], .9 * S(.10, .42, h + .05 * n3)); C = mix(C, P['deep'], .85 * S(.48, .92, q + .16 * n2))
    off = 1 - hd * S(1860, 1560, u); C = mix(C, P['deep'], .45 * S(.05, .55, n2 + .6 * n1) * S(-.02, .30, h))      # slow uneven darkening, no pattern
    C = mix(C, P['ink'], .60 * flecks(W, .070, (.012, .026), 74, .30 * S(-.34, .10, h) * S(-.5, .4, n2 + .7 * n1) * off * (1 - fin)))
    up = S(-.2, .5, z - Z0); Cf = mix(P['deep'] * one, P['ink'], .75 * S(-.3, .5, n2 + 1.4 * np.abs(z - Z0) - .5)); C = mix(C, Cf, fin * .95)                                      # fluke
    # paddles: dark above, pale below, darker towards the tip
    top = .5 + .5 * NA[:, 2] + .08 * n2; Ct = mix(P['slate'] * one, P['ink'], .8 * S(-.1, .8, n2 + 1.2 * (Z['t'] - .4))); Cb = mix(P['sand'] * one, P['umber'], np.clip(.85 * S(.25, .85, Z['t'] + .2 * n2), 0, 1)); Cp = mix(Cb, Ct, S(.32, .52, top)); C = mix(C, Cp, S(.05, -.006, np.minimum(G['fore'], G['hind'])) * S(.10, .30, Z['t'] + .06 * n2))
    # head: dark roof and snout, a dark mask through the eye, cream throat and lower cheek
    s = v - np.interp(u, [0, 500, 850, 1236, 1500, 1800], [4, 6, 14, 40, 40, 30]) + 12 * n3 + 26 * n2; Hc = mix(P['cream'] * one, P['sand'], .6 * S(-120, -50, s)); Hc = mix(Hc, P['buff'], .8 * S(-52, -14, s)); Hc = mix(Hc, P['umber'], .95 * S(-18, 12, s)); Hc = mix(Hc, P['slate'], .92 * S(16, 62, s)); Hc = mix(Hc, P['deep'], .8 * S(90, 190, s + 30 * n1)); Hc = mix(Hc, P['umber'], .85 * S(230, 40, u + 30 * n2))
    Hc = mix(Hc, P['ink'], .55 * flecks(W, .055, (.010, .024), 78, np.clip(.32 * S(-20, 50, s) * hd, 0, 1))); C = mix(C, Hc, hd * S(1860, 1560, u + 120 * n2)); r = Z['r']; e = (y > .06) * hd
    C = mix(C, P['dark'], .72 * e * S(1.62, 1.22, r + .10 * n3)); C = mix(C, P['deep'], .60 * np.exp(-((v - EYE[1] + .22 * (u - EYE[0])) / 40) ** 2) * S(EYE[0] + 60, EYE[0] + 130, u) * S(1640, 1420, u) * hd)
    C, wash = finish(V, F, C, c, 0 * x, .05, 2.); line = c['line']; M = mix(P['mouth'] * one, P['throat'], S(640, 1040, u)); C = mix(C, M, line); C = mix(C, P['throat'] * .35, S(.004, -.006, G['nostril']) * hd)
    rough = .50 + .05 * n2 + .08 * wash; return np.c_[np.clip(C, 0, 1), np.clip(rough * (1 - line) + .28 * line, .2, .95)]


if __name__ == '__main__':
    D = sys.argv[1]; s, g, c = np.load(f'{D}/skin.npz'), np.load(f'{D}/groups.npz'), dict(np.load(f'{D}/cells.npz')); d = dict(s); d['C'] = skin(s['V'].astype(float), s['F'], dict(zip(g['names'], g['G'].T)), c).astype('f4'); np.savez(f'{D}/skin.npz', **d)
    paint_parts(D, PAL, ER, ((98, 64, 34), (40, 26, 17), (138, 100, 56)), pupil=(.46, .44))
