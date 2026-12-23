"""Folds, wrinkles, scales, plate and spike surfaces for the Stegosaurus. Coordinates are world x, z seen from the side.
Skin follows the flank impression from Wyoming: small packed scales with scattered larger ones; the throat carries the armour of small bony lumps found with the first skeletons."""
import numpy as np
from skin import *
from sdf import normals
from bits import fold_lines, axis_s
from quad import fold_y, joint_folds, pack_scales
from head import *
from body import SP, SPIKES
import plates

S = smoothstep
NECK = np.array([[2.95, 1.31], [2.7, 1.32], [2.4, 1.31], [2.1, 1.27], [1.8, 1.27], [1.5, 1.32]])
BIG = plates.SIZE


def zones(V, N, G):
    """What each point is made of. Only the plates look at the true side; everything else is the same on both."""
    A, NA = fold_y(V, N); u, v = skull_uv(A); x, y, z = A.T; Z = {}; d, w = plates.dist(V); k = w >= 0; i = np.where(k, w, 0)
    t = np.where(k, (z - plates.ROOT[i, 1]) / BIG[i], 0); Z['pid'] = np.where(k, w, -1).astype(float); Z['pt'] = t                  # 0 at the back, 1 at the tip
    Z['plate'] = S(.012, .001, d) * S(.03, .12, t + .035 * noise(V, .06, 90, 2)) * k
    e = np.zeros(len(V))
    for q in range(plates.N): j = np.where((w == q) & (d < .05))[0]; e[j] = plates.inside(q, V[j, 0], V[j, 2])
    Z['pe'] = e                                                                                                                  # metres in from the plate's edge
    Z['pa'] = np.where(k, np.arctan2(x - plates.ROOT[i, 0], z - plates.ROOT[i, 1] + .45 * BIG[i]), 0)                               # fans out from below the root
    s = np.zeros(len(V)); o = np.full(len(V), 9.); Z['sk'] = np.zeros(len(V))
    for i_, (a, b, r) in enumerate(SPIKES): a, b = np.array(a), np.array(b); L = b - a; q = (A - a) @ L / (L @ L); D = np.linalg.norm(A - a - q[:, None] * L, axis=1); m = (D < o) & (q > -.05); s[m] = q[m]; o[m] = D[m]; Z['sk'][m] = i_
    Z['sa'] = s; Z['spike'] = S(.012, .0, G['spike']) * S(.10, .17, s + .02 * noise(A, .03, 91, 2)) * (x < -2.9)
    jaw = G['jaw'] < G['skull']; sj, hj = H_.sh(u, v, GAPE); wob = 5 * noise(A, .02, 92, 2)
    Z['beak'] = np.maximum(S(4, -4, u - np.interp(v, [-10, 20, 50, 75], [92, 66, 42, 28]) + wob) * ~jaw, S(-4, 4, sj - np.interp(hj, [-80, -30, 15], [318, 300, 282]) + wob) * jaw) * (np.minimum(G['skull'], G['jaw']) < .03)
    Z['jaw'] = jaw * S(480, 420, u); return Z


def strokes(b):
    r = np.random.default_rng(2); K = b.stroke
    for i in range(7):                                                                  # ribs, faint
        x = .98 - i * .115 + r.uniform(-.015, .015); L = .62 + r.uniform(-.06, .06); top = 1.72 + r.uniform(-.03, .03)
        K([(x, top), (x - .035, top - L * .45), (x - .03, top - L * .8), (x, top - L)], .040, -.0045 * r.uniform(.4, 1.1), taper=(.45, .5), shape='ridge')
    # flank before the thigh, thigh, rump and tail
    K([(.46, 1.62), (.545, 1.38), (.575, 1.14), (.55, .92)], .042, .010, .4, (.5, .35)); K([(.56, 1.50), (.65, 1.30), (.68, 1.10), (.64, .90)], .032, .006, .4, (.5, .4)); K([(.67, 1.36), (.75, 1.18), (.765, 1.02), (.73, .86)], .028, .004, .4, (.5, .5))
    K([(-.40, 1.52), (-.38, 1.36), (-.33, 1.20), (-.27, 1.06)], .036, .011, .4, (.55, .3)); K([(.13, 1.62), (.23, 1.38), (.30, 1.16), (.33, .98)], .040, .008, .4, (.45, .3)); K([(-.14, 1.52), (-.07, 1.30), (.04, 1.09), (.13, .92)], .040, .009, .4, (.45, .3))
    K([(-.45, 1.46), (-.9, 1.45), (-1.4, 1.42), (-2.0, 1.40)], .045, .003, .3, (.5, .5))
    # shoulder: blade edge, back of the upper arm, chest
    K([(.97, 1.74), (1.05, 1.52), (1.07, 1.32), (1.02, 1.12)], .036, .009, .4, (.45, .25)); K([(.93, 1.36), (.96, 1.17), (.98, 1.00), (1.01, .85)], .030, .009, .6, (.5, .25)); K([(.84, 1.30), (.86, 1.13), (.89, .97), (.93, .84)], .026, .006, .6, (.5, .3))
    K([(1.36, 1.56), (1.44, 1.36), (1.40, 1.15), (1.32, .97)], .038, .007, .4, (.45, .35)); K([(1.62, 1.42), (1.70, 1.27), (1.68, 1.12), (1.58, 1.0)], .032, .007, .4, (.45, .4)); K([(1.80, 1.42), (1.88, 1.28), (1.87, 1.16), (1.79, 1.07)], .028, .005, .4, (.45, .4))
    K([(1.36, .73), (1.30, .58), (1.28, .44), (1.29, .32)], .024, .004, .2, (.4, .45), rag=.2); K([(.27, .74), (.18, .60), (.10, .46), (.03, .34)], .028, .005, .2, (.4, .45), rag=.2)


def face(b):
    W = lambda *p: [tuple(sk2w(np.array((u, 0, v), float) * 1e-3)[0][[0, 2]]) for u, v in p]; J = lambda *p: [tuple(jw2w(np.array((s_, 0, h_), float) * 1e-3, GAPE)[0][[0, 2]]) for s_, h_ in p]; K = b.stroke
    K(W((92, 2), (130, 4), (180, 4), (240, 4), (300, 8)), .0055, .0030, .6, (.05, .5)); K(W((120, 14), (170, 18), (230, 20), (290, 24)), .007, .0014, .5, (.4, .5)); K(J((250, -28), (190, -36), (130, -44), (70, -50)), .008, .0020, .5, (.4, .5))
    K(W((285, 34), (325, 18), (365, -4), (380, -40)), .009, .0030, .5, (.4, .4)); K(W((285, 58), (230, 50), (170, 42), (120, 36)), .008, .0016, .4, (.4, .5)); K(W((425, 90), (432, 40), (428, -20), (410, -70)), .014, .0040, .4, (.45, .4))


def fields(V, N, G, Z):
    """Slack skin over the whole animal."""
    A, NA = fold_y(V, N); x, y, z = A.T; h = np.zeros(len(V)); u, v = skull_uv(A); fc = np.minimum.reduce([G[k] for k in SKULLISH]); off = S(.0, .04, fc); low = lambda k: np.minimum.reduce([G[q] for q in G if q.startswith(k)])
    hard = np.maximum.reduce([Z[k] for k in ('plate', 'spike', 'beak')]); fl = lambda s, w, sd, **k: fold_lines(A, s, w, sd, **k); limb = S(.0, .06, np.minimum(G['hind'], G['fore']) + .02)
    s, up = axis_s(A, NECK); m = S(1.55, 1.80, x) * off; h += .0085 * m * S(.22, -.10, up) * fl(s + .30 * up, .085, 21, warp=.7, rough=.7) + .0040 * m * S(.28, .0, up) * fl(s - .15 * up, .040, 22, warp=.9, rough=.8)      # neck collars
    m = S(1.35, 1.55, x) * S(2.0, 1.75, x) * S(1.32, 1.05, z) * off * limb; h += .0045 * m * fl(z + .5 * x, .070, 23)
    m = S(1.12, .98, x) * S(.62, .82, x) * S(1.5, 1.25, z) * limb; h += .0065 * m * fl(x - .30 * z, .080, 24, rough=.6)
    m = S(.92, .66, x) * S(.32, .50, x) * S(1.75, 1.45, z) * S(.72, .86, z) * limb; h += .0065 * m * fl(x + .16 * z, .105, 25, rough=.8, sharp=.8)
    m = S(1.2, 1.0, z) * S(.2, .42, x) * S(1.3, 1.1, x) * limb; h += .0042 * m * fl(z + .12 * x, .060, 26, rough=.8)
    m = S(-.28, -.44, x) * S(-2.2, -1.1, x) * (1 - hard); h += .0060 * m * S(.30, -.05, z - np.interp(x, SP[::-1, 0], SP[::-1, 2]) - .15) * fl(x - .25 * z, .078, 27, rough=.6)
    h += .0060 * noise(A, .21, 28, 2) * off * S(.3, .7, z) * S(-2.6, -1.4, x)
    m = S(.02, -.015, G['hind']) * S(.85, 1.05, z) * S(1.7, 1.4, z); h += .0055 * m * fl(x * .92 + z * .32, .090, 29, rough=.75)
    m = S(.02, -.015, G['fore']) * S(.80, .96, z) * S(1.65, 1.4, z); h += .0055 * m * fl(x * .85 - z * .45, .080, 30, rough=.75)
    toe, fin = low('htoe'), low('fin'); hl, fr = np.minimum(G['hind'], toe), np.minimum(G['fore'], fin); J = lambda *a: joint_folds(A, *a)
    h += J((.19, .78), (.35, -.94), (1, .2), .115, .036, .0072, 51, hl) + J((.05, .25), (.05, -1), (1, .2), .09, .026, .0060, 52, hl) + J((.05, .52), (.3, -.95), (-1, 0), .13, .042, .0032, 58, hl)
    h += J((1.17, .64), (.1, -1), (1, .3), .10, .030, .0065, 53, fr) + J((1.26, .20), (0, -1), (1, 0), .075, .021, .0050, 54, fr) + J((1.22, .42), (.1, -1), (1, 0), .11, .035, .0030, 59, fr)
    h += .0028 * S(.014, -.003, np.minimum(toe, fin)) * S(-.2, .5, N[:, 2]) * fl(x, .023, 55, warp=.3, rough=.7)
    n_ = S(.02, .0, fc) * S(500, 450, u); r = np.hypot((u - EYE[0]) / 1.15, v - EYE[1]) * 1e-3 / ER
    h += .0014 * n_ * S(1.05, 1.3, r) * S(3.2, 1.7, r) * (y > .04) * fl(r * ER + .003 * noise(A, .025, 33), .0085, 31, warp=.25, rough=.75)
    h += .0020 * n_ * S(100, 160, u) * S(360, 300, u) * S(40, 5, v) * fl((u * .8 + v) * 1e-3, .019, 32, warp=.5, rough=.65) + .0012 * n_ * S(90, 150, u) * S(300, 250, u) * S(30, 50, v) * fl((u * .45 + v) * 1e-3, .014, 34, warp=.8)
    h *= 1 - hard; h *= 1 - S(1.45, 1.15, r) * (y > .04)
    # plates: swellings that run from root to tip, so light catches them unevenly
    f = Z['plate']; return h + f * .0045 * noise(np.c_[Z['pa'] * .5, Z['pid'] * .7, Z['pt'] * .22], .10, 37, 2) * S(0, .05, Z['pe'])


def scale_size(A, G, Z):
    x, y, z = A.T; u, v = skull_uv(A); low = lambda k: np.minimum.reduce([G[q] for q in G if q.startswith(k)])
    top, bot = (np.interp(x, SP[::-1, 0], SP[::-1, k]) for k in (1, 2)); t = np.clip((z - bot) / (top - bot + 1e-6), 0, 1)
    s = np.interp(t, [0, .2, .5, .85, 1], [.028, .031, .040, .044, .040]) * np.interp(x, [-3.2, -2.4, -1.2, 0, 1.2, 1.9, 2.8], [.40, .55, .85, 1, 1, .72, .55])
    leg = S(.035, -.007, np.minimum.reduce([G['hind'], G['fore'], low('htoe'), low('fin')])) * S(1.2, .7, z); s = s * (1 - leg) + leg * np.interp(z, [0, .10, .28, .7], [.013, .018, .024, .030])
    fc = np.minimum.reduce([G[k] for k in SKULLISH]); hd = S(.05, .0, fc) * S(540, 470, u); r = np.hypot(u - EYE[0], v - EYE[1])
    return s * (1 - hd) + hd * np.interp(u, [60, 200, 400, 500], [.0085, .0105, .014, .018]) * np.interp(r, [20, 50, 110], [.55, .70, 1])


def sculpt(V, F, m, out, amp):
    f0 = V.copy(); b = Brush(V, F); strokes(b); face(b); G = dict(zip(m.gn, m.groups_at(V).T)); Z = zones(V, b.N, G); hard = np.maximum.reduce([Z[k] for k in ('plate', 'spike', 'beak')])
    b.h *= 1 - np.maximum(hard, S(.03, .0, G['plate'])); V = b.apply(); N = normals(V, F); V = V + N * fields(V, N, G, Z)[:, None]
    if amp:
        N = normals(V, F); A, NA = fold_y(V, N); x, y, z = A.T; u, v = skull_uv(A); size = scale_size(A, G, Z); line = mouth_lining(A, NA); fc = np.minimum.reduce([G[k] for k in SKULLISH])
        throat = S(1.72, 1.95, x) * S(2.92, 2.78, x) * S(.36, .20, (z - np.interp(x, SP[::-1, 0], SP[::-1, 2])) / .32) * S(.0, .02, fc)                                    # bony lumps under the neck
        body = np.maximum(S(.03, .09, fc) * S(.95, 1.25, z) * S(-2.0, -1.2, x) * S(1.9, 1.7, x), throat) * (G['plate'] > .02)
        # scales first with room for flank studs, then the closer throat armour on top
        h, cell, bd, rnd = pack_scales(V, A, size, body * (throat < .5), (.15, .17)); ht, ct, bt, rt = pack_scales(V, A, np.where((x > 1.6) & (x < 3.05) & (fc > -.02), .019, .20), throat, (.034, .010), (1.5, 1.9), 1.5, 6)
        q = throat > .5; h, cell, bd, rnd = np.where(q, ht, h * (1 - throat)), np.where(q, ct + cell.max() + 1, cell), np.where(q, bt, bd), np.where(q, rt, rnd)
        # plates: fine upright growth streaks, a few branching vessel tracks, and steps along the edge where the horn grew
        f, pa, pt, pe, pid = (Z[k] for k in ('plate', 'pa', 'pt', 'pe', 'pid')); P3 = np.c_[pa * 1.0, pid * 3.1, pt * .16]
        st = noise(P3, .030, 46, 2); ves = np.abs(np.sin(np.pi * (pa * 4.2 + .55 * noise(np.c_[pa, pid * 3.1, pt * .8], .33, 38, 2) + pid * .37))); step = np.abs(np.sin(np.pi * (pe + .006 * noise(V, .05, 39, 2)) / .034)) ** .5
        hp = f * (.0018 * st * S(.05, .3, pt) - .0030 * S(.26, .03, ves) * S(.02, .15, pt) * S(.012, .05, pe) + .0014 * (step - .7) * S(.12, .02, pe) + .0014 * noise(V, .03, 40, 2))
        sa = Z['sa']; hs = Z['spike'] * (.0012 * fold_lines(A, sa * .72, .020, 45, warp=.25, rough=.5) * S(.6, .2, sa) + .0010 * noise(np.c_[A[:, 1] * .15, A[:, 2] * 1.0, A[:, 0] * .4], .010, 47, 2))
        hb = Z['beak'] * (.0007 * fold_lines(A, np.hypot(u - 130, v - 20) * 1e-3, .011, 50, warp=.35, rough=.6) + .0005 * noise(A, .009, 56, 2)); r = np.hypot((u - EYE[0]) / 1.15, v - EYE[1]) * 1e-3 / ER; lid = 1 - S(1.45, 1.05, r) * (y > .04)
        soft = (1 - hard) * (1 - line) * S(.07, .25, z) * S(.0, .035, fc) * (1 - throat); fine = soft * (.0022 * fold_lines(A, x * .95 + z * .25, .036, 41, warp=.7, rough=.6) + .0017 * fold_lines(A, x * .75 - z * .62, .031, 42, warp=.7, rough=.8) + .0011 * fold_lines(A, z + .2 * x, .035, 43, warp=.8, rough=.9))
        h = amp * h * (1 - .30 * soft * S(0, -.0013, fine)) * (1 - hard) * (1 - line) * lid + hp + hs + hb + fine * lid + line * .0006 * np.sin(u / 1.4) * S(-.2, -.8, NA[:, 2])
        c = lambda q: np.asarray(q, 'f4'); np.savez(f'{out}/cells.npz', cell=cell.astype('i4'), bd=c(np.where(hard > .5, 1, bd)), rnd=c(rnd), line=c(line), throat=c(throat), ves=c(ves), st=c(st), base=c(f0), N=c(N), **{'z_' + k: c(q) for k, q in Z.items()})
        V = V + N * h[:, None]
    return V
