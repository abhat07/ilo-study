"""Muscle, short fuzz and skin for the Quetzalcoatlus. Pterosaurs had a coat of short fibres (pycnofibres), not feathers like a bird's; none are known from Quetzalcoatlus itself, so the coat here is inferred from its relatives."""
import numpy as np
from skin import *
from sdf import normals
from bits import fold_lines
from feather import coat
from quad import fold_y, joint_folds, pack_scales
from head import *
from body import ANK, ELB, HIP3, KNEE, KNU, NECK, NKX, SHO, WRI

S = smoothstep
LINE = np.array([(-.42, 1.82), (-.2, 1.96), (.1, 2.04), (.5, 2.20), (.85, 2.32), *NKX, (2.74, 4.44), (2.86, 4.62)])      # tail to head
_t = np.r_[0, np.cumsum(np.hypot(*np.diff(LINE, axis=0).T))]; _tt = np.linspace(0, _t[-1], 500); _C = np.c_[np.interp(_tt, _t, LINE[:, 0]), np.interp(_tt, _t, LINE[:, 1])]
for _ in range(60): _C[1:-1] = (_C[:-2] + _C[2:]) / 2
_D = np.gradient(_C, axis=0); _D /= np.linalg.norm(_D, axis=1)[:, None]; _K = cKDTree(_C)


def spot(A):
    """Place along the backbone (metres from the tail tip), height above it, and which way it runs there."""
    i = _K.query(A[:, [0, 2]])[1]; q = A[:, [0, 2]] - _C[i]; return _tt[i], -q[:, 0] * _D[i, 1] + q[:, 1] * _D[i, 0], _D[i]


def zones(A, NA, G):
    x, y, z = A.T; u, v = skull_uv(A); face = np.minimum.reduce([G[k] for k in SKULLISH]); up = x > 2.35; wob = noise(A, .06, 90, 2)
    cr = S(.010, -.002, G['crest'] - np.minimum(G['skull'], 9)) * S(1540, 1600, u + .3 * (v - 200)) * (G['crest'] < .03) * up; hd = np.maximum(S(.05, .0, face) * S(1960, 1850, u - .35 * np.clip(v, -200, 200) + 60 * wob) * up, cr)
    r = np.hypot(u - EYE[0], v - EYE[1]) * 1e-3 / ER; beak = hd * S(1600, 1470, u + .9 * np.abs(v - 60) + 40 * wob) * (1 - cr); low = lambda k: np.minimum.reduce([G[q] for q in G if q.startswith(k)])
    leg, arm = S(.05, .0, np.minimum(G['hind'], low('htoe'))) * (x < .55), S(.05, .0, np.minimum(G['fore'], low('fin'))) * (x > .5); bare = np.maximum(leg * S(1.44, 1.16, z + .15 * wob), arm * S(1.86, 1.58, z + .15 * wob))
    return dict(hd=hd, cr=cr, r=r, beak=beak, leg=leg, arm=arm, bare=bare, fur=np.clip((1 - hd) * (1 - bare), 0, 1))


def along(A, G):
    """Which way fuzz lies: from the face down the neck, back along the body, down the limbs."""
    t, h, d = spot(A); T = np.c_[-d[:, 0], 0 * h, -d[:, 1]]; side = S(.05, -.12, h) * S(2.4, 1.6, t); T = T + side[:, None] * np.array([-.1, 0, -.7]); w = S(.06, .0, np.minimum(G['hind'], G['fore']))[:, None]; return T * (1 - w) + w * np.array([-.18, 0, -1])


def strokes(b):
    K = b.stroke
    for (x0, z0), (x1, z1) in (((2.05, 3.14), (2.34, 3.60)), ((2.36, 3.62), (2.58, 4.02))): K([(x0, z0), ((x0 + x1) / 2 + .01, (z0 + z1) / 2), (x1, z1)], .035, -.007, taper=(.4, .4), shape='ridge')      # sinew down the neck
    K([(1.62, 2.72), (1.36, 2.50), (1.16, 2.36)], .05, .010, .3, (.5, .4)); K([(1.02, 2.62), (.90, 2.42), (.86, 2.18), (.80, 1.96)], .040, .012, .4, (.5, .3)); K([(.22, 2.20), (.27, 1.96), (.30, 1.72), (.30, 1.46)], .035, .010, .4, (.5, .4)); K([(-.12, 1.96), (-.05, 1.70), (.08, 1.44)], .035, .009, .4, (.5, .4))
    K([(.10, 1.10), (.05, .80), (.01, .45), (.0, .20)], .012, -.0045, taper=(.4, .3), shape='ridge'); K([(1.055, 1.0), (1.075, .7), (1.09, .35)], .011, -.0040, taper=(.4, .4), shape='ridge')      # tendons


def fields(A, NA, G, Z):
    x, y, z = A.T; u, v = skull_uv(A); fl = lambda q, w, sd, **k: fold_lines(A, q, w, sd, **k); h = np.zeros(len(A)); hd, r, beak, fur, cr, bare = (Z[k] for k in ('hd', 'r', 'beak', 'fur', 'cr', 'bare')); t, up, _ = spot(A)
    h += (1 - hd) * fur * (.013 * noise(A, .24, 28, 2) + .006 * noise(A, .10, 29, 2)); h += (1 - hd) * S(2.2, 3.0, t) * .007 * np.cos((t - 2.3) * 2 * np.pi / .42) * S(.10, .0, np.abs(up)) * S(4.55, 4.2, t)      # loose masses of coat; long neck bones felt through it
    h += bare * (.0018 * (fl(z + .25 * x, .036, 41, warp=.5, rough=.7) + .6 * fl(x - z * .3 + y * .6, .024, 42, warp=.5, rough=.7)) + .002 * noise(A, .05, 40, 2)); J = lambda *a: joint_folds(A, *a); ll, aa = np.minimum(G['hind'], 9), np.minimum(G['fore'], 9)
    h += J(tuple(KNEE[[0, 2]]), (.2, -1), (1, .1), .10, .030, .0050, 51, ll) + J((ANK[0], .13), (.2, -1), (1, .2), .06, .018, .0032, 52, ll) + J(tuple(WRI[[0, 2]]), (.1, -1), (1, .2), .09, .026, .0045, 53, aa) + J((KNU[0], .14), (0, -1), (1, .2), .06, .018, .0030, 54, aa)
    # beak: a long shallow trough where the skull is open in front of the eye, long grain in the horn, a soft edge where horn meets skin
    c = .45 * u * .155; h -= hd * .0095 * S(880, 1080, u) * S(1640, 1500, u) * np.exp(-((v - c - 26) / (18 + .032 * (u - 800))) ** 2); h += beak * (.0013 * fl((v - .06 * u) * 1e-3 + .012 * np.sin(u / 260), .019, 43, warp=.3, rough=.5) + .0014 * noise(A * [.3, 1, 1], .05, 44)) + .0028 * hd * S(.0, .25, beak) * S(1., .6, beak)
    h += cr * (.0014 * fl((v * .9 - u * .35) * 1e-3, .024, 45, warp=.35, rough=.6) + .0014 * noise(A, .08, 46)); face = hd * (1 - beak) * (1 - cr); h += face * (.0020 * fl(r * ER, .013, 31, warp=.25, rough=.75) * S(1.05, 1.3, r) * S(3.4, 1.9, r) + .0026 * noise(A, .055, 35, 3) * S(1.2, 1.8, r))
    s_, h_ = H_.sh(u, v, GAPE); h += face * .0030 * fl((s_ * .4 + h_) * 1e-3, .024, 36, warp=.6, rough=.7) * S(260, 40, s_) * (G['jaw'] < .05); return h * (1 - S(1.45, 1.15, r) * (y > .03) * hd)


def sculpt(V, F, m, out, amp):
    f0 = V.copy(); b = Brush(V, F); strokes(b); V = b.apply(); G = dict(zip(m.gn, m.groups_at(V).T)); N = normals(V, F); A, NA = fold_y(V, N); Z = zones(A, NA, G); V = V + N * fields(A, NA, G, Z)[:, None]
    if amp:
        N = normals(V, F); A, NA = fold_y(V, N); x, y, z = A.T; line = mouth_lining(A, NA) * (x > 2.5); lid = 1 - S(1.40, 1.05, Z['r']) * (y > .03) * Z['hd']; t, up, _ = spot(A)
        size = np.interp(t, [0, .4, 1.0, 1.5, 2.2, 3.2, 4.2, 4.7], [.075, .090, .105, .135, .135, .105, .080, .055]) * (1 + .35 * S(.05, .15, up) * S(1.2, 1.8, t)); limb = S(.05, .0, np.minimum(G['hind'], G['fore'])); size = size * (1 - .38 * limb)      # shaggier at the base of the neck
        hf, ft, fcx, fid, fr = coat(A, NA, along(A, G), size, Z['fur'], np.full(len(A), .058) + .028 * S(.9, 1.4, t) * S(2.7, 2.1, t), wide=.155, gap=.165, hair=1.)
        hs, cell, bd, rnd = pack_scales(V, A, (np.interp(Z['hd'], [0, 1], [.0150, .0125]) + .008 * Z['bare'] * S(.35, .05, z)) * np.interp(Z['r'], [1, 2.2], [.6, 1]), 0 * x, amp=.9); hs = hs * (1 - Z['fur']) * (1 - Z['beak']) * (1 - line) * lid * (1 - .6 * Z['cr'])
        c = lambda q: np.asarray(q, 'f4'); np.savez(f'{out}/cells.npz', cell=cell.astype('i4'), bd=c(np.where(Z['beak'] > .4, 1, bd)), rnd=c(rnd), line=c(line), base=c(f0), N=c(N), ft=c(ft), fc=c(fcx), fid=fid.astype('i4'), fr=c(fr), **{'z_' + k: c(q) for k, q in Z.items()}); V = V + N * (hf * Z['fur'] + hs)[:, None]
    return V
