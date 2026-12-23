"""Muscle, folds, finger bones and skin for the Mosasaurus. Mosasaur skin is known: small scales in slanting rows all over (Platecarpus, Lindgren and others 2010), so the whole body has a fine, low pattern."""
import numpy as np
from skin import *
from sdf import normals
from bits import fold_lines
from quad import fold_y, pack_scales
from head import *
from body import FORE, HIND, TRUNK, TAIL, SPINE, blade

S = smoothstep


def zones(A, NA, G):
    u, v = skull_uv(A); fc = np.minimum.reduce([G[k] for k in SKULLISH]); lim = np.minimum(G['fore'], G['hind']); fl = S(.04, -.008, lim); t1, c1 = blade(A, FORE); t2, c2 = blade(A, HIND); q = G['fore'] < G['hind']; t, c = np.where(q, t1, t2), np.where(q, c1, c2)
    r = np.hypot((u - EYE[0]) / 1.12, v - EYE[1]) * 1e-3 / ER; hd = S(.10, .0, fc) * S(1560, 1200, u); return dict(fl=fl * S(.10, .24, t), t=t, c=c, fore=q * 1., r=r, hd=hd)


def fingers(t, c):
    f = np.zeros(len(t))
    for j, (s, e) in enumerate(((.62, .95), (.34, .97), (.02, .94), (-.30, .88), (-.60, .78))): w = .085 + .02 * (1 - t); f = np.maximum(f, np.exp(-((c - s * S(.22, .55, t)) / w) ** 2) * S(.28, .46, t) * S(e, e - .2, t) * (.70 + .30 * np.cos(t * 58 + j)))
    return f


def height(x, z):
    """Place up the side: -1 belly .. 1 back."""
    t = np.array(TAIL); k = np.r_[t[1:][::-1, 0], TRUNK[2:-5][::-1, 0]]; c = np.r_[t[1:][::-1, 2], TRUNK[2:-5][::-1, 1:3].mean(1)]; r = np.r_[t[1:][::-1, 3], (TRUNK[2:-5][::-1, 1] - TRUNK[2:-5][::-1, 2]) / 2]; o = np.argsort(k); return (z - np.interp(x, k[o], c[o])) / np.maximum(np.interp(x, k[o], r[o]), .03)


def face(b):
    W = lambda *p: [tuple(sk2w(np.array((u, 0, v), float) * 1e-3)[0][[0, 2]]) for u, v in p]; K = b.stroke
    K(W((1130, 230), (1180, 120), (1160, -10), (1090, -90)), .080, .010, .4, (.45, .4)); K(W((980, 40), (1080, 60), (1160, 40)), .050, -.008, .4, (.4, .4)); K(W((520, 120), (640, 150), (760, 170)), .05, -.006, .4, (.4, .4))


def fields(A, NA, G, Z):
    x, y, z = A.T; u, v = skull_uv(A); fl = lambda q, w, sd, **k: fold_lines(A, q, w, sd, **k); h = np.zeros(len(A)); f, t, c = Z['fl'], Z['t'], Z['c']; off = (1 - f) * (1 - Z['hd']); q = height(x, z); mid = np.exp(-(y / .06) ** 2) * S(.55, .85, NA[:, 2])
    h += off * mid * S(3.4, 2.9, x) * S(-5.0, -4.4, x) * .012                                                                    # a low keel down the back
    side = off * S(.2, .6, np.abs(NA[:, 1])); amp = .65 + .6 * noise(A, 1.6, 28, 2)
    h += side * amp * S(3.4, 2.4, x) * S(-6.4, -5.2, x) * (.009 * np.exp(-((q - .45) / .16) ** 2) - .006 * np.exp(-((q - .12) / .12) ** 2) + .008 * np.exp(-((q + .30) / .22) ** 2))                                              # long swimming muscles, a groove between them
    h += side * S(-1.2, -2.2, x) * S(-6.8, -6., x) * .0020 * np.cos((x + .30 * np.abs(q - .1)) / .30 * 2 * np.pi) * S(.95, .6, np.abs(q)) * amp                          # muscle blocks of the tail, in shallow chevrons
    rb = off * S(2.7, 2.1, x) * S(-.6, .1, x) * S(-.75, -.45, q) * S(.45, .2, q); h += rb * .0018 * (.4 + 1. * noise(A, .9, 26, 2)) * np.cos((x + .35 * (z - 2.)) / .24 * 2 * np.pi) + off * .020 * noise(A, .75, 24, 2) * S(-5, -3.5, x)      # ribs, faint
    n_ = off * S(2.4, 3.1, x) * S(4.0, 3.5, x); h += n_ * .008 * fl(x - .30 * z + .08 * np.sin(z * 5), .22, 21, warp=.35, rough=.6) * S(.55, -.2, q)                                                                 # neck folds
    ax = off * (np.exp(-((x - 1.55) / .30) ** 2) * S(1.85, 1.55, z) + np.exp(-((x + 2.15) / .26) ** 2) * S(2.02, 1.80, z)) * S(.25, .5, np.abs(y)); h += ax * .016 * fl(x + .55 * z, .15, 25, warp=.35, rough=.7)                                           # creases behind each paddle
    lm = S(.05, -.008, np.minimum(G['fore'], G['hind'])); h += lm * .016 * S(.34, .08, t) * fl(t * 2.2 + .15 * c, .16, 16, warp=.4, rough=.7) + f * .010 * np.exp(-((t - .40) / .10) ** 2) * fl(t * 2.2 + .08 * c, .12, 15, warp=.35, rough=.7)
    h += f * .0050 * np.interp(t, [.25, .6, 1], [1, .9, .5]) * (fingers(t, c) - .22) * S(-.1, .4, np.abs(NA[:, 2]))
    fk = off * S(-5.0, -5.4, x); h += fk * .0008 * np.cos((x * .8 - z * .9) / .085 * 2 * np.pi + 3 * noise(A, .5, 29, 2)) * S(.4, .8, np.abs(NA[:, 1]))                                      # stiffening rays in the fluke
    n_, r = Z['hd'], Z['r']; h += .0030 * n_ * S(1.05, 1.3, r) * S(2.6, 1.7, r) * fl(r * ER + .008 * noise(A, .06, 33), .022, 31, warp=.25, rough=.75) + .0050 * n_ * S(-60, -170, v) * fl((u * .8 + v) * 1e-3, .070, 32, warp=.5, rough=.65) + .0060 * n_ * noise(A, .13, 35, 3) * S(1.2, 1.8, r)
    lip = n_ * S(60, 30, np.abs(v - np.interp(u, H_.UP[:, 0], H_.UP[:, 2]) - 30)) * S(1000, 900, u); h += lip * .0016 * np.cos(u / 62 * 2 * np.pi)                                                              # a row of low lip scales
    return h * (1 - S(1.45, 1.15, r) * (y > .06) * Z['hd'])


def scale_size(A, Z):
    s = np.full(len(A), .040); s = s * (1 - Z['fl']) + Z['fl'] * np.interp(Z['t'], [0, .5, 1], [.040, .036, .026]); return s * (1 - Z['hd']) + Z['hd'] * np.interp(skull_uv(A)[0], [0, 500, 1300], [.020, .026, .038]) * np.interp(Z['r'], [1, 1.9], [.45, 1])


def sculpt(V, F, m, out, amp):
    f0 = V.copy(); b = Brush(V, F); face(b); G = dict(zip(m.gn, m.groups_at(V).T)); V = b.apply(); N = normals(V, F); A, NA = fold_y(V, N); Z = zones(A, NA, G); V = V + N * fields(A, NA, G, Z)[:, None]
    if amp:
        N = normals(V, F); A, NA = fold_y(V, N); line = mouth_lining(A, NA) * (A[:, 0] > 3.4); lid = 1 - S(1.40, 1.05, Z['r']) * (A[:, 1] > .06) * Z['hd']
        h, cell, bd, rnd = pack_scales(V, A, scale_size(A, Z), 0 * A[:, 0], amp=1.); h = amp * h * (1 - line) * lid * (.40 + .25 * Z['hd'])
        c = lambda q: np.asarray(q, 'f4'); np.savez(f'{out}/cells.npz', cell=cell.astype('i4'), bd=c(bd), rnd=c(rnd), line=c(line), base=c(f0), N=c(N), **{'z_' + k: c(q) for k, q in Z.items()}); V = V + N * h[:, None]
    return V
