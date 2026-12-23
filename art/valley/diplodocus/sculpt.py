"""Folds, wrinkles and scales for the Diplodocus. Coordinates are world x, z seen from the side.
Skin follows the young Diplodocus from the Mother's Day quarry: small, varied, mostly pebble-like scales, with bands of slightly longer ones; larger low lumps scattered over the back."""
import numpy as np
from skin import *
from sdf import normals
from bits import fold_lines, axis_s
from quad import fold_y, joint_folds, pack_scales
from head import *
from body import SP, NECKLINE

S = smoothstep
NECK = np.vstack([[(8.8, 4.95)], NECKLINE[::-1], [(3.0, 3.6)]])


def zones(V, N, G):
    A, NA = fold_y(V, N); x, y, z = A.T; Z = {}
    up = z - np.interp(x, SP[::-1, 0], SP[::-1, 1]); Z['spine'] = S(.006, .0, G['spine']) * S(.0, .035, up); Z['su'] = up                                # height above the back
    return Z


def strokes(b):
    r = np.random.default_rng(2); K = b.stroke
    for i in range(8):                                                                  # ribs, faint
        x = 1.95 - i * .17 + r.uniform(-.02, .02); L = 1.15 + r.uniform(-.1, .1); top = 3.55 + r.uniform(-.05, .05); K([(x, top), (x - .06, top - L * .45), (x - .05, top - L * .8), (x, top - L)], .062, -.0075 * r.uniform(.4, 1.1), taper=(.45, .5), shape='ridge')
    for i in range(9):                                                                  # neck bones felt through the skin
        x = 7.6 - i * .46 + r.uniform(-.05, .05); q = np.interp(x, NECKLINE[:, 0], NECKLINE[:, 1]); K([(x + .16, q - .08), (x, q + .02), (x - .20, q - .05)], .07, -.010 * r.uniform(.5, 1.1), taper=(.5, .5), shape='ridge')
    # flank before the thigh, thigh, rump, tail
    K([(.80, 2.95), (.92, 2.55), (.92, 2.15), (.86, 1.88)], .070, .017, .4, (.5, .35)); K([(.98, 2.75), (1.10, 2.4), (1.12, 2.08), (1.04, 1.86)], .055, .010, .4, (.5, .4)); K([(1.18, 2.5), (1.30, 2.2), (1.30, 1.98), (1.22, 1.80)], .046, .007, .4, (.5, .5))
    K([(-.62, 2.86), (-.60, 2.55), (-.53, 2.26), (-.44, 1.98)], .060, .018, .4, (.55, .3)); K([(.18, 2.98), (.34, 2.55), (.42, 2.10), (.44, 1.74)], .066, .013, .4, (.45, .3)); K([(-.22, 2.85), (-.13, 2.45), (.02, 2.02), (.12, 1.66)], .066, .015, .4, (.45, .3))
    K([(-.75, 2.66), (-1.6, 2.62), (-2.6, 2.48), (-3.8, 2.20)], .080, .007, .3, (.5, .5))
    # shoulder: blade edge, back of the upper arm, chest
    K([(1.78, 3.72), (1.92, 3.30), (1.99, 2.90), (1.96, 2.50)], .062, .015, .4, (.45, .25)); K([(1.92, 2.62), (1.96, 2.26), (2.02, 1.94), (2.10, 1.64)], .050, .015, .6, (.5, .25)); K([(1.70, 2.55), (1.74, 2.22), (1.82, 1.94), (1.90, 1.76)], .044, .010, .6, (.5, .3))
    K([(2.46, 3.35), (2.62, 2.90), (2.62, 2.42), (2.50, 1.98)], .064, .012, .4, (.45, .35)); K([(2.92, 3.30), (2.98, 2.95), (2.88, 2.55), (2.72, 2.2)], .054, .011, .4, (.45, .4)); K([(3.28, 3.50), (3.36, 3.25), (3.28, 3.0), (3.16, 2.75)], .048, .009, .4, (.45, .4))
    K([(2.66, 1.24), (2.62, 1.0), (2.60, .78), (2.62, .56)], .036, .006, .2, (.4, .45), rag=.2); K([(.30, 1.30), (.17, 1.06), (.04, .82), (-.04, .60)], .044, .008, .2, (.4, .45), rag=.2); K([(-.14, 1.20), (-.20, .95), (-.25, .72), (-.29, .52)], .036, .007, .2, (.4, .45), rag=.2)


def face(b):
    W = lambda *p: [tuple(sk2w(np.array((u, 0, v), float) * 1e-3)[0][[0, 2]]) for u, v in p]; J = lambda *p: [tuple(jw2w(np.array((s_, 0, h_), float) * 1e-3, GAPE)[0][[0, 2]]) for s_, h_ in p]; K = b.stroke
    K(W((90, -2), (150, 6), (230, 16), (310, 26), (380, 36)), .010, .0045, .5, (.05, .5)); K(W((110, 18), (180, 28), (260, 40), (340, 54)), .012, .0026, .5, (.4, .5)); K(J((330, -56), (250, -62), (170, -66), (90, -64)), .013, .0032, .5, (.4, .5))
    K(W((360, 100), (300, 86), (230, 74), (165, 66)), .014, .0030, .4, (.4, .5)); K(W((370, 150), (310, 130), (240, 112), (170, 96)), .012, .0022, .4, (.4, .5)); K(W((560, 170), (568, 100), (556, 20), (530, -50)), .022, .0060, .4, (.45, .4)); K(W((620, 150), (632, 90), (622, 10), (596, -60)), .024, .0055, .4, (.45, .4))


def fields(V, N, G, Z):
    """Slack skin over the whole animal."""
    A, NA = fold_y(V, N); x, y, z = A.T; h = np.zeros(len(V)); u, v = skull_uv(A); fc = np.minimum.reduce([G[k] for k in SKULLISH]); off = S(.0, .06, fc); low = lambda k: np.minimum.reduce([G[q] for q in G if q.startswith(k)])
    fl = lambda s, w, sd, **k: fold_lines(A, s, w, sd, **k); limb = S(.0, .10, np.minimum(G['hind'], G['fore']) + .03)
    s, up = axis_s(A, NECK); m = S(3.1, 3.7, x) * off; size = np.interp(x, [3.4, 5, 8.5], [1, .8, .5]); base = S(6.2, 3.6, x)
    h += m * size * (S(.24, -.30, up) * (.0105 + .009 * base) * fl(s + .30 * up, .155, 21, warp=.7, rough=.7) + .0055 * S(.5, -.1, up) * fl(s - .15 * up, .070, 22, warp=.9, rough=.8))                  # neck collars, deepest underneath and at the base
    m = S(2.6, 3.0, x) * S(3.9, 3.4, x) * S(3.0, 2.3, z) * off * limb; h += .009 * m * fl(z + .5 * x, .13, 23)
    m = S(2.05, 1.80, x) * S(1.1, 1.5, x) * S(2.8, 2.3, z) * limb; h += .011 * m * fl(x - .30 * z, .145, 24, rough=.6)
    m = S(1.65, 1.2, x) * S(.55, .85, x) * S(3.2, 2.6, z) * S(1.62, 1.85, z) * limb; h += .011 * m * fl(x + .16 * z, .185, 25, rough=.8, sharp=.8)
    m = S(2.15, 1.85, z) * S(.4, .8, x) * S(2.3, 1.9, x) * limb; h += .0075 * m * fl(z + .12 * x, .11, 26, rough=.8)
    m = S(-.45, -.8, x) * S(-7, -2, x); h += .0095 * m * S(.55, -.1, z - np.interp(x, SP[::-1, 0], SP[::-1, 2]) - .25) * fl(x - .25 * z, .135, 27, rough=.6) + .004 * S(-.6, -1.2, x) * S(-13, -7, x) * fl(x + .2 * z, .085, 57, warp=.7, rough=.7)
    h += .011 * noise(A, .40, 28, 2) * off * S(.6, 1.4, z) * S(-6, -3, x)
    m = S(.03, -.025, G['hind']) * S(1.5, 1.9, z) * S(3.1, 2.5, z); h += .0095 * m * fl(x * .92 + z * .32, .16, 29, rough=.75)
    m = S(.03, -.025, G['fore']) * S(1.45, 1.75, z) * S(3.0, 2.5, z); h += .0095 * m * fl(x * .85 - z * .45, .145, 30, rough=.75)
    toe, fin = low('htoe'), low('fin'); hl, fr = np.minimum(G['hind'], toe), np.minimum(G['fore'], fin); J = lambda *a: joint_folds(A, *a)
    h += J((.12, 1.46), (.25, -.97), (1, .2), .20, .062, .0125, 51, hl) + J((-.12, .42), (.05, -1), (1, .2), .16, .046, .0105, 52, hl) + J((-.10, .95), (.2, -.97), (-1, 0), .26, .072, .0065, 58, hl)
    h += J((2.34, 1.27), (.1, -1), (1, .3), .18, .052, .0115, 53, fr) + J((2.50, .42), (0, -1), (1, 0), .13, .037, .0090, 54, fr) + J((2.42, .85), (.1, -1), (1, 0), .20, .060, .0055, 59, fr)
    h += .005 * S(.024, -.005, np.minimum(toe, fin)) * S(-.2, .5, N[:, 2]) * fl(x, .040, 55, warp=.3, rough=.7)
    n_ = S(.03, .0, fc) * S(640, 560, u); r = np.hypot((u - EYE[0]) / 1.15, v - EYE[1]) * 1e-3 / ER
    h += .0024 * n_ * S(1.05, 1.3, r) * S(3.2, 1.7, r) * (y > .06) * fl(r * ER + .005 * noise(A, .04, 33), .0125, 31, warp=.25, rough=.75)
    h += .0032 * n_ * S(110, 170, u) * S(520, 420, u) * S(80, 20, v) * fl((u * .8 + v) * 1e-3, .032, 32, warp=.5, rough=.65) + .0018 * n_ * S(90, 150, u) * S(420, 320, u) * S(60, 90, v) * fl((u * .45 + v) * 1e-3, .024, 34, warp=.8) + .0016 * n_ * S(-10, 30, u) * S(120, 60, u) * fl(y + .3 * v * 1e-3, .018, 35, warp=.6)
    return h * (1 - Z['spine']) * (1 - S(1.45, 1.15, r) * (y > .06))


def scale_size(A, G, Z):
    x, y, z = A.T; u, v = skull_uv(A); low = lambda k: np.minimum.reduce([G[q] for q in G if q.startswith(k)])
    top, bot = (np.interp(x, SP[::-1, 0], SP[::-1, k]) for k in (1, 2)); t = np.clip((z - bot) / (top - bot + 1e-6), 0, 1)
    s = np.interp(t, [0, .2, .5, .85, 1], [.040, .046, .056, .062, .056]) * np.interp(x, [-14, -9, -5, -2, 0, 2.5, 4, 8.4], [.42, .52, .72, .92, 1, 1, .84, .56])
    leg = S(.06, -.012, np.minimum.reduce([G['hind'], G['fore'], low('htoe'), low('fin')])) * S(2.2, 1.3, z); s = s * (1 - leg) + leg * np.interp(z, [0, .2, .5, 1.3], [.024, .030, .036, .044])
    fc = np.minimum.reduce([G[k] for k in SKULLISH]); hd = S(.08, .0, fc) * S(700, 600, u); r = np.hypot(u - EYE[0], v - EYE[1]); return s * (1 - hd) + hd * np.interp(u, [40, 200, 450, 650], [.0125, .0155, .021, .030]) * np.interp(r, [36, 70, 130], [.6, .75, 1])


def sculpt(V, F, m, out, amp):
    f0 = V.copy(); b = Brush(V, F); strokes(b); face(b); G = dict(zip(m.gn, m.groups_at(V).T)); Z = zones(V, b.N, G); b.h *= 1 - S(.03, .0, G['spine']); V = b.apply(); N = normals(V, F); V = V + N * fields(V, N, G, Z)[:, None]
    if amp:
        N = normals(V, F); A, NA = fold_y(V, N); x, y, z = A.T; u, v = skull_uv(A); size = scale_size(A, G, Z); line = mouth_lining(A, NA); fc = np.minimum.reduce([G[k] for k in SKULLISH]); hard = Z['spine']
        top = np.interp(x, SP[::-1, 0], SP[::-1, 1]); body = S(.05, .14, fc) * S(1.6, 2.2, z) * S(-6, -3, x) * S(6.5, 4.5, x) * S(1.5, .5, top - z); h, cell, bd, rnd = pack_scales(V, A, size, body * (hard < .1), (.17, .26), (1.35, 1.95), 1.35)
        hs = hard * (.0010 * noise(np.c_[A[:, 0], A[:, 1], A[:, 2] * .2], .014, 47, 2) + .0012 * fold_lines(A, Z['su'], .022, 45, warp=.3, rough=.5) * S(.10, .02, Z['su'])); r = np.hypot((u - EYE[0]) / 1.15, v - EYE[1]) * 1e-3 / ER; lid = 1 - S(1.45, 1.05, r) * (y > .06)
        soft = (1 - hard) * (1 - line) * S(.12, .4, z) * S(.0, .06, fc) * S(-14, -9, x); fine = soft * (.0040 * fold_lines(A, x * .95 + z * .25, .066, 41, warp=.7, rough=.6) + .0031 * fold_lines(A, x * .75 - z * .62, .057, 42, warp=.7, rough=.8) + .0020 * fold_lines(A, z + .2 * x, .064, 43, warp=.8, rough=.9))
        h = amp * h * (1 - .30 * soft * S(0, -.0024, fine)) * (1 - hard) * (1 - line) * lid + hs + fine * lid + line * .0009 * np.sin(u / 2.2) * S(-.2, -.8, NA[:, 2])
        c = lambda q: np.asarray(q, 'f4'); np.savez(f'{out}/cells.npz', cell=cell.astype('i4'), bd=c(np.where(hard > .5, 1, bd)), rnd=c(rnd), line=c(line), base=c(f0), N=c(N), **{'z_' + k: c(q) for k, q in Z.items()}); V = V + N * h[:, None]
    return V
