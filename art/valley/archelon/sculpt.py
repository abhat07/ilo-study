"""Ridges, folds, wrinkles and scales for the Archelon. Its shell was thin struts of bone under a thick leathery skin, with a row of low knobs down the middle (Wieland); the side ridges and the small scales are borrowed from its living relative, the leatherback, and from other sea turtles."""
import numpy as np
from skin import *
from sdf import normals
from bits import fold_lines
from quad import fold_y, pack_scales
from head import *
from body import SHELL, FORE, HIND, SHO, ELB, WRI, half, blade

S = smoothstep
_o = SHELL[::-1]; ARC = np.r_[0, np.cumsum(np.hypot(np.diff(_o[:, 0]), np.diff(_o[:, 3])))]      # length round the rim


def zones(A, NA, G):
    x, y, z = A.T; u, v = skull_uv(A); fc = np.minimum.reduce([G[k] for k in SKULLISH]); lim = np.minimum(G['fore'], G['hind'])
    sh = S(.035, .004, G['shell']) * S(-.005, .03, lim) * S(-.01, .02, G['body']) * S(-.55, -.15, NA[:, 2])
    fl = S(.03, -.005, lim) * (1 - sh); t1, c1 = blade(A, FORE); t2, c2 = blade(A, HIND); q = G['fore'] < G['hind']; t, c = np.where(q, t1, t2), np.where(q, c1, c2); r = np.hypot((u - EYE[0]) / 1.12, v - EYE[1]) * 1e-3 / ER
    return dict(sh=sh, fl=fl, t=t, c=c, fore=q * 1., r=r, hd=S(.06, .0, fc) * S(820, 700, u), across=y / half(x))


def fingers(t, c):
    """Finger bones fanned through a flipper, standing up under the skin and fading at both ends: 0..1."""
    f = np.zeros(len(t))
    for j, (s, e) in enumerate(((.46, .97), (.14, .93), (-.18, .87), (-.48, .80))):
        w = .070 + .030 * (1 - t); f = np.maximum(f, np.exp(-((c - s * S(.38, .72, t) - .25 * (1 - S(.38, .72, t))) / w) ** 2) * S(.34, .66, t) * S(e, e - .22, t) * (.80 + .20 * np.cos(t * 62 + j)))      # joints swell a little
    return f


def face(b):
    W = lambda *p: [tuple(sk2w(np.array((u, 0, v), float) * 1e-3)[0][[0, 2]]) for u, v in p]; J = lambda *p: [tuple(jw2w(np.array((s_, 0, h_), float) * 1e-3, GAPE)[0][[0, 2]]) for s_, h_ in p]; K = b.stroke
    K(W((112, 128), (128, 70), (160, 20), (190, -20)), .016, .0050, .4, (.4, .5)); K(J((440, -20), (430, -60), (446, -100)), .015, .0040, .4, (.4, .5))      # back edge of the horny beak
    K(W((520, 120), (560, 60), (556, -10), (520, -60)), .030, .0036, .4, (.45, .4)); K(W((640, 150), (680, 70), (670, -20), (620, -90)), .034, .0040, .4, (.45, .4))


def fields(A, NA, G, Z):
    x, y, z = A.T; u, v = skull_uv(A); fl = lambda q, w, sd, **k: fold_lines(A, q, w, sd, **k); h = np.zeros(len(A)); sh, f, t, c, a = (Z[k] for k in ('sh', 'fl', 't', 'c', 'across')); up = sh * S(.05, .45, NA[:, 2])
    en = S(1.14, .98, x) * S(-1.24, -1.05, x); kn = lambda p, o: .35 + .65 * np.clip(.5 + .5 * np.cos((x - o) / p * 2 * np.pi), 0, 1) ** 1.6
    h += up * en * (.040 * np.exp(-(a / .046) ** 2) * kn(.235, .06) + .013 * np.exp(-((a - .36) / .042) ** 2) * kn(.20, .0) + .009 * np.exp(-((a - .69) / .040) ** 2) * kn(.18, .05) - .006 * (np.cos(a / .345 * 2 * np.pi) < 0) * np.abs(np.cos(a / .345 * 2 * np.pi)))
    fd = np.interp(np.abs(y), SHELL[:4, 3], SHELL[:4, 0]) - x; h += sh * S(.75, .5, np.abs(y)) * .020 * np.exp(-((fd - .035) / .030) ** 2); rim = sh * S(.85, .15, np.abs(NA[:, 2])); arc = np.interp(x, _o[:, 0], ARC); h += rim * S(-1.18, -1.02, x) * .024 * np.cos(arc / .225 * 2 * np.pi) * .55                     # scalloped edge
    h += up * (.0026 * fl(x + .10 * np.sin(y * 9), .050, 11, warp=.5, rough=.8) + .0022 * fl(y + .15 * x, .060, 12, warp=.5, rough=.8) + .0060 * noise(A, .22, 13, 3))
    h += f * (.012 * np.interp(t, [.4, .8, 1], [1, .75, .4]) * (fingers(t, c) - .25 * S(.44, .6, t) * S(.95, .7, t)) * S(-.1, .4, np.abs(NA[:, 2])))                          # finger bones
    h += f * S(-.95, -.55, c) * 0 + f * .0055 * S(-.35, -.85, c) * S(.35, .55, t) * fl(t * 1.9 + .10 * c, .055, 14, warp=.4, rough=.6)                                      # creases in the soft back edge
    h += f * .0060 * np.maximum(np.exp(-((t - .30) / .07) ** 2), .8 * np.exp(-((t - .47) / .06) ** 2)) * fl(t * 1.9 + .05 * c, .052, 15, warp=.35, rough=.7) + f * .0065 * S(.24, .06, t) * fl(t * 1.9 + .12 * c, .080, 16, warp=.4, rough=.7)
    off = (1 - sh) * (1 - f) * (1 - Z['hd']); h += off * S(.95, 1.10, x) * .0085 * fl(x - .22 * z + .10 * np.abs(y), .072, 21, warp=.35, rough=.6) + off * S(1.15, .85, x) * S(-.9, -.7, x) * .0065 * S(.10, .2, z) * fl(x + .3 * z, .10, 22, rough=.7)
    h += off * S(-1.02, -1.15, x) * .0032 * fl(x, .045, 23, warp=.3, rough=.6) + off * .005 * noise(A, .2, 24, 2)
    n_, r = Z['hd'] * S(150, 210, u), Z['r']; h += .0030 * n_ * S(1.05, 1.3, r) * S(2.4, 1.6, r) * fl(r * ER + .005 * noise(A, .05, 33), .017, 31, warp=.25, rough=.75) + .0022 * n_ * S(-20, -80, v) * fl((u * .8 + v) * 1e-3, .040, 32, warp=.5, rough=.65)
    bk = Z['hd'] * S(170, 110, u); h += bk * (.0016 * fl(v * 1e-3 + .3 * u * 1e-3, .016, 34, warp=.5, rough=.8) + .0030 * noise(A, .05, 35, 3))                                                     # worn horn
    return h * (1 - S(1.45, 1.15, r) * (y > .06) * Z['hd'])


def scale_size(A, Z):
    """Metres: large plates on the head and along the front edge of the flippers, small ones on neck and shoulders, tiny ones in the leather of the shell."""
    u, v = skull_uv(A); s = np.full(len(A), .024); f = np.interp(Z['c'], [-1, -.4, .3, .75, 1], [.021, .025, .032, .056, .060]) * np.interp(Z['t'], [0, .25, .5, 1], [.80, 1, 1, .72]); s = s * (1 - Z['fl']) + Z['fl'] * f
    s = s * (1 - Z['sh']) + Z['sh'] * .017; hd = Z['hd']; return s * (1 - hd) + hd * np.interp(u, [130, 220, 420, 700], [.034, .046, .066, .040]) * np.interp(v, [-90, -10, 60], [.55, .8, 1]) * np.interp(Z['r'], [1, 1.9], [.45, 1])


def sculpt(V, F, m, out, amp):
    f0 = V.copy(); b = Brush(V, F); face(b); G = dict(zip(m.gn, m.groups_at(V).T)); V = b.apply(); N = normals(V, F); A, NA = fold_y(V, N); Z = zones(A, NA, G); V = V + N * fields(A, NA, G, Z)[:, None]
    if amp:
        N = normals(V, F); A, NA = fold_y(V, N); x, y, z = A.T; u, v = skull_uv(A); line = mouth_lining(A, NA) * (x > 1.6); lid = 1 - S(1.40, 1.05, Z['r']) * (y > .06) * Z['hd']; bk = Z['hd'] * S(178, 128, u)
        h, cell, bd, rnd = pack_scales(V, A, scale_size(A, Z), 0 * x, amp=1.); h = amp * h * (1 - line) * lid * (1 - bk) * (1 - .45 * Z['sh']) * S(1.0, .0, line)
        c = lambda q: np.asarray(q, 'f4'); np.savez(f'{out}/cells.npz', cell=cell.astype('i4'), bd=c(bd), rnd=c(rnd), line=c(line), base=c(f0), N=c(N), beak=c(bk), **{'z_' + k: c(q) for k, q in Z.items()}); V = V + N * h[:, None]
    return V
