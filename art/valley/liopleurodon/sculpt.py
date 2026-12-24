"""Muscle, folds, flipper bones and skin for the Liopleurodon. No pliosaur skin is known; a plesiosaur with its skin preserved had smooth skin on the tail and small scales along the back edge of the flippers, so the same is used here."""
import numpy as np
from skin import *
from sdf import normals
from bits import fold_lines
from quad import fold_y, pack_scales
from head import *
from body import FORE, HIND, blade, height

S = smoothstep


def zones(A, NA, G):
    u, v = skull_uv(A); fc = np.minimum.reduce([G[k] for k in SKULLISH]); lim = np.minimum(G['fore'], G['hind']); fl = S(.022, -.005, lim); t1, c1 = blade(A, FORE); t2, c2 = blade(A, HIND); q = G['fore'] < G['hind']; t, c = np.where(q, t1, t2), np.where(q, c1, c2)
    r = np.hypot((u - EYE[0]) / 1.12, v - EYE[1]) * 1e-3 / ER; hd = S(.08, .0, fc) * S(1350, 1060, u); return dict(fl=fl * S(.10, .22, t), t=t, c=c, fore=q * 1., r=r, hd=hd, sc=fl * S(-.05, -.55, c) * S(.22, .40, t))


def fingers(t, c):
    """Long rows of small bones fanned through the flipper: 0..1."""
    f = np.zeros(len(t))
    for j, (s, e) in enumerate(((.58, .97), (.32, .95), (.04, .92), (-.24, .86), (-.52, .78))): w = .062 + .024 * (1 - t); f = np.maximum(f, np.exp(-((c - s * S(.28, .55, t)) / w) ** 2) * S(.30, .50, t) * S(e, e - .25, t) * (.74 + .26 * np.cos(t * 74 + j)))
    return f


def face(b):
    W = lambda *p: [tuple(sk2w(np.array((u, 0, v), float) * 1e-3)[0][[0, 2]]) for u, v in p]; K = b.stroke
    K(W((1010, 226), (1050, 130), (1040, 30), (990, -40)), .080, .005, .4, (.45, .4)); K(W((880, 40), (960, 62), (1050, 50)), .045, -.006, .4, (.4, .4)); K(W((420, 104), (540, 124), (660, 140)), .040, -.005, .4, (.4, .4)); K(W((560, 40), (680, 66), (780, 60)), .034, .0035, .4, (.4, .4))


def fields(A, NA, G, Z):
    x, y, z = A.T; u, v = skull_uv(A); fl = lambda q, w, sd, **k: fold_lines(A, q, w, sd, **k); h = np.zeros(len(A)); f, t, c = Z['fl'], Z['t'], Z['c']; off = (1 - f) * (1 - Z['hd']); q = height(x, z); mid = np.exp(-(y / .05) ** 2) * S(.55, .85, NA[:, 2]); side = off * S(.2, .6, np.abs(NA[:, 1])); amp = .65 + .6 * noise(A, .8, 28, 2)
    h += off * mid * S(2.0, 1.6, x) * S(-2.2, -1.7, x) * (.0050 + .0020 * S(-.1, .4, noise(A, .5, 27, 2)) * np.cos(x / .085 * 2 * np.pi))                                                      # tips of the back bones under the skin
    h += side * amp * S(2.1, 1.6, x) * S(.2, .8, x) * (.0070 * np.exp(-((q - .42) / .17) ** 2) - .0050 * np.exp(-((q - .06) / .13) ** 2) + .0055 * np.exp(-((q + .36) / .20) ** 2))         # long muscles of the neck
    h += side * amp * S(-.7, -1.2, x) * S(-2.6, -2.2, x) * (.0050 * np.exp(-((q - .40) / .17) ** 2) - .0040 * np.exp(-((q - .05) / .13) ** 2))                                              # and of the tail
    h += off * S(2.25, 2.0, x) * S(1.05, 1.5, x) * .0052 * fl(x - .28 * z + .04 * np.sin(z * 9), .115, 21, warp=.35, rough=.6) * S(.45, -.3, q)                                               # neck folds
    rb = off * S(.85, .5, x) * S(-.95, -.55, x) * S(-.75, -.45, q) * S(.55, .25, q); h += rb * .0016 * (.4 + 1. * noise(A, .5, 26, 2)) * np.cos((x + .30 * (z - 2.)) / .125 * 2 * np.pi) + off * .010 * noise(A, .38, 24, 2) * S(-2.2, -1.6, x)      # ribs, faint
    ax = off * (np.exp(-((x - .74) / .15) ** 2) * S(1.98, 1.82, z) + np.exp(-((x + 1.10) / .15) ** 2) * S(2.02, 1.86, z)) * S(.15, .28, np.abs(y)); h += ax * .0085 * fl(x + .55 * z, .075, 25, warp=.35, rough=.7)                    # creases behind each flipper
    lm = S(.025, -.005, np.minimum(G['fore'], G['hind'])); h += lm * .0080 * S(.30, .06, t) * fl(t * 1.6 + .10 * c, .080, 16, warp=.4, rough=.7) + f * .0052 * np.exp(-((t - .40) / .09) ** 2) * fl(t * 1.6 + .05 * c, .060, 15, warp=.35, rough=.7)
    h += f * (.0034 * np.interp(t, [.3, .7, 1], [1, .8, .4]) * (fingers(t, c) - .22) * S(-.1, .4, np.abs(NA[:, 2]))) + f * .0036 * S(-.45, -.85, c) * fl(t * 1.6 + .10 * c, .048, 14, warp=.4, rough=.6)
    fn = off * S(-2.0, -2.2, x) * S(2.12, 2.18, z); h += fn * .0012 * np.cos((x * .8 - z * .9) / .055 * 2 * np.pi + 3 * noise(A, .3, 29, 2)) * S(.4, .8, np.abs(NA[:, 1]))                                      # stiffening rays in the low tail fin
    n_, r = Z['hd'], Z['r']; h += .0028 * n_ * S(1.05, 1.3, r) * S(2.6, 1.7, r) * fl(r * ER + .008 * noise(A, .06, 33), .018, 31, warp=.25, rough=.75) + .0044 * n_ * S(-60, -150, v) * fl((u * .8 + v) * 1e-3, .062, 32, warp=.5, rough=.65) + .0050 * n_ * noise(A, .11, 35, 3) * S(1.2, 1.8, r)
    pit = noise(A, .019, 36); h -= .0013 * n_ * S(.40, .60, pit) * S(520, 300, u) * S(8, 26, np.abs(v - np.interp(u, H_.UP[:, 0], H_.UP[:, 2])))      # the small pits seen on the snout and chin bones
    h += (.0009 * fl(x + .1 * z, .034, 41, warp=.6, rough=.8) + .0007 * fl(z - .2 * x + .3 * y, .038, 42, warp=.6, rough=.8)) * off                                                        # fine wrinkles in smooth skin
    return h * (1 - S(1.45, 1.15, r) * (y > .03) * Z['hd'])


def scale_size(A, Z):
    s = np.full(len(A), .026); s = s * (1 - Z['fl']) + Z['fl'] * np.interp(Z['c'], [-1, -.5, 0, 1], [.020, .024, .028, .030]) * np.interp(Z['t'], [0, .5, 1], [1, 1, .7]); return s * (1 - Z['hd']) + Z['hd'] * np.interp(skull_uv(A)[0], [0, 500, 1300], [.016, .020, .026]) * np.interp(Z['r'], [1, 1.9], [.5, 1])


def sculpt(V, F, m, out, amp):
    f0 = V.copy(); b = Brush(V, F); face(b); G = dict(zip(m.gn, m.groups_at(V).T)); V = b.apply(); N = normals(V, F); A, NA = fold_y(V, N); Z = zones(A, NA, G); V = V + N * fields(A, NA, G, Z)[:, None]
    if amp:
        N = normals(V, F); A, NA = fold_y(V, N); line = mouth_lining(A, NA) * (A[:, 0] > 2.2); lid = 1 - S(1.40, 1.05, Z['r']) * (A[:, 1] > .03) * Z['hd']
        h, cell, bd, rnd = pack_scales(V, A, scale_size(A, Z), 0 * A[:, 0], amp=1.); h = amp * h * (1 - line) * lid * (.12 + .70 * Z['sc'] + .12 * Z['hd'])
        c = lambda q: np.asarray(q, 'f4'); np.savez(f'{out}/cells.npz', cell=cell.astype('i4'), bd=c(bd), rnd=c(rnd), line=c(line), base=c(f0), N=c(N), **{'z_' + k: c(q) for k, q in Z.items()}); V = V + N * h[:, None]
    return V
