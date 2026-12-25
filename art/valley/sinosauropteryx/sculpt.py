"""Shaggy coat of filaments over everything but the face, hands and feet, which are scaly. Coordinates are world x, z seen from the side, eight times life size."""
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
    x, y, z = A.T; s, t, d = along(A); side = S(.95, .3, np.abs(NA[:, 2])); hang = side * np.interp(s, [-4, -2, -.8, 1.0, 1.8, 2.5], [.45, .45, .75, .80, .65, .35])
    B = np.c_[-d[:, 0], .04 * side, -d[:, 1] - hang]
    leg = S(.05, -.03, G['hind']) * S(1.92, 1.50, z); L = np.c_[np.interp(z, [.5, 1.1, 1.5, 1.8], [-.25, -.42, -.50, -.65]), 0 * x, -np.ones(len(A))]; B = B * (1 - leg)[:, None] + L * leg[:, None]
    arm = S(.05, -.03, np.minimum.reduce([G[k] for k in LIMB])) * S(1.80, 1.56, z) * (x > .85) * (y > .17); fo = S(-.04, .06, (x - ELB[0]) * .88 - (z - ELB[2]) * .47)[:, None]; B = B * (1 - arm)[:, None] + (np.array([-.74, .10, -.67]) * (1 - fo) + np.array([.22, .06, -.95]) * fo) * arm[:, None]; return B, leg, arm, s, t


def zones(V, N, G, s, t):
    A, NA = fold_y(V, N); x, y, z = A.T; u, v = skull_uv(A); Z = {}; fc = np.minimum(np.minimum(G['skull'], G['jaw']), G['cheek']); hz = near(A); on = S(.05, .0, fc) * S(900, 820, u) * hz; n = noise(A, .16, 7, 2); n2 = noise(A, .05, 9)
    r = np.hypot((u - EYE[0]) / 1.15, v - EYE[1]) * 1e-3 / ER; lipd = np.where(G['jaw'] < G['skull'], H_.sh(u, v, GAPE)[1] * -1 + 6, v - np.interp(u, H_.UP[:, 0], H_.UP[:, 2])); face_ = on * np.maximum.reduce([S(250, 170, u + .25 * v + 30 * n + 26 * n2), S(1.38, 1.18, r) * (y > .04), S(26, 10, lipd + 10 * n2) * S(560, 480, u)])      # snout tip, lips and the rim of the eye are bare
    toes = np.minimum.reduce([G[k] for k in G if k[:3] == 'toe']); fins = np.minimum.reduce([G[k] for k in ('fin1', 'fin2', 'fin3')]); fa = (A - ELB) @ ((WRI - ELB) / ((WRI - ELB) @ (WRI - ELB)))
    leg = np.maximum(S(.04, .0, toes), S(.07, .02, G['hind']) * S(.80, .66, z + .08 * n + .05 * n2)) * (z < .95); hand = np.maximum(S(.030, .008, fins), S(.04, .01, G['arm']) * S(.88, 1.0, fa + .2 * n2)) * (z < 1.34) * (x > 1.18) * (y > .2)
    Z['bare'] = np.clip(np.maximum.reduce([face_, leg, hand]), 0, 1); Z['leg'] = np.clip(leg, 0, 1); Z['line'] = mouth_lining(A, NA) * hz; Z['r'] = r; return Z


def lock_size(A, G, leg, arm, s, t):
    """Length of the filament locks, at eight times life. The fossil coat stands 13 mm deep just in front of the eye, 35 on the shoulders, 40 half way down the tail, 14 on the forearm (Chen and others 1998); lying down, a lock shows less than that, and where the tail bands are narrow it is drawn shorter still so that they stay clear."""
    x, y, z = A.T; u, v = skull_uv(A); fc = np.minimum(np.minimum(G['skull'], G['jaw']), G['cheek']); hd = S(.06, .0, fc) * S(930, 800, u) * near(A)
    q = np.interp(s, [-4.7, -4.0, -2.4, -1.2, 0, .8, 1.5, 2.2, 2.6], [.150, .175, .125, .115, .185, .185, .185, .135, .120]) * np.interp(t, [0, .3, .7, 1], [.95, .95, 1.0, 1.]); q = q * (1 - leg) + leg * np.interp(z, [.6, .85, 1.2, 1.7], [.060, .085, .125, .170]); q = q * (1 - arm) + arm * np.interp(z, [1.2, 1.35, 1.5, 1.7], [.075, .095, .120, .160])
    return q * (1 - hd) + hd * np.interp(u, [180, 300, 400, 520, 640, 780, 900], [.030, .038, .046, .055, .072, .100, .125])


def face(b):
    W = lambda *p: [tuple(sk2w(np.array((u, 0, v), float) * 1e-3)[0][[0, 2]]) for u, v in p]; K = b.stroke
    K(W((230, 40), (270, 112), (335, 146), (385, 130)), .016, .0036, .3, (.45, .5)); K(W((24, -10), (110, -10), (210, -4), (320, 2), (430, 0), (540, -8)), .010, .0020, .4, (.3, .5))      # edge of the opening in front of the eye; crease above the lip


def sculpt(V, F, m, out, amp):
    f0 = V.copy(); b = Brush(V, F); face(b); G = dict(zip(m.gn, m.groups_at(V).T)); V = b.apply(); N = normals(V, F); A, NA = fold_y(V, N); x, y, z = A.T; u, v = skull_uv(A); T, leg, arm, s, t = flow(A, NA, G); Z = zones(V, N, G, s, t); line, bare, shank = Z['line'], Z['bare'], Z['leg']; hz = near(A)
    fe = (1 - bare) * (1 - line) * S(.10, .4, z); off = 1 - S(.05, .0, np.minimum(G['skull'], G['jaw'])); low = S(.03, .0, np.minimum.reduce([G[k] for k in G if k[:3] in ('toe', 'fin')]))
    h = (.018 * noise(A, .50, 28, 2) + .012 * noise(A * [1, 1, .55], .22, 29, 2)) * off * S(.8, 1.5, z) * (1 - .5 * arm) * (1 - .8 * bare)      # the coat lies in loose masses
    J = lambda *a: joint_folds(A, *a); h += bare * (J((-.06, .56), (.1, -1), (1, .2), .09, .026, .0045, 52, G['hind']) + J((.09, .15), (.8, -.6), (1, .4), .07, .022, .0040, 58, G['hind']) + .0036 * low * fold_lines(A, x * S(.6, .3, z) + z * S(.3, .6, z), .026, 55, warp=.3, rough=.7) )
    V = V + N * h[:, None]; N = normals(V, F); A, NA = fold_y(V, N); size = lock_size(A, G, leg, arm, s, t)
    if amp:
        hd = S(.05, .0, np.minimum(G['skull'], G['jaw'])) * hz; trail = np.clip(shank * (z > .52) + hd * bare * S(90, 170, u) * (Z['r'] > 1.6), 0, 1); wide_ = np.maximum(fe, (trail > .02) * (1 - line))
        hf, ft, fcx, fid, fr = coat(A, NA, T, size, wide_, np.interp(size, [.03, .08, .18], [.085, .098, .110]), wide=.215, gap=.165, hair=1.)
        ok = fid >= 0; top = np.full(int(fid.max()) + 1, 2.); first = np.full(len(top), 0.); np.minimum.at(top, fid[ok], ft[ok]); root = ok & (ft < top[np.maximum(fid, 0)] + .12); np.maximum.at(first, fid[root], fe[root])
        kept = ok & (first[np.maximum(fid, 0)] > .5); hang = (wide_ > fe + .02); hf = np.where(hang & ~kept, 0, hf); fid = np.where(hang & ~kept, -1, fid); fe = np.where(hang, kept * 1., fe); bare = np.where(hang, 1. - kept, bare); Z['bare'] = bare      # along the hem whole locks stay or go, by where they are rooted, so it ends in points and not in a step
        shin = S(.06, .02, G['hind']) * S(.15, .7, NA[:, 0]) * S(.10, .18, z) * S(.75, .60, z); sc = np.interp(z, [0, .15, .4, .7, 1.1, 1.3], [.012, .016, .020, .018, .013, .012]) * (1 + .9 * shin); sc = np.where(hd > .3, np.interp(u, [40, 260, 500, 700], [.0078, .0090, .0100, .0100]) * np.interp(Z['r'], [1, 2.2], [.6, 1]), sc)
        hs, cell, bd, rnd = pack_scales(V, A, np.maximum(sc, .0066), hd * bare * S(330, 240, v) * S(1.8, 2.4, Z['r']), big=(.045, .08), grow=(1.15, 1.5), amp=1.35); lid = 1 - S(1.30, 1.0, Z['r']) * (y > .04) * hd; hs = hs * bare * (1 - line) * lid 
        c = lambda q: np.asarray(q, 'f4'); np.savez(f'{out}/cells.npz', cell=cell.astype('i4'), bd=c(bd), rnd=c(rnd), line=c(line), base=c(f0), N=c(N), ft=c(ft), fc=c(fcx), fid=fid.astype('i4'), fr=c(fr), fe=c(fe), leg=c(leg), arm=c(arm), s=c(s), t=c(t), **{'z_' + k: c(q) for k, q in Z.items()})
        V = V + N * (hf + hs + line * .0009 * np.sin(u / 2.6) * S(-.2, -.8, NA[:, 2]))[:, None]
    return V
