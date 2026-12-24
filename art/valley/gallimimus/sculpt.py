"""Soft coat of filaments on body, neck and thighs; bare wrinkled skin on face, flank, shins and under the tail base; plain broad scales on the feet. Coordinates are world x, z seen from the side, 1.6 times life size."""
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
    """Which way filaments lie: back along the body and hanging down its sides, down the thighs, off the back of the arm."""
    x, y, z = A.T; s, t, d = along(A); side = S(.95, .3, np.abs(NA[:, 2])); hang = side * np.interp(s, [-4, -2, -.8, 1.4, 2.2, 3.5], [.45, .40, .62, .62, .40, .20])
    B = np.c_[-d[:, 0], .04 * side, -d[:, 1] - hang]
    leg = S(.05, -.03, G['hind']) * S(2.60, 2.05, z); L = np.c_[np.interp(z, [1.6, 2.1, 2.5], [-.45, -.55, -.7]), 0 * x, -np.ones(len(A))]; B = B * (1 - leg)[:, None] + L * leg[:, None]
    arm = S(.05, -.03, np.minimum.reduce([G[k] for k in LIMB])) * S(2.50, 2.20, z) * (x > .9) * (y > .2); fo = S(-.06, .10, (x - ELB[0]) * .55 - (z - ELB[2]) * .83)[:, None]; B = B * (1 - arm)[:, None] + (np.array([-.72, .10, -.69]) * (1 - fo) + np.array([.10, .04, -.95]) * fo) * arm[:, None]; return B, leg, arm, s, t


def zones(V, N, G, s, t):
    A, NA = fold_y(V, N); x, y, z = A.T; u, v = skull_uv(A); Z = {}; fc = np.minimum(np.minimum(G['skull'], G['jaw']), G['cheek']); hz = near(A) * S(3.52, 3.70, z); on = S(.04, .0, fc) * S(600, 520, u) * hz; n = noise(A, .16, 7, 2); n2 = noise(A, .05, 9)
    r = np.hypot((u - EYE[0]) / 1.15, v - EYE[1]) * 1e-3 / ER; face_ = on * np.maximum(S(505, 440, u + .30 * (v - 60) + 40 * n) * S(-105, -62, v + 60 * n), S(1.62, 1.42, r) * (np.abs(y) > .035))
    toes = np.minimum.reduce([G[k] for k in ('toe2', 'toe3', 'toe4')]); fins = np.minimum.reduce([G[k] for k in ('fin1', 'fin2', 'fin3')]); hind = S(.07, .02, G['hind'])
    free = S(.0, .08, G['hind']); leg = np.maximum(S(.04, .0, toes), hind * S(2.04, 1.90, z + .10 * n + .05 * n2 + .10 * (y < .22))) * (z < 2.2); hand = S(.030, .008, fins) * (z < 1.3) * (x > 1.2)
    rump = S(.43, .25, t + .12 * n + .07 * n2) * S(.10, -.25, s) * S(-2.5, -2.0, s) * (z > 1.7) * np.maximum(free, S(2.04, 1.94, z)); flank = S(.41, .22, t + .12 * n + .07 * n2) * S(.10, .40, x) * S(1.18, .92, x + .10 * n) * free
    Z['bare'] = np.clip(np.maximum.reduce([face_, leg, hand, rump, flank]), 0, 1); Z['leg'] = np.clip(leg, 0, 1); Z['soft'] = np.clip(np.maximum(rump, flank), 0, 1); Z['line'] = mouth_lining(A, NA) * hz; Z['r'] = r; return Z


def lock_size(A, G, leg, arm, s, t):
    """Length of the filament locks: down on the head, short on the neck, long over back, breast and tail end."""
    x, y, z = A.T; u, v = skull_uv(A); fc = np.minimum(np.minimum(G['skull'], G['jaw']), G['cheek']); hd = S(.05, .0, fc) * S(620, 520, u) * near(A) * S(3.52, 3.70, z)
    q = np.interp(s, [-5.2, -4.2, -3.0, -1.6, -.4, .8, 1.6, 2.1, 2.6, 3.2, 4.2], [.24, .20, .17, .19, .23, .235, .22, .17, .115, .085, .070]) * np.interp(t, [0, .3, .7, 1], [1.05, 1, 1.0, .92]); q = q * (1 - .35 * S(.50, .25, t) * S(1.2, .9, s)); q = q * (1 - leg) + leg * np.interp(z, [1.8, 2.1, 2.5], [.13, .18, .22]); q = q * (1 - arm) + arm * np.interp(z, [1.0, 1.3, 1.7, 2.2], [.06, .10, .15, .20])
    return q * (1 - hd) + hd * np.interp(u, [420, 520, 600], [.030, .045, .065])


def face(b):
    W = lambda *p: [tuple(sk2w(np.array((u, 0, v), float) * 1e-3)[0][[0, 2]]) for u, v in p]; K = b.stroke
    K(W((150, 60), (210, 78), (270, 92), (330, 104)), .016, .0045, .3, (.45, .5)); K(W((126, 78), (118, 50), (108, 22), (114, -4)), .010, .0016, .4, (.4, .5)); K(W((150, -20), (210, -14), (270, -4)), .010, .0018, .4, (.3, .5))       # hollow in front of the eye; edge of the horn beak


def sculpt(V, F, m, out, amp):
    f0 = V.copy(); b = Brush(V, F); face(b); G = dict(zip(m.gn, m.groups_at(V).T)); V = b.apply(); N = normals(V, F); A, NA = fold_y(V, N); x, y, z = A.T; u, v = skull_uv(A); T, leg, arm, s, t = flow(A, NA, G); Z = zones(V, N, G, s, t); line, bare, soft, shank = Z['line'], Z['bare'], Z['soft'], Z['leg']; hz = near(A)
    beak = S(122, 104, u + 5 * noise(A, .03, 3) - .10 * v) * hz * S(.03, .0, np.minimum(G['skull'], G['jaw'])); Z['beak'] = beak; fe = (1 - bare) * (1 - line) * S(.10, .5, z); off = 1 - S(.04, .0, np.minimum(G['skull'], G['jaw'])); low = S(.03, .0, np.minimum.reduce([G[k] for k in G if k[:3] in ('toe', 'fin')])); toe = S(.03, .0, np.minimum.reduce([G[k] for k in G if k[:3] == 'toe'])) * (z < .3)
    h = (.022 * noise(A, .50, 28, 2) + .012 * noise(A * [1, 1, .55], .22, 29, 2)) * off * S(1.7, 2.1, z) * S(3.2, 2.6, x) * (1 - .5 * arm) * (1 - .7 * bare)      # the coat lies in loose masses
    J = lambda *a: joint_folds(A, *a); h += bare * (J((-.03, .90), (.1, -1), (1, .2), .10, .026, .0050, 52, G['hind']) + J((.285, .16), (.8, -.6), (1, .4), .07, .020, .0040, 58, G['hind']) + .0028 * low * fold_lines(A, x * S(.6, .3, z) + z * S(.3, .6, z), .024, 55, warp=.3, rough=.7) + .0018 * S(120, 240, u) * S(470, 380, u) * fold_lines(A, (u * .7 + v) * 1e-3, .020, 32, warp=.6) * hz)
    wr = S(.5, 1., bare) * (1 - hz); h += wr * (0.0016 * soft * fold_lines(A, .55 * x + z, .060, 71, warp=.8, rough=.6) + .0014 * shank * S(1.0, 1.4, z) * fold_lines(A, .45 * x + z, .050, 72, warp=.9, rough=.7) + .0030 * noise(A * [1, 1, .4], .16, 73, 2))      # thin loose skin
    V = V + N * h[:, None]; N = normals(V, F); A, NA = fold_y(V, N); size = lock_size(A, G, leg, arm, s, t)
    if amp:
        trail = np.clip(np.maximum(soft, shank * (z > 1.6)), 0, 1); size = size * (1 - .55 * S(.05, .6, trail)); wide_ = np.maximum(fe, (trail > .02) * (z > 1.6) * (1 - line))
        hf, ft, fcx, fid, fr = coat(A, NA, T, size, wide_, np.interp(size, [.03, .08, .22], [.085, .092, .100]) * (1 - .35 * S(.05, .6, trail)), wide=.36, gap=.24, hair=1.)
        ok = fid >= 0; top = np.full(int(fid.max()) + 1, 2.); first = np.full(len(top), 0.); np.minimum.at(top, fid[ok], ft[ok]); root = ok & (ft < top[np.maximum(fid, 0)] + .12); np.maximum.at(first, fid[root], fe[root])
        kept = ok & (first[np.maximum(fid, 0)] > .5); hang = (wide_ > fe + .02); hf = np.where(hang & ~kept, 0, hf); fid = np.where(hang & ~kept, -1, fid); fe = np.where(hang, kept * 1., fe); bare = np.where(hang, 1. - kept, bare); Z['bare'] = bare      # along the hem whole locks stay or go, by where they are rooted, so it ends in points and not in a step
        shin = S(.06, .02, G['hind']) * S(.15, .7, NA[:, 0]) * S(.10, .18, z) * S(.86, .70, z); sc = np.interp(z, [0, .15, .5, .9, 1.3, 1.9], [.011, .015, .019, .016, .013, .012]) * (1 + 1.3 * shin); hd = S(.05, .0, np.minimum(G['skull'], G['jaw'])) * hz; sc = np.where(hd > .3, np.interp(u, [120, 260, 420], [.0062, .0075, .0090]) * np.interp(Z['r'], [1, 2], [.7, 1]), sc)
        firm = np.maximum.reduce([hd * .55, toe, S(1.02, .80, z) * shank, S(.03, .008, np.minimum.reduce([G[k] for k in ('fin1', 'fin2', 'fin3')])) * .7, .16 + 0 * z])      # real scales only low on the foot; above it the skin is only pebbled
        hs, cell, bd, rnd = pack_scales(V, A, np.maximum(sc, .0058), bare * 0, amp=1.35); lid = 1 - S(1.35, 1.0, Z['r']) * (y > .03) * hd; hs = hs * bare * firm * (1 - line) * lid * (1 - beak); hs += beak * (.0008 * noise(A * [1, .4, .4], .007, 41, 2) + .0016 * noise(A, .030, 42)) + .0010 * beak * S(66, 104, u)
        c = lambda q: np.asarray(q, 'f4'); np.savez(f'{out}/cells.npz', cell=cell.astype('i4'), bd=c(1 - (1 - bd) * np.clip(firm * 1.2, 0, 1)), rnd=c(.5 + (rnd - .5) * np.clip(.3 + firm, 0, 1)), line=c(line), base=c(f0), N=c(N), ft=c(ft), fc=c(fcx), fid=fid.astype('i4'), fr=c(fr), fe=c(fe), leg=c(leg), arm=c(arm), s=c(s), t=c(t), **{'z_' + k: c(q) for k, q in Z.items()})
        V = V + N * (hf + hs + line * .0007 * np.sin(u / 2.2) * S(-.2, -.8, NA[:, 2]))[:, None]
    return V
