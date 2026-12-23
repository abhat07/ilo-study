"""Shaggy coat of filaments, scales on face, hands and lower legs. Coordinates are world x, z seen from the side, life size."""
import numpy as np
from skin import *
from sdf import normals
from bits import fold_lines
from quad import fold_y, joint_folds, pack_scales
from feather import coat
from head import *
from body import SP, ELB, WRI, SHO, along

S = smoothstep
LIMB = ('arm', 'fin1', 'fin2', 'fin3')


def flow(A, NA, G):
    """Which way filaments lie: back along the body and hanging down its sides, down the legs, off the back of the arm."""
    x, y, z = A.T; u, v = skull_uv(A); s, t, d = along(A); side = S(.95, .3, np.abs(NA[:, 2])); hang = side * np.interp(s, [-4, -2, -.8, 1.4, 2.2, 3.5], [.55, .5, .95, .95, .55, .30])
    B = np.c_[-d[:, 0], .04 * side, -d[:, 1] - hang]
    leg = S(.05, -.03, G['hind']) * S(2.45, 1.75, z); L = np.c_[np.interp(z, [.5, 1.3, 1.9, 2.4], [-.30, -.42, -.45, -.6]), 0 * x, -np.ones(len(A))]; B = B * (1 - leg)[:, None] + L * leg[:, None]
    arm = S(.05, -.03, np.minimum.reduce([G[k] for k in LIMB])) * S(2.75, 2.35, z) * (x > .7) * (y > .35); fo = S(-.06, .12, (x - ELB[0]) * .85 - (z - ELB[2]) * .52)[:, None]; B = B * (1 - arm)[:, None] + (np.array([-.42, .04, -.90]) * (1 - fo) + np.array([.62, .10, -.70]) * fo) * arm[:, None]; return B, leg, arm, s, t


def zones(V, N, G, s):
    A, NA = fold_y(V, N); x, y, z = A.T; u, v = skull_uv(A); Z = {}; fc = np.minimum(np.minimum(G['skull'], G['jaw']), G['cheek']); on = S(.05, .0, fc) * S(820, 700, u) * (z > 3.5); n = noise(A, .16, 7, 2)
    r = np.hypot((u - EYE[0]) / 1.15, v - EYE[1]) * 1e-3 / ER; face_ = on * S(600, 500, u + .25 * (v - 40) + 60 * n)
    toes = np.minimum.reduce([G[k] for k in ('toe1', 'toe2', 'toe3', 'toe4')]); fins = np.minimum.reduce([G[k] for k in ('fin1', 'fin2', 'fin3')]); foot = np.maximum(S(.05, .0, toes), S(.08, .02, G['hind']) * S(1.12, .88, z + .30 * n + .08 * noise(A, .05, 9))) * (z < 1.4) * (y > .1); hand = S(.035, .010, fins) * (x > 1.5)
    Z['bare'] = np.clip(np.maximum.reduce([face_, foot, hand]), 0, 1); Z['line'] = mouth_lining(A, NA) * (z > 3.5); Z['r'] = r; return Z


def lock_size(A, G, leg, arm, s, t):
    """Length of the filament locks: short on the head, long and heavy over back, flank and tail end."""
    x, y, z = A.T; u, v = skull_uv(A); fc = np.minimum(np.minimum(G['skull'], G['jaw']), G['cheek']); hd = S(.06, .0, fc) * S(860, 640, u) * (z > 3.5)
    q = np.interp(s, [-4.4, -3.2, -1.6, -.4, .8, 1.6, 2.3, 3.0, 3.8], [.30, .28, .27, .32, .33, .29, .22, .165, .12]) * np.interp(t, [0, .3, .7, 1], [.95, 1, 1.03, .95]); q = q * (1 - leg) + leg * np.interp(z, [.8, 1.2, 1.7, 2.4], [.11, .16, .25, .32]); q = q * (1 - arm) + arm * np.interp(z, [1.4, 1.75, 1.95, 2.3], [.10, .15, .19, .27])
    return q * (1 - hd) + hd * np.interp(u, [480, 600, 760], [.055, .075, .11])


def face(b):
    W = lambda *p: [tuple(sk2w(np.array((u, 0, v), float) * 1e-3)[0][[0, 2]]) for u, v in p]; K = b.stroke
    K(W((130, 40), (210, 34), (300, 40), (380, 58)), .018, .0060, .3, (.45, .5)); K(W((60, -20), (150, -16), (240, -20)), .010, .0022, .4, (.3, .5)); K(W((150, 60), (118, 34), (108, 4), (112, -22)), .007, .0034, .4, (.4, .5))       # behind the horn of the beak


def sculpt(V, F, m, out, amp):
    f0 = V.copy(); b = Brush(V, F); face(b); G = dict(zip(m.gn, m.groups_at(V).T)); V = b.apply(); N = normals(V, F); A, NA = fold_y(V, N); x, y, z = A.T; u, v = skull_uv(A); T, leg, arm, s, t = flow(A, NA, G); Z = zones(V, N, G, s); line, bare = Z['line'], Z['bare']; hz = z > 3.5
    beak = S(128, 108, u + 6 * noise(A, .03, 3)) * hz * S(.03, .0, np.minimum(G['skull'], G['jaw'])); Z['beak'] = beak; fe = (1 - bare) * (1 - line) * S(.10, .5, z); off = 1 - S(.03, .0, np.minimum(G['skull'], G['jaw'])); low = S(.04, .0, np.minimum.reduce([G[k] for k in G if k[:3] in ('toe', 'fin')]))
    h = (.030 * noise(A, .55, 28, 2) + .016 * noise(A * [1, 1, .55], .24, 29, 2)) * off * S(1.0, 1.8, z) * S(4.2, 3.0, z) * (1 - .5 * arm)      # the coat lies in loose masses
    J = lambda *a: joint_folds(A, *a); h += bare * (J((.18, .60), (.1, -1), (1, .2), .16, .040, .0085, 52, G['hind']) + J((.38, .20), (.8, -.6), (1, .4), .11, .032, .0070, 58, G['hind']) + .0050 * low * fold_lines(A, x * S(.6, .3, z) + z * S(.3, .6, z), .034, 55, warp=.3, rough=.7) + .0028 * S(140, 260, u) * S(560, 420, u) * fold_lines(A, (u * .7 + v) * 1e-3, .026, 32, warp=.6) * hz)
    V = V + N * h[:, None]; N = normals(V, F); A, NA = fold_y(V, N); size = lock_size(A, G, leg, arm, s, t)
    if amp:
        hf, ft, fcx, fid, fr = coat(A, NA, T, size, fe, np.interp(size, [.05, .12, .32], [.080, .098, .105]), wide=.30, gap=.26, hair=1.)
        sc = np.interp(z, [0, .2, .6, 1.2, 1.8], [.016, .022, .034, .028, .020]); shin = S(.08, .02, G['hind']) * S(.2, .8, NA[:, 0]) * S(.14, .3, z) * S(1.0, .8, z); sc = sc * (1 + .9 * shin); hd = S(.05, .0, np.minimum(G['skull'], G['jaw'])) * hz; sc = np.where(hd > .3, np.interp(u, [120, 300, 520], [.0075, .0095, .0120]) * np.interp(Z['r'], [1, 2], [.7, 1]), sc)
        hs, cell, bd, rnd = pack_scales(V, A, np.maximum(sc, .0068), bare * 0, amp=1.35); lid = 1 - S(1.35, 1.0, Z['r']) * (y > .04) * hd; hs = hs * bare * (1 - line) * lid * (1 - beak); hs += beak * (.0010 * noise(A * [1, .4, .4], .008, 41, 2) + .0022 * noise(A, .035, 42)) + .0030 * beak * S(90, 112, u)
        c = lambda q: np.asarray(q, 'f4'); np.savez(f'{out}/cells.npz', cell=cell.astype('i4'), bd=c(bd), rnd=c(rnd), line=c(line), base=c(f0), N=c(N), ft=c(ft), fc=c(fcx), fid=fid.astype('i4'), fr=c(fr), fe=c(fe), leg=c(leg), arm=c(arm), s=c(s), t=c(t), **{'z_' + k: c(q) for k, q in Z.items()})
        V = V + N * (hf + hs + line * .0009 * np.sin(u / 2.6) * S(-.2, -.8, NA[:, 2]))[:, None]
    return V
