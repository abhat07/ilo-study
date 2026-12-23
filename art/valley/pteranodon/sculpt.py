"""Muscle, short fuzz and skin for the Pteranodon. Pterosaurs had a coat of short fibres (pycnofibres), not feathers like a bird's; none are known from Pteranodon itself, so the coat here is inferred from its relatives."""
import numpy as np
from skin import *
from sdf import normals
from bits import fold_lines
from feather import coat
from quad import fold_y, pack_scales
from head import *
from body import ARM, HIP, KNEE, ANK, NECK, HD

S = smoothstep
_X, _Z = np.array([-.55, -.3, .15, *[p[0] for p in NECK], HD[0], 1.0]), np.array([1.02, 1.01, 1.03, *[p[1] for p in NECK], HD[1], 1.33])


def zones(A, NA, G):
    x, y, z = A.T; u, v = skull_uv(A); face = np.minimum.reduce([G[k] for k in SKULLISH]); hd = S(.030, .0, face) * S(1130, 1060, u - .35 * np.clip(v - 100, 0, 400)) * (x > .6); cr = S(.004, -.001, G['crest'] - np.minimum(G['skull'], 9)) * S(985, 1050, u + .3 * (v - 90)) * (G['crest'] < .02); hd = np.maximum(hd, cr)
    r = np.hypot(u - EYE[0], v - EYE[1]) * 1e-3 / ER; beak = hd * S(935, 860, u + .55 * np.abs(v - 40)) ; leg, arm = S(.03, .0, np.minimum.reduce([G[k] for k in G if k in ('leg', 'web') or k[:3] == 'toe'])), S(.03, .0, np.minimum.reduce([G[k] for k in G if k == 'arm' or k[:3] == 'fin']))
    fur = (1 - hd) * (1 - leg * S(-.36, -.44, x)) * (1 - arm * S(.26, .40, y)) * S(1.2, .8, np.abs(NA).max(1) * 0 + 1); fur = np.maximum(fur, S(.45, .9, S(1000, 1050, u) * S(30, -20, v)) * hd * (1 - cr) * .9)
    return dict(hd=hd, cr=cr, r=r, beak=beak, leg=leg, arm=arm, fur=np.clip(fur, 0, 1))


def along(A):
    """Which way fuzz lies: back from the face, down the neck and body, out along the arm."""
    x, y, z = A.T; g = np.interp(x, _X[:-1], np.diff(_Z) / np.diff(_X)); T = np.c_[-np.ones(len(x)), .0 * x, -g - .28 * S(.02, .10, np.abs(z - np.interp(x, _X, _Z)) * 0 + y)]; o = S(.11, .22, y)[:, None]; return T * (1 - o) + o * np.array([-.8, .75, 0])


def fields(A, NA, G, Z):
    x, y, z = A.T; u, v = skull_uv(A); fl = lambda q, w, sd, **k: fold_lines(A, q, w, sd, **k); h = np.zeros(len(A)); hd, r, beak, fur, cr = (Z[k] for k in ('hd', 'r', 'beak', 'fur', 'cr'))
    h += (1 - hd) * (.006 * noise(A, .16, 28, 2) + .003 * noise(A, .07, 29, 2)) * fur                                                                                    # the coat lies in loose masses
    low = Z['leg'] * S(-.34, -.42, x) + Z['arm'] * S(.3, .42, y); h += low * .0010 * (fl(x + y * .6, .020, 41, warp=.5, rough=.7) + .6 * fl(y - x * .5, .013, 42, warp=.5, rough=.7))
    # beak: a shallow trough where the skull is open in front of the eye, long grain in the horn, a soft edge where horn meets skin
    h -= hd * .0050 * np.exp(-((u - 850 - .5 * (v - 48)) / 66) ** 2) * S(8, 26, v) * S(88, 66, v); h += beak * (.0007 * fl(v * 1e-3 + .012 * np.sin(u / 160), .011, 43, warp=.3, rough=.5) + .0009 * noise(A * [.3, 1, 1], .03, 44)) + .0014 * hd * S(.0, .25, beak) * S(1., .6, beak)
    h += cr * (.0005 * fl((v * .76 - u * .65) * 1e-3, .014, 45, warp=.35, rough=.6) + .0006 * noise(A, .05, 46)); face = hd * (1 - beak) * (1 - cr); h += face * (.0010 * fl(r * ER, .009, 31, warp=.25, rough=.75) * S(1.05, 1.3, r) * S(3.2, 1.9, r) + .0012 * noise(A, .035, 35, 3) * S(1.2, 1.8, r))
    return h * (1 - S(1.45, 1.15, r) * (y > .015) * hd)


def sculpt(V, F, m, out, amp):
    f0 = V.copy(); G = dict(zip(m.gn, m.groups_at(V).T)); N = normals(V, F); A, NA = fold_y(V, N); Z = zones(A, NA, G); V = V + N * fields(A, NA, G, Z)[:, None]
    if amp:
        N = normals(V, F); A, NA = fold_y(V, N); x, y, z = A.T; line = mouth_lining(A, NA) * (x > .85); lid = 1 - S(1.40, 1.05, Z['r']) * (y > .015) * Z['hd']; size = np.interp(x, [-.5, 0, .3, .6, .85, 1.0], [.040, .050, .050, .038, .026, .018]) * np.interp(y, [.12, .35], [1, .7])
        hf, ft, fcx, fid, fr = coat(A, NA, along(A), size, Z['fur'], np.full(len(A), .080), wide=.24, gap=.24, hair=1.)
        bare = (1 - Z['fur']) * (1 - Z['beak']); hs, cell, bd, rnd = pack_scales(V, A, np.interp(Z['hd'], [0, 1], [.0085, .0065]) * np.interp(Z['r'], [1, 2.2], [.6, 1]), 0 * x, amp=.9); hs = hs * bare * (1 - line) * lid * (1 - .6 * Z['cr'])
        c = lambda q: np.asarray(q, 'f4'); np.savez(f'{out}/cells.npz', cell=cell.astype('i4'), bd=c(bd), rnd=c(rnd), line=c(line), base=c(f0), N=c(N), ft=c(ft), fc=c(fcx), fid=fid.astype('i4'), fr=c(fr), **{'z_' + k: c(q) for k, q in Z.items()}); V = V + N * (hf * Z['fur'] + hs)[:, None]
    return V
