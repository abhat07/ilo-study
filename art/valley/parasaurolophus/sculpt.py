"""Folds, wrinkles and scales for the Parasaurolophus. Coordinates are world x, z seen from the side.
Duck-bill skin is known from many impressions: small pebble scales in clusters, larger low ones scattered through them, and no armour."""
import numpy as np
from skin import *
from sdf import normals
from bits import fold_lines, axis_s
from quad import fold_y, joint_folds, pack_scales
from head import *
from body import SP, NECKLINE

S = smoothstep
NECK = np.vstack([[(3.36, 2.42)], NECKLINE[::-1], [(1.5, 1.95)]])


def zones(V, N, G):
    A, NA = fold_y(V, N); x, y, z = A.T; u, v = skull_uv(A); Z = {}; t, d = crest_t(u, v); sk = np.minimum(G['skull'], G['cheek'])
    Z['ct'] = t; Z['cr'] = S(.025, -.005, G['crest']) * S(.10, .30, t)                                                          # along the crest, and how much a point belongs to it
    Z['bill'] = S(.02, .0, np.minimum.reduce([G[k] for k in ('skull', 'jaw', 'cheek', 'crest')])) * S(104, 78, u + .25 * v) * S(62, 40, v)       # horny bill
    return Z


def strokes(b):
    r = np.random.default_rng(3); K = b.stroke
    for i in range(8):
        x = 1.42 - i * .115 + r.uniform(-.015, .015); L = .72 + r.uniform(-.06, .06); top = 2.12 + r.uniform(-.04, .04); K([(x, top), (x - .05, top - L * .45), (x - .05, top - L * .8), (x - .01, top - L)], .040, -.0048 * r.uniform(.4, 1.1), taper=(.45, .5), shape='ridge')      # ribs
    K([(.62, 1.92), (.70, 1.66), (.70, 1.40), (.64, 1.20)], .046, .012, .4, (.5, .35)); K([(.74, 1.80), (.82, 1.56), (.82, 1.36), (.76, 1.18)], .036, .007, .4, (.5, .4))                   # flank fold before the thigh
    K([(-.42, 1.98), (-.42, 1.76), (-.36, 1.56), (-.27, 1.36)], .040, .012, .4, (.55, .3)); K([(.10, 2.20), (.22, 1.86), (.27, 1.56), (.27, 1.30)], .044, .009, .4, (.45, .3)); K([(-.15, 2.08), (-.08, 1.78), (.03, 1.48), (.10, 1.24)], .044, .010, .4, (.45, .3))
    K([(-.55, 2.02), (-1.2, 2.06), (-2.0, 2.10), (-2.9, 2.12)], .050, .006, .3, (.5, .5))
    K([(1.24, 2.34), (1.36, 2.02), (1.44, 1.74), (1.46, 1.48)], .040, .010, .4, (.45, .25)); K([(1.46, 1.60), (1.50, 1.38), (1.53, 1.18), (1.56, 1.02)], .032, .009, .6, (.5, .25))
    K([(1.94, 2.10), (2.05, 1.80), (2.04, 1.52), (1.96, 1.28)], .042, .009, .4, (.45, .35)); K([(2.24, 2.06), (2.30, 1.84), (2.24, 1.62), (2.14, 1.44)], .036, .008, .4, (.45, .4)); K([(2.50, 2.08), (2.56, 1.92), (2.50, 1.76), (2.42, 1.60)], .032, .006, .4, (.45, .4))
    K([(1.72, .96), (1.72, .80), (1.74, .64), (1.76, .50)], .022, .004, .2, (.4, .45), rag=.2); K([(.24, .98), (.10, .82), (-.03, .68), (-.13, .56)], .028, .006, .2, (.4, .45), rag=.2); K([(-.02, .92), (-.12, .76), (-.20, .62), (-.26, .50)], .024, .005, .2, (.4, .45), rag=.2)


def face(b):
    W = lambda *p: [tuple(sk2w(np.array((u, 0, v), float) * 1e-3)[0][[0, 2]]) for u, v in p]; J = lambda *p: [tuple(jw2w(np.array((s_, 0, h_), float) * 1e-3, GAPE)[0][[0, 2]]) for s_, h_ in p]; K = b.stroke
    K(W((96, -58), (160, -48), (220, -30), (290, -8), (350, 6)), .012, .0050, .5, (.1, .5)); K(W((118, 10), (190, 26), (270, 44), (350, 62)), .014, .0030, .5, (.4, .5)); K(J((420, -72), (320, -62), (220, -56), (120, -60)), .015, .0034, .5, (.4, .5))
    K(W((520, 216), (450, 190), (370, 160), (290, 130)), .018, .0036, .4, (.4, .5)); K(W((700, 260), (714, 170), (704, 80), (676, -20)), .026, .0060, .4, (.45, .4)); K(W((760, 240), (778, 150), (764, 60), (734, -40)), .028, .0055, .4, (.45, .4))
    K(W((112, 78), (180, 160), (262, 252), (350, 330)), .016, .0050, .3, (.3, .5))                                                    # where the crest rises off the face


def fields(V, N, G, Z):
    """Slack skin over the whole animal."""
    A, NA = fold_y(V, N); x, y, z = A.T; h = np.zeros(len(V)); u, v = skull_uv(A); fc = np.minimum.reduce([G[k] for k in SKULLISH]); off = S(.0, .05, fc); low = lambda k: np.minimum.reduce([G[q] for q in G if q.startswith(k)]); under = z < 2.62
    fl = lambda s, w, sd, **k: fold_lines(A, s, w, sd, **k); limb = S(.0, .08, np.minimum(G['hind'], G['fore']) + .03)
    s, up = axis_s(A, NECK); m = S(1.75, 2.05, x) * off * under; h += m * (S(.12, -.26, up) * .0098 * fl(s + .30 * up, .100, 21, warp=.7, rough=.7) + .0045 * S(.35, -.1, up) * fl(s - .15 * up, .048, 22, warp=.9, rough=.8))
    m = S(1.7, 1.95, x) * S(2.5, 2.2, x) * S(1.8, 1.4, z) * off * limb; h += .0065 * m * fl(z + .5 * x, .085, 23)
    m = S(1.55, 1.38, x) * S(.85, 1.15, x) * S(1.9, 1.5, z) * limb; h += .0075 * m * fl(x - .30 * z, .095, 24, rough=.6)
    m = S(1.25, .95, x) * S(.40, .60, x) * S(2.2, 1.75, z) * S(1.0, 1.15, z) * limb; h += .0080 * m * fl(x + .16 * z, .120, 25, rough=.8, sharp=.8)
    m = S(1.36, 1.18, z) * S(.35, .6, x) * S(1.75, 1.45, x) * limb; h += .0052 * m * fl(z + .12 * x, .070, 26, rough=.8)
    bot = np.interp(x, SP[::-1, 0], SP[::-1, 2]); m = S(-.35, -.65, x) * S(-4.4, -2, x); h += .0065 * m * S(.40, -.05, z - bot - .12) * fl(x - .25 * z, .090, 27, rough=.6) + .0024 * S(-.6, -1.2, x) * S(-4.6, -3, x) * fl(x + .2 * z, .055, 57, warp=.7, rough=.7)
    h += .0075 * noise(A, .28, 28, 2) * off * S(.5, 1.1, z) * S(-4, -2, x)
    m = S(.03, -.02, G['hind']) * S(1.0, 1.25, z) * S(2.2, 1.75, z); h += .0062 * m * fl(x * .92 + z * .32, .105, 29, rough=.75)
    m = S(.03, -.02, G['fore']) * S(1.05, 1.25, z) * S(2.1, 1.75, z); h += .0060 * m * fl(x * .85 - z * .45, .095, 30, rough=.75)
    toe, fin = low('htoe'), low('fin'); hl, fr = np.minimum(G['hind'], toe), np.minimum(G['fore'], fin); J = lambda *a: joint_folds(A, *a)
    h += J((.34, 1.16), (.45, -.9), (1, .2), .13, .042, .0080, 51, hl) + J((-.16, .46), (.1, -1), (1, .2), .11, .032, .0075, 52, hl) + J((.12, .14), (.8, -.6), (1, .4), .09, .030, .0055, 58, hl)
    h += J((1.72, 1.02), (.1, -1), (1, .3), .11, .034, .0072, 53, fr) + J((1.80, .42), (0, -1), (1, 0), .09, .026, .0058, 54, fr)
    h += .0036 * S(.020, -.004, np.minimum(toe, fin)) * S(-.2, .5, N[:, 2]) * fl(x, .028, 55, warp=.3, rough=.7)
    n_ = S(.03, .0, fc) * S(830, 740, u) * (1 - Z['cr']); r = np.hypot((u - EYE[0]) / 1.15, v - EYE[1]) * 1e-3 / ER; on = y > .05
    h += .0026 * n_ * S(1.05, 1.3, r) * S(3.2, 1.7, r) * on * fl(r * ER + .005 * noise(A, .04, 33), .0130, 31, warp=.25, rough=.75)
    h += .0036 * n_ * S(150, 230, u) * S(660, 560, u) * S(190, 90, v) * fl((u * .8 + v) * 1e-3, .038, 32, warp=.5, rough=.65) + .0020 * n_ * S(130, 200, u) * S(480, 380, u) * fl((u * .45 - v) * 1e-3, .028, 34, warp=.8)
    h += Z['cr'] * (.0026 * S(.20, .40, Z['ct']) * fl(Z['ct'] * 2.0, .060, 36, warp=.8, rough=.8) + .0030 * noise(A, .11, 37, 2))                                                # faint rings of skin round the crest
    return h * (1 - Z['bill']) * (1 - S(1.45, 1.15, r) * on)


def scale_size(A, G, Z):
    x, y, z = A.T; u, v = skull_uv(A); low = lambda k: np.minimum.reduce([G[q] for q in G if q.startswith(k)])
    top, bot = (np.interp(x, SP[::-1, 0], SP[::-1, k]) for k in (1, 2)); t = np.clip((z - bot) / (top - bot + 1e-6), 0, 1)
    s = np.interp(t, [0, .2, .5, .85, 1], [.026, .029, .035, .039, .034]) * np.interp(x, [-4.8, -3, -1.5, 0, 1.5, 2.4, 3.2], [.50, .72, .90, 1, 1, .86, .62])
    leg = S(.05, -.01, np.minimum.reduce([G['hind'], G['fore'], low('htoe'), low('fin')])) * S(1.45, .95, z); s = s * (1 - leg) + leg * np.interp(z, [0, .15, .4, .9], [.014, .017, .021, .027])
    fc = np.minimum.reduce([G[k] for k in SKULLISH]); hd = np.maximum(S(.07, .0, fc) * S(880, 760, u), Z['cr']); r = np.hypot(u - EYE[0], v - EYE[1]); return s * (1 - hd) + hd * np.interp(u, [60, 260, 560, 800], [.0120, .0160, .0210, .0240]) * np.interp(r, [44, 80, 140], [.6, .75, 1])


def sculpt(V, F, m, out, amp):
    f0 = V.copy(); b = Brush(V, F); strokes(b); face(b); G = dict(zip(m.gn, m.groups_at(V).T)); Z = zones(V, b.N, G); V = b.apply(); N = normals(V, F); V = V + N * fields(V, N, G, Z)[:, None]
    if amp:
        N = normals(V, F); A, NA = fold_y(V, N); x, y, z = A.T; u, v = skull_uv(A); size = scale_size(A, G, Z); line = mouth_lining(A, NA); fc = np.minimum.reduce([G[k] for k in SKULLISH]); hard = Z['bill']
        body = S(.05, .12, fc) * S(1.05, 1.35, z) * S(-3.6, -2.4, x) * S(2.7, 2.2, x); h, cell, bd, rnd = pack_scales(V, A, size, body * (hard < .1), (.12, .22), (1.35, 1.95), 1.35)
        hs = hard * (.0009 * noise(np.c_[A[:, 0], A[:, 1] * 2, A[:, 2] * .4], .012, 47, 2) + .0010 * fold_lines(A, v * 1e-3, .014, 45, warp=.3, rough=.5)); r = np.hypot((u - EYE[0]) / 1.15, v - EYE[1]) * 1e-3 / ER; lid = 1 - S(1.45, 1.05, r) * (y > .05)
        soft = (1 - hard) * (1 - line) * S(.10, .3, z) * S(.0, .06, fc) * S(-4.6, -3.4, x); fine = soft * (.0028 * fold_lines(A, x * .95 + z * .25, .045, 41, warp=.7, rough=.6) + .0022 * fold_lines(A, x * .75 - z * .62, .038, 42, warp=.7, rough=.8) + .0014 * fold_lines(A, z + .2 * x, .042, 43, warp=.8, rough=.9))
        h = amp * h * (1 - .30 * soft * S(0, -.0018, fine)) * (1 - hard) * (1 - line) * lid * (1 - .35 * Z['cr']) + hs + fine * lid + line * .0009 * np.sin(u / 2.6) * S(-.2, -.8, NA[:, 2])
        c = lambda q: np.asarray(q, 'f4'); np.savez(f'{out}/cells.npz', cell=cell.astype('i4'), bd=c(np.where(hard > .5, 1, bd)), rnd=c(rnd), line=c(line), base=c(f0), N=c(N), **{'z_' + k: c(q) for k, q in Z.items()}); V = V + N * h[:, None]
    return V
