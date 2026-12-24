"""Muscle, short fuzz and skin for the Rhamphorhynchus. Pterosaurs had a coat of short fibres (pycnofibres), not feathers like a bird's; several slabs of this one probably show them."""
import numpy as np
from skin import *
from sdf import normals
from bits import fold_lines
from feather import coat
from quad import fold_y, pack_scales
from head import *
from body import ARM, HIP, KNEE, ANK, NECK, HD

S = smoothstep
_X, _Z = np.array([-2.1, -.55, -.3, .15, *[p[0] for p in NECK], HD[0], .8]), np.array([.974, 1.01, 1.01, 1.02, *[p[1] for p in NECK], HD[1], 1.19])


def zones(A, NA, G):
    x, y, z = A.T; u, v = skull_uv(A); face = np.minimum.reduce([G[k] for k in SKULLISH]); hd = S(.030, .0, face) * S(610, 560, u) * (x > .5)
    r = np.hypot(u - EYE[0], v - EYE[1]) * 1e-3 / ER; beak = hd * S(345, 270, u + .5 * np.abs(v - 34)) ; leg, arm = S(.03, .0, np.minimum.reduce([G[k] for k in G if k in ('leg', 'web') or k[:3] == 'toe'])), S(.03, .0, np.minimum.reduce([G[k] for k in G if k == 'arm' or k[:3] == 'fin']))
    fur = (1 - hd) * (1 - leg * S(-.33, -.42, x)) * (1 - arm * S(.20, .32, y)) * S(-1.05, -.62, x + .05 * noise(A, .05, 27, 2)); fur = np.maximum(fur, hd * S(455, 520, u + .5 * (v - 40)) * .95)
    return dict(hd=hd, r=r, beak=beak, leg=leg, arm=arm, fur=np.clip(fur, 0, 1))


def along(A):
    """Which way fuzz lies: back from the face, down the neck and body, out along the arm."""
    x, y, z = A.T; g = np.interp(x, _X[:-1], np.diff(_Z) / np.diff(_X)); T = np.c_[-np.ones(len(x)), .0 * x, -g - .28 * S(.02, .10, np.abs(z - np.interp(x, _X, _Z)) * 0 + y)]; o = S(.11, .22, y)[:, None]; return T * (1 - o) + o * np.array([-.8, .75, 0])


def fields(A, NA, G, Z):
    x, y, z = A.T; u, v = skull_uv(A); fl = lambda q, w, sd, **k: fold_lines(A, q, w, sd, **k); h = np.zeros(len(A)); hd, r, beak, fur = (Z[k] for k in ('hd', 'r', 'beak', 'fur'))
    h += (1 - hd) * (.006 * noise(A, .16, 28, 2) + .003 * noise(A, .07, 29, 2)) * fur                                                                                    # the coat lies in loose masses
    low = Z['leg'] * S(-.33, -.41, x) + Z['arm'] * S(.22, .34, y) + S(-.65, -.95, x); h += low * .0010 * (fl(x + y * .6, .020, 41, warp=.5, rough=.7) + .6 * fl(y - x * .5, .013, 42, warp=.5, rough=.7))
    # beak: a shallow trough where the skull is open in front of the eye, long grain in the horn, a soft edge where horn meets skin
    h -= hd * .0030 * np.exp(-((u - 335 - .4 * (v - 30)) / 30) ** 2) * S(4, 16, v) * S(66, 48, v); h += beak * (.0007 * fl(v * 1e-3 + .012 * np.sin(u / 160), .011, 43, warp=.3, rough=.5) + .0009 * noise(A * [.3, 1, 1], .03, 44)) + .0014 * hd * S(.0, .25, beak) * S(1., .6, beak)
    face = hd * (1 - beak); h += face * (.0010 * fl(r * ER, .009, 31, warp=.25, rough=.75) * S(1.05, 1.3, r) * S(3.2, 1.9, r) + .0012 * noise(A, .035, 35, 3) * S(1.2, 1.8, r))
    return h * (1 - S(1.45, 1.15, r) * (y > .015) * hd)


def sculpt(V, F, m, out, amp):
    f0 = V.copy(); G = dict(zip(m.gn, m.groups_at(V).T)); N = normals(V, F); A, NA = fold_y(V, N); Z = zones(A, NA, G); V = V + N * fields(A, NA, G, Z)[:, None]
    if amp:
        N = normals(V, F); A, NA = fold_y(V, N); x, y, z = A.T; line = mouth_lining(A, NA) * (x > .6); lid = 1 - S(1.40, 1.05, Z['r']) * (y > .015) * Z['hd']; size = np.interp(x, [-1., -.5, 0, .3, .55, .68, .8], [.016, .034, .048, .048, .036, .022, .015]) * np.interp(y, [.12, .32], [1, .7])
        hf, ft, fcx, fid, fr = coat(A, NA, along(A), size, Z['fur'], np.interp(x, [-1., -.5, .5, .75], [.035, .075, .075, .040]), wide=.24, gap=.24, hair=1.)
        bare = (1 - Z['fur']) * (1 - Z['beak']); hs, cell, bd, rnd = pack_scales(V, A, np.interp(Z['hd'], [0, 1], [.0085, .0065]) * np.interp(Z['r'], [1, 2.2], [.6, 1]), 0 * x, amp=.9); hs = hs * bare * (1 - line) * lid * S(.001, .006, G['nostril'])
        c = lambda q: np.asarray(q, 'f4'); np.savez(f'{out}/cells.npz', cell=cell.astype('i4'), bd=c(bd), rnd=c(rnd), line=c(line), base=c(f0), N=c(N), ft=c(ft), fc=c(fcx), fid=fid.astype('i4'), fr=c(fr), **{'z_' + k: c(q) for k, q in Z.items()}); V = V + N * (hf * Z['fur'] + hs)[:, None]
    return V
