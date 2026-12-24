"""Muscle, folds, flipper bones and skin for the Plesiosaurus. A plesiosaur with its skin preserved had smooth skin on the tail and small scales along the back edge of the flippers, so only that edge is scaly here."""
import numpy as np
from skin import *
from sdf import normals
from bits import fold_lines
from quad import fold_y, pack_scales
from head import *
from body import FORE, HIND, NECK, blade

S = smoothstep


def zones(A, NA, G):
    u, v = skull_uv(A); fc = np.minimum.reduce([G[k] for k in SKULLISH]); lim = np.minimum(G['fore'], G['hind']); fl = S(.03, -.005, lim); t1, c1 = blade(A, FORE); t2, c2 = blade(A, HIND); q = G['fore'] < G['hind']; t, c = np.where(q, t1, t2), np.where(q, c1, c2)
    r = np.hypot((u - EYE[0]) / 1.12, v - EYE[1]) * 1e-3 / ER; hd = S(.08, .0, fc) * S(880, 740, u); return dict(fl=fl * S(.10, .22, t), t=t, c=c, fore=q * 1., r=r, hd=hd, sc=fl * S(-.05, -.55, c) * S(.22, .40, t))


def fingers(t, c):
    """Long rows of small bones fanned through the flipper: 0..1."""
    f = np.zeros(len(t))
    for j, (s, e) in enumerate(((.58, .97), (.32, .95), (.04, .92), (-.24, .86), (-.52, .78))): w = .060 + .024 * (1 - t); f = np.maximum(f, np.exp(-((c - s * S(.28, .55, t)) / w) ** 2) * S(.30, .50, t) * S(e, e - .25, t) * (.74 + .26 * np.cos(t * 74 + j)))
    return f


def face(b):
    W = lambda *p: [tuple(sk2w(np.array((u, 0, v), float) * 1e-3)[0][[0, 2]]) for u, v in p]; K = b.stroke
    K(W((690, 100), (716, 30), (710, -50), (670, -120)), .042, .0026, .4, (.45, .4)); K(W((790, 110), (822, 30), (812, -70), (764, -140)), .048, .0022, .4, (.45, .4)); K(W((410, 8), (490, 24), (570, 10)), .030, -.0035, .4, (.4, .4))


def fields(A, NA, G, Z):
    x, y, z = A.T; u, v = skull_uv(A); fl = lambda q, w, sd, **k: fold_lines(A, q, w, sd, **k); h = np.zeros(len(A)); f, t, c = Z['fl'], Z['t'], Z['c']; off = (1 - f) * (1 - Z['hd']); mid = np.exp(-(y / .055) ** 2) * S(.55, .85, NA[:, 2])
    h += off * mid * S(5.2, 4.7, x) * S(-3.0, -2.4, x) * (.0040 + .0022 * S(-.1, .4, noise(A, .5, 27, 2)) * np.cos(x / .094 * 2 * np.pi)) * S(3., .8, np.abs(x) / np.where(x > 1.6, 1.8, 1.3))                                           # tips of the back bones under the skin
    cz = np.interp(x, NECK[:, 0], NECK[:, 1]); hd = np.interp(x, NECK[:, 0], NECK[:, 2]); q = (z - cz) / hd; nk = off * S(1.8, 2.5, x)
    h += nk * S(5.2, 4.4, x) * (.65 + .6 * noise(A, .8, 28, 2)) * (.0040 * np.exp(-((q - .42) / .16) ** 2) - .0030 * np.exp(-((q - .05) / .14) ** 2) + .0030 * np.exp(-((q + .38) / .18) ** 2)) * S(.2, .6, np.abs(NA[:, 1]))                                 # long muscles of the neck
    h += nk * .0034 * fl(x - .25 * z + .05 * np.sin(z * 9), .085, 21, warp=.35, rough=.6) * S(.35, -.3, q) + nk * S(4.6, 5.05, x) * .0036 * fl(x - .3 * z, .050, 22, warp=.35, rough=.6)
    rb = off * S(1.4, .8, x) * S(-1.3, -.7, x) * S(1.60, 1.75, z) * S(2.36, 2.2, z); h += rb * .0010 * (.5 + .9 * noise(A, .45, 26, 2)) * np.cos((x + .28 * (z - 2.)) / .135 * 2 * np.pi) + off * .009 * noise(A, .34, 24, 2) * S(2.2, 1.5, x)                                # ribs, faint
    ax = off * (np.exp(-((x - .66) / .16) ** 2) * S(1.98, 1.80, z) + np.exp(-((x + 1.42) / .15) ** 2) * S(2.02, 1.86, z)) * S(.15, .3, np.abs(y)); h += ax * .0075 * fl(x + .55 * z, .070, 25, warp=.35, rough=.7)                    # creases behind each flipper
    lm = S(.03, -.005, np.minimum(G['fore'], G['hind'])); h += lm * .0075 * S(.30, .06, t) * fl(t * 1.9 + .10 * c, .080, 16, warp=.4, rough=.7) + f * .0050 * np.exp(-((t - .40) / .09) ** 2) * fl(t * 1.9 + .05 * c, .060, 15, warp=.35, rough=.7)
    h += f * (.0030 * np.interp(t, [.3, .7, 1], [1, .8, .4]) * (fingers(t, c) - .22) * S(-.1, .4, np.abs(NA[:, 2]))) + f * .0035 * S(-.45, -.85, c) * fl(t * 1.9 + .10 * c, .050, 14, warp=.4, rough=.6)
    tl = off * S(-1.9, -2.4, x) * (1 - .75 * S(-2.6, -3.0, x)); h += tl * .0030 * fl(x + .3 * np.abs(z - 2.0), .060, 23, warp=.3, rough=.6)
    n_, r = Z['hd'], Z['r']; h += .0022 * n_ * S(1.05, 1.3, r) * S(2.6, 1.7, r) * fl(r * ER + .004 * noise(A, .03, 33), .010, 31, warp=.25, rough=.75) + .0018 * n_ * S(-50, -130, v) * fl((u * .8 + v) * 1e-3, .024, 32, warp=.5, rough=.65) + .0020 * n_ * noise(A, .045, 35, 3) * S(1.2, 1.8, r)
    h += (.0005 * fl(x + .1 * z, .030, 41, warp=.6, rough=.8) + .0004 * fl(z - .2 * x + .3 * y, .034, 42, warp=.6, rough=.8)) * off                                                        # fine wrinkles in smooth skin
    return h * (1 - S(1.45, 1.15, r) * (y > .03) * Z['hd'])


def scale_size(A, Z):
    s = np.full(len(A), .032); s = s * (1 - Z['fl']) + Z['fl'] * np.interp(Z['c'], [-1, -.5, 0, 1], [.022, .026, .032, .034]) * np.interp(Z['t'], [0, .5, 1], [1, 1, .7]); return s * (1 - Z['hd']) + Z['hd'] * .024 * np.interp(Z['r'], [1, 1.9], [.5, 1])


def sculpt(V, F, m, out, amp):
    f0 = V.copy(); b = Brush(V, F); face(b); G = dict(zip(m.gn, m.groups_at(V).T)); V = b.apply(); N = normals(V, F); A, NA = fold_y(V, N); Z = zones(A, NA, G); V = V + N * fields(A, NA, G, Z)[:, None]
    if amp:
        N = normals(V, F); A, NA = fold_y(V, N); line = mouth_lining(A, NA) * (A[:, 0] > 4.9); lid = 1 - S(1.40, 1.05, Z['r']) * (A[:, 1] > .03) * Z['hd']
        h, cell, bd, rnd = pack_scales(V, A, scale_size(A, Z), 0 * A[:, 0], amp=1.); h = amp * h * (1 - line) * lid * (.10 + .75 * Z['sc'] + .12 * Z['hd'])
        c = lambda q: np.asarray(q, 'f4'); np.savez(f'{out}/cells.npz', cell=cell.astype('i4'), bd=c(bd), rnd=c(rnd), line=c(line), base=c(f0), N=c(N), **{'z_' + k: c(q) for k, q in Z.items()}); V = V + N * h[:, None]
    return V
