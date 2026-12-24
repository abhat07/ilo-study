"""Shaggy coat of filaments over everything but the face, hands and feet, which are scaly. Coordinates are world x, z seen from the side, life size."""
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
    arm = S(.05, -.03, np.minimum.reduce([G[k] for k in LIMB])) * S(1.92, 1.68, z) * (x > .85) * (y > .2); fo = S(-.05, .08, (x - ELB[0]) * .69 - (z - ELB[2]) * .72)[:, None]; B = B * (1 - arm)[:, None] + (np.array([-.74, .10, -.67]) * (1 - fo) + np.array([.22, .06, -.95]) * fo) * arm[:, None]; return B, leg, arm, s, t


def zones(V, N, G, s, t):
    A, NA = fold_y(V, N); x, y, z = A.T; u, v = skull_uv(A); Z = {}; fc = np.minimum(np.minimum(G['skull'], G['jaw']), G['cheek']); hz = near(A); on = S(.05, .0, fc) * S(900, 820, u) * hz; n = noise(A, .16, 7, 2); n2 = noise(A, .05, 9)
    r = np.hypot((u - EYE[0]) / 1.15, v - EYE[1]) * 1e-3 / ER; face_ = on * S(735, 675, u - .30 * np.clip(v - 100, -160, 260) + 34 * n + 26 * n2)
    toes = np.minimum.reduce([G[k] for k in ('toe1', 'toe2', 'toe3', 'toe4')]); fins = np.minimum.reduce([G[k] for k in ('fin1', 'fin2', 'fin3')])
    leg = np.maximum(S(.04, .0, toes), S(.07, .02, G['hind']) * S(.66, .52, z + .10 * n + .06 * n2)) * (z < .9); hand = np.maximum(S(.030, .008, fins), S(.04, .01, G['arm']) * S(1.14, 1.09, z + .03 * n2)) * (z < 1.2) * (x > 1.0)
    Z['bare'] = np.clip(np.maximum.reduce([face_, leg, hand]), 0, 1); Z['leg'] = np.clip(leg, 0, 1); Z['line'] = mouth_lining(A, NA) * hz; Z['r'] = r; return Z


def lock_size(A, G, leg, arm, s, t):
    """Length of the filament locks in metres. The fossils have 20 cm on the neck and 16 on the upper arm, so that is the most anywhere."""
    x, y, z = A.T; u, v = skull_uv(A); fc = np.minimum(np.minimum(G['skull'], G['jaw']), G['cheek']); hd = S(.06, .0, fc) * S(930, 800, u) * near(A)
    q = np.interp(s, [-4.6, -3.6, -2.4, -1.2, -.2, .8, 1.5, 2.1, 2.6], [.20, .185, .160, .160, .170, .180, .200, .195, .150]) * np.interp(t, [0, .3, .7, 1], [1.05, 1, 1.0, .95]); q = q * (1 - leg) + leg * np.interp(z, [.5, .8, 1.2, 1.7], [.080, .105, .140, .165]); q = q * (1 - arm) + arm * np.interp(z, [1.1, 1.3, 1.5, 1.8], [.075, .115, .150, .170])
    return q * (1 - hd) + hd * np.interp(u, [600, 700, 800, 900], [.030, .050, .085, .130])


def face(b):
    W = lambda *p: [tuple(sk2w(np.array((u, 0, v), float) * 1e-3)[0][[0, 2]]) for u, v in p]; K = b.stroke
    K(W((292, 78), (360, 176), (440, 250), (528, 292)), .020, .0055, .3, (.45, .5)); K(W((300, 60), (400, 44), (500, 46)), .018, .0040, .3, (.4, .5))                # edge of the opening in front of the eye
    K(W((40, -8), (130, -4), (230, 14), (330, 20), (440, 18), (560, 4)), .012, .0024, .4, (.3, .5)); K(W((660, 196), (610, 176), (560, 150)), .010, .0022, .4, (.4, .5)); K(W((670, 178), (620, 156), (575, 118)), .010, .0020, .4, (.4, .5))      # crease above the lip; folds under the eye


def sculpt(V, F, m, out, amp):
    f0 = V.copy(); b = Brush(V, F); face(b); G = dict(zip(m.gn, m.groups_at(V).T)); V = b.apply(); N = normals(V, F); A, NA = fold_y(V, N); x, y, z = A.T; u, v = skull_uv(A); T, leg, arm, s, t = flow(A, NA, G); Z = zones(V, N, G, s, t); line, bare, shank = Z['line'], Z['bare'], Z['leg']; hz = near(A)
    horn = hz * np.maximum(S(80, 40, np.hypot(u - 582, (v - 388) * 1.1)), S(352, 372, v) * S(470, 500, u) * S(700, 660, u)) * S(40, 60, y * 1e3); Z['horn'] = horn; fe = (1 - bare) * (1 - line) * S(.10, .4, z); off = 1 - S(.05, .0, np.minimum(G['skull'], G['jaw'])); low = S(.03, .0, np.minimum.reduce([G[k] for k in G if k[:3] in ('toe', 'fin')]))
    h = (.026 * noise(A, .50, 28, 2) + .014 * noise(A * [1, 1, .55], .22, 29, 2)) * off * S(.8, 1.5, z) * (1 - .5 * arm) * (1 - .8 * bare)      # the coat lies in loose masses
    J = lambda *a: joint_folds(A, *a); h += bare * (J((-.03, .50), (.1, -1), (1, .2), .10, .030, .0055, 52, G['hind']) + J((.11, .15), (.8, -.6), (1, .4), .08, .024, .0050, 58, G['hind']) + .0036 * low * fold_lines(A, x * S(.6, .3, z) + z * S(.3, .6, z), .026, 55, warp=.3, rough=.7) + .0026 * S(150, 300, u) * S(720, 620, u) * fold_lines(A, (u * .7 + v) * 1e-3, .024, 32, warp=.7) * hz)
    crown = hz * bare * S(-60, -22, v - np.interp(u, H_.UP[:, 0], H_.UP[:, 1])) * S(70, 130, u) * S(620, 560, u); h += crown * (.0050 * noise(A, .040, 81, 2) + .0030 * noise(A, .018, 82))      # rough pitted bone along the top of the snout
    V = V + N * h[:, None]; N = normals(V, F); A, NA = fold_y(V, N); size = lock_size(A, G, leg, arm, s, t)
    if amp:
        hd = S(.05, .0, np.minimum(G['skull'], G['jaw'])) * hz; trail = np.clip(shank * (z > .40) + hd * bare * S(560, 640, u - .30 * np.clip(v - 100, -160, 260)) * (Z['r'] > 1.7), 0, 1); wide_ = np.maximum(fe, (trail > .02) * (1 - line))
        hf, ft, fcx, fid, fr = coat(A, NA, T, size, wide_, np.interp(size, [.03, .08, .18], [.085, .098, .110]), wide=.32, gap=.23, hair=1.)
        ok = fid >= 0; top = np.full(int(fid.max()) + 1, 2.); first = np.full(len(top), 0.); np.minimum.at(top, fid[ok], ft[ok]); root = ok & (ft < top[np.maximum(fid, 0)] + .12); np.maximum.at(first, fid[root], fe[root])
        kept = ok & (first[np.maximum(fid, 0)] > .5); hang = (wide_ > fe + .02); hf = np.where(hang & ~kept, 0, hf); fid = np.where(hang & ~kept, -1, fid); fe = np.where(hang, kept * 1., fe); bare = np.where(hang, 1. - kept, bare); Z['bare'] = bare      # along the hem whole locks stay or go, by where they are rooted, so it ends in points and not in a step
        shin = S(.06, .02, G['hind']) * S(.15, .7, NA[:, 0]) * S(.10, .18, z) * S(.75, .60, z); sc = np.interp(z, [0, .15, .4, .7, 1.1, 1.3], [.012, .016, .020, .018, .013, .012]) * (1 + .9 * shin); sc = np.where(hd > .3, np.interp(u, [40, 260, 500, 700], [.0090, .0115, .0135, .0120]) * np.interp(Z['r'], [1, 2.2], [.6, 1]), sc)
        hs, cell, bd, rnd = pack_scales(V, A, np.maximum(sc, .0066), hd * bare * S(330, 240, v) * S(1.8, 2.4, Z['r']), big=(.045, .08), grow=(1.15, 1.5), amp=1.35); lid = 1 - S(1.30, 1.0, Z['r']) * (y > .04) * hd; hs = hs * bare * (1 - line) * lid * (1 - .75 * horn); hs += horn * (.0016 * noise(A * [1, 1, .4], .012, 41, 2) + .0020 * noise(A, .035, 42))
        c = lambda q: np.asarray(q, 'f4'); np.savez(f'{out}/cells.npz', cell=cell.astype('i4'), bd=c(np.maximum(bd, horn)), rnd=c(rnd), line=c(line), base=c(f0), N=c(N), ft=c(ft), fc=c(fcx), fid=fid.astype('i4'), fr=c(fr), fe=c(fe), leg=c(leg), arm=c(arm), s=c(s), t=c(t), **{'z_' + k: c(q) for k, q in Z.items()})
        V = V + N * (hf + hs + line * .0009 * np.sin(u / 2.6) * S(-.2, -.8, NA[:, 2]))[:, None]
    return V
