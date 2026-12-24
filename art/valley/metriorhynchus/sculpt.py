"""Soft form and skin for the Metriorhynchus. Skin kept on several slabs of its close relatives is smooth, with no scales and no armour, only fine folds across and along the body (Spindler and others 2021): so soft folds, faint finger bones in the paddles, and a fine grain that keeps wet skin from looking like plastic."""
import numpy as np
from skin import *
from sdf import normals
from bits import fold_lines
from quad import fold_y
from head import *
from body import FORE, HIND, TRUNK, TAIL, X, Z as ZQ, blade

S = smoothstep
Z0 = float(ZQ(20))      # height at which the two lobes of the fluke part


def zones(A, NA, G):
    u, v = skull_uv(A); fc = np.minimum.reduce([G[k] for k in SKULLISH]); lim = np.minimum(G['fore'], G['hind']); fl = S(.04, -.008, lim); t1, c1 = blade(A, FORE); t2, c2 = blade(A, HIND); q = G['fore'] < G['hind']; t, c = np.where(q, t1, t2), np.where(q, c1, c2)
    r = np.hypot(u - EYE[0], v - EYE[1]) * 1e-3 / ER; hd = S(.10, .0, fc) * S(1880, 1560, u); return dict(fl=fl * S(.10, .24, t), t=t, c=c, fore=q * 1., r=r, hd=hd)


def fingers(t, c):
    """Five fingers side by side under one skin."""
    f = np.zeros(len(t))
    for j, (s, e) in enumerate(((.66, .92), (.36, .97), (.06, .96), (-.24, .90), (-.54, .78))): w = .085; f = np.maximum(f, np.exp(-((c - s * S(.16, .50, t)) / w) ** 2) * S(.24, .42, t) * S(e, e - .2, t) * (.72 + .28 * np.cos(t * 82 + 2 * j)))
    return f


def height(x, z):
    """Place up the side: -1 belly .. 1 back."""
    t = np.array(TAIL); k = np.r_[t[2:][::-1, 0], TRUNK[2:-5][::-1, 0]]; c = np.r_[t[2:][::-1, 2], TRUNK[2:-5][::-1, 1:3].mean(1)]; r = np.r_[t[2:][::-1, 3], (TRUNK[2:-5][::-1, 1] - TRUNK[2:-5][::-1, 2]) / 2]; o = np.argsort(k); return (z - np.interp(x, k[o], c[o])) / np.maximum(np.interp(x, k[o], r[o]), .03)


def face(b):
    W = lambda *p: [tuple(sk2w(np.array((u, 0, v), float) * 1e-3)[0][[0, 2]]) for u, v in p]; K = b.stroke
    K(W((1500, 240), (1570, 120), (1540, -10)), .080, .009, .4, (.45, .4)); K(W((560, 56), (760, 70), (1000, 100)), .036, -.006, .4, (.4, .4)); K(W((1330, 60), (1420, 90), (1500, 70)), .050, -.007, .4, (.4, .4))


def fields(A, NA, G, Z):
    x, y, z = A.T; u, v = skull_uv(A); fl = lambda q, w, sd, **k: fold_lines(A, q, w, sd, **k); h = np.zeros(len(A)); f, t, c = Z['fl'], Z['t'], Z['c']; off = (1 - f) * (1 - Z['hd']); q = height(x, z)
    side = off * S(.2, .6, np.abs(NA[:, 1])); amp = .65 + .6 * noise(A, 1.3, 28, 2); trunk = S(X(2640), X(2520), x)
    h += side * trunk * amp * (.007 * np.exp(-((q - .42) / .18) ** 2) - .005 * np.exp(-((q - .08) / .13) ** 2) + .006 * np.exp(-((q + .34) / .22) ** 2)) * S(1.7, 1.1, x)      # swimming muscles, a shallow groove between them
    h += off * trunk * .012 * noise(A, .70, 24, 2)
    n_ = off * S(.95, 1.25, x) * S(2.1, 1.75, x); h += n_ * .0048 * fl(x - .30 * z + .08 * np.sin(z * 5), .16, 21, warp=.35, rough=.6) * S(.45, -.3, q)                                                                 # soft folds of the throat
    ax = off * (np.exp(-((x - X(848)) / .17) ** 2) * S(1.80, 1.58, z) + np.exp(-((x - X(1705)) / .20) ** 2) * S(1.74, 1.56, z)) * S(.15, .35, np.abs(y)); h += ax * .0085 * fl(x + .55 * z, .11, 25, warp=.35, rough=.7)                                           # creases behind each paddle
    lm = S(.05, -.008, np.minimum(G['fore'], G['hind'])); h += lm * .0085 * S(.30, .06, t) * fl(t * 1.6 + .12 * c, .12, 16, warp=.4, rough=.7)
    h += f * .0042 * np.interp(t, [.2, .6, 1], [1, .9, .5]) * (fingers(t, c) - .22) * S(-.1, .4, np.abs(NA[:, 2]))
    fk = off * S(X(2640), X(2740), x) * S(.5, .85, np.abs(NA[:, 1])); h += fk * .0010 * noise(np.c_[(x + .8 * np.abs(z - Z0)) * .9, y, (z - Z0) * .18], .05, 29, 2)                                                       # stiff fibres run along each lobe
    n_, r = Z['hd'], Z['r']; h += .0028 * n_ * S(1.12, 1.3, r) * S(1.9, 1.4, r) * fl(r * ER + .008 * noise(A, .06, 33), .024, 31, warp=.25, rough=.75) + .0035 * n_ * S(-50, -130, v) * fl((u * .8 + v) * 1e-3, .070, 32, warp=.5, rough=.65) + .0042 * n_ * noise(A, .13, 35, 3) * S(1.2, 1.8, r) * S(300, 900, u)
    h += .0018 * off * trunk * fl(x + .10 * z + .03 * np.sin(z * 4), .060, 44, warp=.5, rough=.8) * S(-.1, .5, noise(A, .55, 45, 2)) + .0012 * off * trunk * fl(z - .06 * x, .052, 46, warp=.5, rough=.8) * S(.0, .5, noise(A, .6, 47, 2))      # fine folds across and along the body, in patches, as on the slabs
    h += .0009 * noise(A, .040, 41, 3) * (1 - .5 * f)                                                                                                                                                               # fine grain
    return h * (1 - S(1.45, 1.15, r) * (y > .06) * Z['hd'])


def sculpt(V, F, m, out, amp):
    f0 = V.copy(); b = Brush(V, F); face(b); G = dict(zip(m.gn, m.groups_at(V).T)); V = b.apply(); N = normals(V, F); A, NA = fold_y(V, N); Z = zones(A, NA, G); V = V + N * fields(A, NA, G, Z)[:, None]
    if amp:      # no scales on the skin: the shared colour steps only need somewhere to read "no scale edge here"
        N = normals(V, F); A, NA = fold_y(V, N); line = mouth_lining(A, NA) * (A[:, 0] > 1.75); c = lambda q: np.asarray(q, 'f4'); one = np.ones(len(V))
        np.savez(f'{out}/cells.npz', cell=np.zeros(len(V), 'i4'), bd=c(one), rnd=c(.5 + .3 * noise(A, .05, 43, 2)), line=c(line), base=c(f0), N=c(N), **{'z_' + k: c(q) for k, q in Z.items()})
    return V
