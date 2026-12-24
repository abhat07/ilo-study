"""Folds, wrinkles and scales for the Iguanodon. Coordinates are world x, z seen from the side.
Skin impressions of its close relatives show small many-sided scales with no armour; the slack, heavy folds are a guess for a five-tonne walker."""
import numpy as np
from skin import *
from sdf import normals
from bits import fold_lines, axis_s
from quad import fold_y, joint_folds, pack_scales
from head import *
from body import SP, NECKLINE

S = smoothstep
NECK = np.vstack([[(3.30, 2.66)], NECKLINE[::-1], [(1.2, 1.98)]])


def zones(V, N, G):
    A, NA = fold_y(V, N); x, y, z = A.T; u, v = skull_uv(A); Z = {}
    Z['bill'] = S(.02, .0, np.minimum.reduce([G[k] for k in SKULLISH])) * S(112, 84, u + .22 * v) * S(128, 100, v)               # horny beak
    Z['horn'] = S(.006, -.004, G['fin1']) * S(1.500, 1.525, x) * S(.60, .55, z)                                                       # the horn sheath of the thumb spike
    return Z


def strokes(b):
    r = np.random.default_rng(5); K = b.stroke
    for i in range(7):
        x = 1.20 - i * .115 + r.uniform(-.015, .015); L = .74 + r.uniform(-.06, .06); top = 2.10 + r.uniform(-.04, .04); K([(x, top), (x - .05, top - L * .45), (x - .05, top - L * .8), (x - .01, top - L)], .044, -.0036 * r.uniform(.4, 1.1), taper=(.45, .5), shape='ridge')      # ribs
    K([(.64, 1.94), (.72, 1.66), (.73, 1.40), (.68, 1.16)], .050, .013, .4, (.5, .35)); K([(.78, 1.78), (.86, 1.54), (.86, 1.34), (.80, 1.14)], .040, .008, .4, (.5, .4))                   # flank fold before the thigh
    K([(-.40, 1.96), (-.42, 1.76), (-.36, 1.56), (-.27, 1.38)], .042, .010, .4, (.55, .3)); K([(.12, 2.18), (.24, 1.86), (.30, 1.58), (.31, 1.34)], .046, .009, .4, (.45, .3)); K([(-.13, 2.06), (-.06, 1.78), (.05, 1.50), (.12, 1.28)], .046, .010, .4, (.45, .3))
    K([(-.55, 1.92), (-1.2, 1.97), (-2.0, 2.02), (-2.9, 2.01)], .050, .006, .3, (.5, .5))
    K([(1.02, 2.26), (1.12, 1.98), (1.18, 1.70), (1.18, 1.46)], .044, .012, .4, (.45, .25)); K([(1.18, 1.56), (1.20, 1.36), (1.24, 1.18), (1.28, 1.02)], .034, .010, .6, (.5, .25))                      # behind the shoulder and the upper arm
    K([(1.44, 1.56), (1.48, 1.36), (1.46, 1.18), (1.42, 1.04)], .030, .007, .4, (.45, .4))                                                                                                                   # between biceps and triceps
    K([(1.72, 2.16), (1.84, 1.92), (1.84, 1.70), (1.78, 1.50)], .044, .010, .4, (.45, .35)); K([(2.02, 2.20), (2.10, 2.02), (2.06, 1.84), (1.98, 1.68)], .038, .008, .4, (.45, .4)); K([(2.32, 2.30), (2.40, 2.16), (2.36, 2.00), (2.28, 1.88)], .034, .006, .4, (.45, .4))
    K([(1.37, .90), (1.38, .76), (1.40, .62), (1.41, .50)], .026, .005, .2, (.4, .45), rag=.2); K([(.27, 1.02), (.12, .84), (-.02, .69), (-.13, .56)], .028, .006, .2, (.4, .45), rag=.2); K([(.0, .95), (-.11, .78), (-.20, .62), (-.26, .50)], .024, .005, .2, (.4, .45), rag=.2)


def face(b):
    W = lambda *p: [tuple(sk2w(np.array((u, 0, v), float) * 1e-3)[0][[0, 2]]) for u, v in p]; J = lambda *p: [tuple(jw2w(np.array((s_, 0, h_), float) * 1e-3, GAPE)[0][[0, 2]]) for s_, h_ in p]; K = b.stroke
    K(W((210, 40), (300, 62), (400, 78), (500, 88)), .015, .0040, .5, (.4, .5)); K(J((520, -84), (420, -72), (320, -66), (200, -64)), .016, .0036, .5, (.4, .5))
    K(W((520, 206), (440, 182), (350, 158), (270, 140)), .019, .0036, .4, (.4, .5)); K(W((760, 300), (776, 210), (770, 110), (744, 10)), .028, .0060, .4, (.45, .4)); K(W((826, 300), (848, 200), (840, 90), (812, -10)), .030, .0055, .4, (.45, .4))
    K(W((214, 190), (300, 226), (390, 250), (480, 270)), .018, .0030, .3, (.3, .5))


def fields(V, N, G, Z):
    """Slack skin over the whole animal."""
    A, NA = fold_y(V, N); x, y, z = A.T; h = np.zeros(len(V)); u, v = skull_uv(A); fc = np.minimum.reduce([G[k] for k in SKULLISH]); off = S(.0, .05, fc); low = lambda k: np.minimum.reduce([G[q] for q in G if q.startswith(k)])
    fl = lambda s, w, sd, **k: fold_lines(A, s, w, sd, **k); limb = S(.0, .08, np.minimum(G['hind'], G['fore']) + .03)
    s, up = axis_s(A, NECK); m = S(1.60, 1.90, x) * off; h += m * (S(.12, -.26, up) * .0112 * fl(s + .30 * up, .110, 21, warp=.7, rough=.7) + .0050 * S(.35, -.1, up) * fl(s - .15 * up, .052, 22, warp=.9, rough=.8))
    m = S(1.45, 1.70, x) * S(2.2, 1.9, x) * S(1.8, 1.4, z) * off * limb; h += .0070 * m * fl(z + .5 * x, .090, 23)
    m = S(1.30, 1.14, x) * S(.70, .95, x) * S(1.9, 1.5, z) * limb; h += .0082 * m * fl(x - .30 * z, .100, 24, rough=.6)
    m = S(1.08, .85, x) * S(.42, .60, x) * S(2.2, 1.75, z) * S(.96, 1.12, z) * limb; h += .0088 * m * fl(x + .16 * z, .125, 25, rough=.8, sharp=.8)
    m = S(1.34, 1.14, z) * S(.35, .6, x) * S(1.55, 1.28, x) * limb; h += .0056 * m * fl(z + .12 * x, .074, 26, rough=.8)
    bot = np.interp(x, SP[::-1, 0], SP[::-1, 2]); m = S(-.35, -.65, x) * S(-4.4, -2, x); h += .0065 * m * S(.40, -.05, z - bot - .12) * fl(x - .25 * z, .090, 27, rough=.6) + .0024 * S(-.6, -1.2, x) * S(-4.6, -3, x) * fl(x + .2 * z, .055, 57, warp=.7, rough=.7)
    h += .0080 * noise(A, .28, 28, 2) * off * S(.5, 1.1, z) * S(-4, -2, x)
    m = S(.03, -.02, G['hind']) * S(1.0, 1.25, z) * S(2.2, 1.75, z); h += .0066 * m * fl(x * .92 + z * .32, .108, 29, rough=.75)
    m = S(.03, -.02, G['fore']) * S(1.0, 1.22, z) * S(2.1, 1.75, z); h += .0070 * m * fl(x * .85 - z * .45, .100, 30, rough=.75)
    toe, fin = low('htoe'), np.minimum.reduce([G[k] for k in ('fin2', 'fin3', 'fin4')]); hl, fr = np.minimum(G['hind'], toe), np.minimum(G['fore'], fin); J = lambda *a: joint_folds(A, *a)
    h += J((.38, 1.20), (.45, -.9), (1, .2), .13, .044, .0082, 51, hl) + J((-.16, .46), (.1, -1), (1, .2), .11, .032, .0075, 52, hl) + J((.12, .14), (.8, -.6), (1, .4), .09, .030, .0055, 58, hl)
    h += J((1.42, 1.00), (.1, -1), (1, .3), .13, .038, .0082, 53, fr) + J((1.42, .46), (0, -1), (1, 0), .10, .030, .0062, 54, fr)
    h += .0036 * S(.020, -.004, np.minimum(toe, fin)) * S(-.2, .5, N[:, 2]) * fl(x, .028, 55, warp=.3, rough=.7) + .0026 * S(.006, -.004, G['fin5']) * fl(z, .022, 56, warp=.3, rough=.6)
    n_ = S(.03, .0, fc) * S(880, 790, u); r = np.hypot((u - EYE[0]) / 1.15, v - EYE[1]) * 1e-3 / ER; on = y > .05
    h += .0026 * n_ * S(1.05, 1.3, r) * S(3.2, 1.7, r) * on * fl(r * ER + .005 * noise(A, .04, 33), .0130, 31, warp=.25, rough=.75)
    h += .0036 * n_ * S(170, 250, u) * S(720, 620, u) * S(210, 110, v) * fl((u * .8 + v) * 1e-3, .040, 32, warp=.5, rough=.65) + .0024 * n_ * S(150, 220, u) * S(560, 440, u) * fl((u * .45 - v) * 1e-3, .030, 34, warp=.8)
    return h * (1 - Z['bill']) * (1 - Z['horn']) * (1 - S(1.45, 1.15, r) * on)


def scale_size(A, G, Z):
    x, y, z = A.T; u, v = skull_uv(A); low = lambda k: np.minimum.reduce([G[q] for q in G if q.startswith(k)])
    top, bot = (np.interp(x, SP[::-1, 0], SP[::-1, k]) for k in (1, 2)); t = np.clip((z - bot) / (top - bot + 1e-6), 0, 1)
    s = np.interp(t, [0, .2, .5, .85, 1], [.027, .030, .036, .041, .036]) * np.interp(x, [-4.8, -3, -1.5, 0, 1.3, 2.2, 3.0], [.50, .72, .90, 1, 1, .84, .62])
    leg = S(.05, -.01, np.minimum.reduce([G['hind'], G['fore'], low('htoe'), low('fin')])) * S(1.45, .95, z); s = s * (1 - leg) + leg * np.interp(z, [0, .15, .4, .9], [.014, .018, .022, .028])
    fc = np.minimum.reduce([G[k] for k in SKULLISH]); hd = S(.07, .0, fc) * S(930, 820, u); r = np.hypot(u - EYE[0], v - EYE[1]); return s * (1 - hd) + hd * np.interp(u, [60, 260, 600, 860], [.0125, .0165, .0215, .0245]) * np.interp(r, [44, 80, 140], [.6, .75, 1])


def sculpt(V, F, m, out, amp):
    f0 = V.copy(); b = Brush(V, F); strokes(b); face(b); G = dict(zip(m.gn, m.groups_at(V).T)); Z = zones(V, b.N, G); V = b.apply(); N = normals(V, F); V = V + N * fields(V, N, G, Z)[:, None]
    if amp:
        N = normals(V, F); A, NA = fold_y(V, N); x, y, z = A.T; u, v = skull_uv(A); size = scale_size(A, G, Z); line = mouth_lining(A, NA); fc = np.minimum.reduce([G[k] for k in SKULLISH]); hard = np.maximum(Z['bill'], Z['horn'])
        body = S(.05, .12, fc) * S(1.05, 1.35, z) * S(-3.6, -2.4, x) * S(2.5, 2.0, x); h, cell, bd, rnd = pack_scales(V, A, size, body * (hard < .1), (.12, .22), (1.35, 1.95), 1.35)
        hs = Z['bill'] * (.0009 * noise(np.c_[A[:, 0], A[:, 1] * 2, A[:, 2] * .4], .012, 47, 2) + .0010 * fold_lines(A, v * 1e-3, .014, 45, warp=.3, rough=.5)) + Z['horn'] * .0012 * noise(np.c_[A[:, 0] * .25, A[:, 1], A[:, 2]], .010, 49, 2)      # growth lines on the beak, long grain on the spike
        r = np.hypot((u - EYE[0]) / 1.15, v - EYE[1]) * 1e-3 / ER; lid = 1 - S(1.45, 1.05, r) * (y > .05)
        soft = (1 - hard) * (1 - line) * S(.10, .3, z) * S(.0, .06, fc) * S(-4.6, -3.4, x); fine = soft * (.0028 * fold_lines(A, x * .95 + z * .25, .045, 41, warp=.7, rough=.6) + .0022 * fold_lines(A, x * .75 - z * .62, .038, 42, warp=.7, rough=.8) + .0014 * fold_lines(A, z + .2 * x, .042, 43, warp=.8, rough=.9))
        h = amp * h * (1 - .30 * soft * S(0, -.0018, fine)) * (1 - hard) * (1 - line) * lid + hs + fine * lid + line * .0009 * np.sin(u / 2.6) * S(-.2, -.8, NA[:, 2])
        c = lambda q: np.asarray(q, 'f4'); np.savez(f'{out}/cells.npz', cell=cell.astype('i4'), bd=c(np.where(hard > .5, 1, bd)), rnd=c(rnd), line=c(line), base=c(f0), N=c(N), **{'z_' + k: c(q) for k, q in Z.items()}); V = V + N * h[:, None]
    return V
