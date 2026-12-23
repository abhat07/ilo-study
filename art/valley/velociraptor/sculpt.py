"""Feather coat, scales on snout, hands and feet. Coordinates are world x, z seen from the side, at four times life size."""
import numpy as np
from skin import *
from sdf import normals
from bits import fold_lines, axis_s
from quad import fold_y, joint_folds, pack_scales
from feather import coat
from head import *
from body import SP, ELB, WRI

S = smoothstep


def flow(A, NA, G):
    """Which way feathers lie: back along head, neck, trunk and tail, down the legs, off the back edge of the arm."""
    x, y, z = A.T; u, v = skull_uv(A); mid = (SP[:, 1] + SP[:, 2]) / 2; sl = np.gradient(mid, SP[:, 0]); s_ = np.interp(x, SP[::-1, 0], sl[::-1]); side = S(.9, .2, np.abs(NA[:, 2]))
    B = np.c_[-np.ones(len(A)), .05 * side, -s_ - .34 * side * S(-1.2, -.3, x) * S(1.9, 1.2, x)]; hd = S(.05, .0, np.minimum(G['skull'], G['jaw'])) * S(900, 760, u); Hd = np.array([-H_.c, 0, H_.s]) + np.c_[0 * x, 0 * x, -.12 * side]; B = B * (1 - hd)[:, None] + Hd * hd[:, None]
    leg = S(.03, -.02, G['hind']) * S(1.95, 1.55, z); L = np.c_[np.interp(z, [.5, 1.2, 1.5, 1.9], [-.42, -.50, -.50, -.75]), 0 * x, -np.ones(len(A))]; B = B * (1 - leg)[:, None] + L * leg[:, None]
    arm = S(.03, -.02, np.minimum.reduce([G[k] for k in ('arm', 'fin1', 'fin2', 'fin3')])) * S(1.85, 1.62, z) * (x > .4) * (y > .1); fo = S(-.02, .06, (x - ELB[0]) * .84 - (z - ELB[2]) * .54 - .03)[:, None]; a = np.array([-.62, .10, -.80]) * (1 - fo) + np.array([-.90, .05, .12]) * fo; return B * (1 - arm)[:, None] + a * arm[:, None], leg, arm


def zones(V, N, G):
    A, NA = fold_y(V, N); x, y, z = A.T; u, v = skull_uv(A); Z = {}; fc = np.minimum(np.minimum(G['skull'], G['jaw']), G['cheek']); on = S(.05, .0, fc) * S(1000, 880, u); n = noise(A, .10, 7, 2)
    r = np.hypot((u - EYE[0]) / 1.15, v - EYE[1]) * 1e-3 / ER; snout = on * S(430, 330, u + .35 * (v - 40) + 60 * n); eye = on * S(1.62, 1.36, r + .15 * n) * (y > .04)
    toes = np.minimum.reduce([G[k] for k in ('toe1', 'toe2', 'toe3', 'toe4')]); fins = np.minimum.reduce([G[k] for k in ('fin1', 'fin2', 'fin3')]); foot = np.maximum(S(.03, .0, toes), S(.05, .01, G['hind']) * S(.80, .50, z + .16 * n + .05 * noise(A, .035, 9) + .10 * (x + .03))) * (x < .8); hand = S(.018, .004, fins) * S(1.02, .95, z + .04 * n) * (x > .8)
    Z['bare'] = np.clip(np.maximum.reduce([snout, eye, foot * (z < .9), hand]), 0, 1); Z['line'] = mouth_lining(A, NA); Z['r'] = r; return Z


def feather_size(A, NA, G, leg, arm):
    x, y, z = A.T; u, v = skull_uv(A); fc = np.minimum(np.minimum(G['skull'], G['jaw']), G['cheek']); hd = S(.06, .0, fc) * S(1000, 820, u); top, bot = (np.interp(x, SP[::-1, 0], SP[::-1, k]) for k in (1, 2)); t = np.clip((z - bot) / (top - bot + 1e-6), 0, 1)
    s = np.interp(x, [-4.3, -3, -1.5, -.6, .4, 1.1, 1.6, 2.1, 2.4], [.13, .15, .17, .19, .21, .19, .14, .11, .085]) * np.interp(t, [0, .3, .7, 1], [.88, 1, 1.02, .92]); s = s * (1 - leg) + leg * np.interp(z, [.55, .9, 1.3, 1.7], [.085, .105, .145, .185]); s = s * (1 - arm) + arm * np.interp(z, [1.2, 1.42, 1.5, 1.7], [.052, .064, .095, .145])
    return s * (1 - hd) + hd * np.interp(u, [330, 500, 700, 900], [.042, .050, .066, .085])


def face(b):
    W = lambda *p: [tuple(sk2w(np.array((u, 0, v), float) * 1e-3)[0][[0, 2]]) for u, v in p]; K = b.stroke
    K(W((150, 34), (230, 26), (310, 28), (380, 44)), .016, .0060, .3, (.45, .5)); K(W((40, -16), (140, -20), (260, -24), (380, -30)), .010, .0022, .4, (.3, .5)); K(W((400, 92), (330, 76), (250, 62), (170, 60)), .013, .0030, .4, (.4, .5))


def sculpt(V, F, m, out, amp):
    f0 = V.copy(); b = Brush(V, F); face(b); G = dict(zip(m.gn, m.groups_at(V).T)); V = b.apply(); N = normals(V, F); A, NA = fold_y(V, N); x, y, z = A.T; u, v = skull_uv(A); Z = zones(V, N, G); line, bare = Z['line'], Z['bare']; T, leg, arm = flow(A, NA, G)
    fe = (1 - bare) * (1 - line) * S(.05, .3, z); off = (1 - S(.03, .0, np.minimum(G['skull'], G['jaw']))); low = S(.03, .0, np.minimum.reduce([G[k] for k in G if k[:3] in ('toe', 'fin')])); h = .010 * noise(A, .30, 28, 2) * off * S(.5, 1.0, z) * S(-3, -1.5, x)
    J = lambda *a: joint_folds(A, *a); h += bare * (J((-.03, .56), (.1, -1), (1, .2), .07, .020, .0042, 52, G['hind']) + J((.11, .14), (.8, -.6), (1, .4), .05, .016, .0034, 58, G['hind']) + .0026 * low * fold_lines(A, x * S(.6, .3, z) + z * S(.3, .6, z), .020, 55, warp=.3, rough=.7) + .0020 * S(120, 200, u) * S(430, 340, u) * fold_lines(A, (u * .8 + v) * 1e-3, .024, 32, warp=.5) * (z > 1.8))
    V = V + N * h[:, None]; N = normals(V, F); A, NA = fold_y(V, N); size = feather_size(A, NA, G, leg, arm)
    if amp:
        hf, ft, fcx, fid, fr = coat(A, NA, T, size, fe, np.interp(size, [.04, .09, .2], [.075, .088, .085]), wide=.36, gap=.36)
        sc = np.interp(z, [0, .15, .5, 1.2, 1.8], [.011, .013, .019, .012, .012]); shin = S(.05, .01, G['hind']) * S(.2, .8, NA[:, 0]) * S(.10, .2, z) * S(.62, .5, z); sc = sc * (1 + 1.1 * shin); hd = S(.05, .0, np.minimum(G['skull'], G['jaw'])) * (z > 1.8); sc = np.where(hd > .3, np.interp(u, [0, 200, 420], [.0095, .0125, .0150]) * np.interp(Z['r'], [1, 2], [.7, 1]), sc)
        body = bare * S(.3, .5, z) * 0; hs, cell, bd, rnd = pack_scales(V, A, np.maximum(sc, .0085), body, amp=1.45); lid = 1 - S(1.35, 1.0, Z['r']) * (y > .04) * hd; hs = hs * bare * (1 - line) * lid
        c = lambda q: np.asarray(q, 'f4'); np.savez(f'{out}/cells.npz', cell=cell.astype('i4'), bd=c(bd), rnd=c(rnd), line=c(line), base=c(f0), N=c(N), ft=c(ft), fc=c(fcx), fid=fid.astype('i4'), fr=c(fr), fe=c(fe), leg=c(leg), arm=c(arm), **{'z_' + k: c(q) for k, q in Z.items()})
        V = V + N * (hf + hs + line * .0009 * np.sin(u / 2.6) * S(-.2, -.8, NA[:, 2]))[:, None]
    return V
