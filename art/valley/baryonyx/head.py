"""Baryonyx head, built level in its own frame then pitched into place.
Skull frame: u = distance back from the snout tip, v = up, y = out to the side. Jaw frame: s = forward from the hinge, h = up."""
import numpy as np
from sdf import loft

HIP = 3.727          # snout tip to hip joint, measured along the ground
TIP_Z = 2.132        # height of the snout tip
PITCH = np.radians(17.0)
HINGE = (0.972, -0.119)
CLOSED = 3.4         # jaw angle (deg) when shut

c, s = np.cos(PITCH), np.sin(PITCH)
SK = np.array([[-c, s, HIP * c - TIP_Z * s], [s, c, -HIP * s - TIP_Z * c]])  # world (X,Z,1) -> (u,v)
SKi = np.linalg.inv(np.vstack([SK, [0, 0, 1]]))[:2]


def jaw_rot(gape):
    a = np.radians(CLOSED - gape)
    J = np.array([[-np.cos(a), np.sin(a), 0], [np.sin(a), np.cos(a), 0]])
    J[:, 2] = -J[:, :2] @ HINGE
    return J


def sk2w(p):
    """(u, y, v, radii...) -> world (x, y, z, radii...)"""
    p = np.atleast_2d(np.asarray(p, float)).copy()
    q = SKi @ np.vstack([p[:, 0], p[:, 2], np.ones(len(p))])
    p[:, 0], p[:, 2] = q
    return p


def jw2w(p, gape):
    p = np.atleast_2d(np.asarray(p, float)).copy()
    J = np.linalg.inv(np.vstack([jaw_rot(gape), [0, 0, 1]]))[:2]
    q = J @ np.vstack([p[:, 0], p[:, 2], np.ones(len(p))])
    p[:, 0], p[:, 2] = q
    return sk2w(p)


mm = 1e-3
# u:      top, lip, half-width, palate height above lip
UP = np.array([
 [0,      -4, -26,   9,   4], [4,    12, -40,  25,   8], [15,   29, -48,  41,  16], [45,  46, -48,  56,  24],
 [80,     51, -39,  58,  26], [112,  52, -32,  54,  24], [138,  53, -44,  49,  28], [175, 54, -76,  47,  40],
 [225,    55, -93,  50,  48], [290,  57, -91,  54,  50], [370,  63, -77,  58,  46], [460, 72, -66,  66,  42],
 [560,    88, -64,  82,  42], [650, 104, -70,  99,  44], [720, 117, -80, 113,  48], [780,122, -92, 125,  52],
 [840,   123, -104, 134,  56], [900, 119, -116, 138, 60], [950, 108, -122, 132, 62]])
# cross-section landmark fractions (width fraction, height fraction) at a few stations, four points top -> lip
SHAPE = {
 0:   [(.55, .90), (.90, .66), (1.0, .36), (.97, .12)],
 80:  [(.58, .955), (.90, .76), (1.0, .44), (.98, .14)],
 140: [(.56, .95), (.88, .74), (.98, .44), (1.0, .14)],
 230: [(.42, .95), (.76, .76), (.92, .46), (1.0, .15)],
 370: [(.42, .935), (.74, .745), (.92, .45), (1.0, .14)],
 560: [(.40, .945), (.70, .775), (.86, .48), (1.0, .17)],
 700: [(.38, .985), (.62, .86), (.74, .56), (1.0, .19)],
 790: [(.44, .985), (.72, .88), (.78, .60), (1.0, .22)],
 860: [(.44, .97), (.72, .84), (.88, .58), (1.0, .24)],
 950: [(.42, .95), (.74, .80), (.94, .52), (1.0, .22)]}
# s: top edge, lower edge, half-width, depth of mouth floor
LO = np.array([
 [948, -64, -74, 6, 2], [943, -48, -92, 22, 5], [928, -33, -109, 36, 10], [885, -20, -122, 48, 15],
 [835, -14, -125, 46, 18], [765, -9, -120, 38, 20], [680, 1, -108, 38, 24], [580, 12, -99, 43, 28],
 [460, 26, -102, 56, 34], [330, 44, -118, 79, 44], [220, 50, -128, 104, 52], [120, 40, -122, 122, 50],
 [40, 12, -100, 126, 30], [-20, -4, -70, 112, 20]])


def _interp(tab, x):
    from scipy.interpolate import PchipInterpolator
    k = sorted(tab)
    return PchipInterpolator(k, np.array([tab[i] for i in k], float))(np.clip(x, k[0], k[-1]))


def upper(h):
    S = []
    for u, top, lip, w, pal in UP:
        f = _interp(SHAPE, u)
        H = top - lip
        S.append([(0, top)] + [(a * w, lip + b * H) for a, b in f] +
                 [(w * .93, lip - 1), (w * .80, lip + 3), (w * .66, lip + pal * .55), (w * .36, lip + pal * .95), (0, lip + pal)])
    return loft(UP[:, 0] * mm, np.array(S) * mm, h)


def lower(h):
    S = []
    for s_, top, bot, w, fl in LO[::-1]:
        H = top - bot
        S.append([(0, top - fl), (w * .38, top - fl * .95), (w * .64, top - fl * .5), (w * .78, top - 3), (w * .90, top + 1),
                  (w * .99, top - H * .16), (w * 1.0, top - H * .45), (w * .88, bot + H * .20), (w * .50, bot + H * .03), (0, bot)])
    return loft(LO[::-1, 0] * mm, np.array(S) * mm, h)


def surf_y(m, u, v):
    """Side surface position at (u, v) in millimetres of the current model."""
    y = np.arange(.0, .2, .001)
    P = np.array([sk2w([u * mm, q, v * mm])[0] for q in y])
    f = m.at(P)
    i = np.where(f < 0)[0]
    return y[i.max()] if len(i) else .05


EYE = (812, 50)
ER = .0275


def add_head(m, gape=11.0, h=0.0025):
    W = lambda *p: sk2w(np.array(p, float) * mm)
    J = lambda *p: jw2w(np.array(p, float) * mm, gape)
    out = (0, 1, 0)
    F = (c, 0, -s)            # forward along the skull in world space
    U = (s, 0, c)             # up across the skull
    # --- skull
    m.group('skull', .13)
    m.vol('skull', upper(h), rot=SK)
    # brow: low bump before the eye, running back over it
    m.tube('skull', W((700, 50, 92, 3, 3), (738, 66, 97, 11, 9), (765, 77, 97, 17, 13), (795, 93, 85, 17, 12), (835, 98, 78, 15, 11), (880, 88, 70, 12, 9), (920, 66, 62, 5, 5)), .02, wide=out)
    # cheek ridge under the eye to the jaw corner
    m.tube('skull', W((560, 56, -26, 5, 5), (640, 76, -30, 12, 8), (720, 98, -38, 18, 11), (820, 120, -54, 23, 13), (900, 130, -78, 26, 14), (950, 118, -98, 20, 12)), .035, wide=U)
    # rounded bony shoulder along the snout, above the front hollow
    m.tube('skull', W((540, 42, 62, 3, 3), (600, 49, 74, 9, 7), (660, 55, 84, 15, 11), (735, 61, 95, 14, 10)), .06, wide=out)
    # tooth-bearing bone swells the side of the snout, so it is never one flat plane
    m.tube('skull', W((165, 30, -30, 8, 5), (230, 40, -44, 24, 11), (320, 43, -34, 30, 12), (430, 49, -22, 26, 11), (540, 60, -20, 20, 9), (640, 74, -24, 10, 6)), .05, wide=U)
    m.tube('skull', W((300, 30, 18, 6, 5), (400, 35, 26, 15, 8), (500, 42, 38, 17, 8), (590, 50, 52, 12, 7), (660, 58, 64, 5, 4)), .05, wide=U)
    # soft pad under the eye
    m.tube('skull', W((752, 80, 30, 6, 4), (785, 92, 22, 17, 10), (815, 97, 18, 18, 11), (845, 100, 22, 17, 10), (876, 98, 34, 6, 5)), .035, wide=U)
    # midline crest: thin triangle just ahead of the eyes
    m.tube('skull', W((610, 0, 84, 5, 6), (680, 0, 104, 14, 7.5), (735, 0, 122, 27, 8), (768, 0, 131, 33, 8), (792, 0, 124, 27, 8), (825, 0, 110, 14, 7)), .018, wide=U)
    # hollows: front-of-eye opening and behind-eye opening read faintly through skin
    m.tube('skull', W((560, 100, 12, 8, 6), (620, 109, 22, 17, 12), (680, 116, 34, 22, 14), (730, 123, 44, 16, 12)), .05, 1, wide=U)
    # nostril mound
    m.tube('skull', W((190, 34, 2, 10, 7), (225, 37, 13, 15, 10), (275, 36, 22, 8, 6)), .02, wide=U)
    # --- jaw
    m.group('jaw', .0)
    m.vol('jaw', lower(h), rot=jaw_rot(gape) @ np.vstack([SK, [0, 0, 1]]))
    m.tube('jaw', J((500, 40, -28, 5, 5), (400, 58, -34, 13, 9), (280, 84, -46, 20, 11), (160, 110, -56, 26, 13), (60, 112, -52, 18, 10)), .04, wide=U)
    # --- cheek: jaw-closing muscle, hinge and the web of skin at the mouth corner
    m.group('cheek', .11)
    a = W((900, 74, 44, 56, 30)); b = W((915, 98, -34, 64, 38)); d = J((85, 92, -8, 68, 36)); e = J((120, 74, -74, 58, 34))
    m.tube('cheek', np.vstack([a, b, d, e]), .0, wide=F)
    a = W((905, 0, 20, 80, 90)); d = J((60, 0, -50, 80, 90))
    m.tube('cheek', np.vstack([a, d]), .05, wide=F)
    m.tube('cheek', np.vstack([W((930, 78, 20, 60, 34)), W((985, 74, -20, 85, 44)), W((1060, 60, -30, 80, 44))]), .06, wide=U)
    # --- mouth hollow behind the tooth rows
    m.group('mouth', .012, 1)
    A = lambda u, sj, r1, r2: np.r_[((sk2w([u * mm, 0, np.interp(u, UP[:, 0], UP[:, 2] + UP[:, 4] * .8) * mm])[0] + jw2w([sj * mm, 0, 0], gape)[0]) / 2)[:3], r1 * mm, r2 * mm]
    m.tube('mouth', [A(660, 315, 50, 30), A(720, 255, 66, 36), A(790, 190, 74, 36), A(860, 115, 64, 28), A(910, 70, 36, 18), A(940, 45, 16, 9)], .0, wide=out)
    # --- eye: socket carved, then lids wrapped round the ball
    yc = surf_y(m, *EYE) - .70 * ER
    m.eye = sk2w([EYE[0] * mm, yc, EYE[1] * mm])[0]
    m.group('socket', .008, 1)
    e = np.array([EYE[0] * mm, yc, EYE[1] * mm])
    m.tube('socket', sk2w([[e[0], yc - .01, e[2], ER * .94, ER * .70], [e[0], yc + .05, e[2], ER * .96, ER * .74]]), 0, wide=F)
    m.group('lids', .006)
    for up_, tilt in ((1, .64), (-1, .50)):
        for k, (r, off) in enumerate(((.0042, 0), (.0075, .55))):   # rim, then two fuller folds outside it
            L = []
            for t in np.linspace(0, np.pi, 11):
                a, q = np.cos(t) * (1.02 + .16 * k), np.sin(t) * (tilt + (.26 if up_ > 0 else .30) * k) * up_
                q += -.10 * np.cos(t) * (1 if up_ > 0 else 1)          # inner corner sits a little lower
                R = 1.10 - .06 * k
                o = max(np.sqrt(max(R ** 2 - min(a * a + q * q, R ** 2 * .93), .0)), ((0, .57) if up_ > 0 else (0, .50))[k])
                L.append([e[0] - a * ER, yc + o * ER - (.002 if up_ > 0 else .001) * k - .003 * (abs(np.cos(t)) > .95), e[2] + q * ER, r * ((.65 + .35 * np.sin(t)) if k == 0 else (.12 + .88 * np.sin(t)))])
            m.tube('lids', sk2w(L), .006, n=30)
    m.group('nostril', .006, 1)
    ys = [surf_y(m, 205, 8) / mm, surf_y(m, 228, 15) / mm, surf_y(m, 252, 20) / mm]
    m.tube('nostril', W((198, ys[0] - 3, 4, 6, 5), (212, ys[0] - 5, 10, 10, 8), (232, ys[1] - 3, 16, 7.5, 6), (258, ys[2] + 1, 21, 3, 3)), 0, wide=U)
    m.group('ear', .008, 1)
    y = surf_y(m, 962, 20) / mm
    m.tube('ear', W((957, y + 3, 30, 5, 4), (962, y + 2, 17, 7, 5)), 0, wide=F)


def cone(root, tip, bend, r, n=12, k=9):
    """Slim curved cone tooth: root/tip world points, bend offset at mid length."""
    t = np.linspace(0, 1, k)[:, None]
    P = root * (1 - t) ** 2 + 2 * (root * .5 + tip * .5 + bend) * t * (1 - t) + tip * t ** 2
    T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]
    a = np.cross(T, [0.13, 1, .21]); a /= np.linalg.norm(a, axis=1)[:, None]; b = np.cross(T, a)
    rr = r * np.sqrt(np.clip(1 - t[:, 0] ** 1.7, 0.004, 1))
    th = np.arange(n) / n * 2 * np.pi
    V = (P[:, None] + rr[:, None, None] * (np.cos(th)[None, :, None] * a[:, None] + np.sin(th)[None, :, None] * b[:, None])).reshape(-1, 3)
    i = np.arange((k - 1) * n); j = (i // n) * n + (i + 1) % n
    F = np.vstack([np.c_[i, j, i + n], np.c_[j, j + n, i + n]])
    return V, F


def join(parts):
    V, F, o = [], [], 0
    for v, f in parts:
        V.append(v); F.append(f + o); o += len(v)
    return np.vstack(V), np.vstack(F)


GUMS = []  # where each tooth leaves the gum, filled by teeth()


def teeth(gape):
    GUMS.clear()
    rng = np.random.default_rng(3)
    P = []
    f = lambda tab, x, i: np.interp(x, tab[:, 0], tab[:, i])
    # (position, visible length, radius)
    up = [(12, 24, 4.6), (27, 38, 6.2), (45, 44, 6.6), (62, 40, 6.2), (79, 30, 5.2), (94, 20, 4.2), (108, 15, 3.6)]
    u = 152.0
    while u < 740:
        L = np.interp(u, [150, 185, 225, 270, 330, 420, 560, 740], [14, 27, 40, 38, 29, 21, 14, 7])
        up.append((u, L, 2.6 + L * .088)); u += 15 + L * .40
    for i, (u, L, r) in enumerate(up):
        L *= (rng.choice([1, 1, 1, .55]) if i > 6 else 1) * rng.uniform(.84, 1.10); w = f(UP, u, 3) * (.84 if u < 130 else .85)
        if u < 40: w = np.interp(u, [0, 12, 27, 40], [4, 24, 42, 49])
        v = f(UP, u, 2); ou = .16 if u < 130 else .10
        fw = np.interp(u, [0, 60, 130, 300], [.22, .05, -.05, -.10])
        a = np.array([u, w, v + 12]) * mm; b = np.array([u - fw * L * 1.0, w + ou * L, v - L]) * mm
        bend = np.array([-.10 * L, .06 * L, 0]) * mm
        A, Bp = sk2w(a)[0], sk2w(b)[0]
        P.append(cone(A, Bp, sk2w(a + bend)[0] - A, r * mm)); GUMS.append([*sk2w(np.array([u, f(UP, u, 3) * .92, v]) * mm)[0], r * mm])
    lo = [(936, 22, 4.2), (922, 34, 5.4), (906, 36, 5.4), (888, 28, 4.8)]
    s_ = 872.0
    while s_ > 250:
        L = np.interp(s_, [250, 420, 600, 760, 872], [6, 11, 15, 18, 20]); lo.append((s_, L, 2.2 + L * .09)); s_ -= 17.5 + L * .34
    for s_, L, r in lo:
        L *= (rng.choice([1, 1, 1, .55]) if s_ < 880 else 1) * rng.uniform(.82, 1.12); w = np.interp(s_, LO[::-1, 0], LO[::-1, 3]) * .84; t = np.interp(s_, LO[::-1, 0], LO[::-1, 1])
        if s_ > 900: w = np.interp(s_, [900, 922, 936, 948], [40, 31, 18, 4])
        fw = np.interp(s_, [600, 880, 940], [-.08, .1, .42])
        a = np.array([s_, w, t - 10]) * mm; b = np.array([s_ + fw * L, w + .10 * L, t + L]) * mm
        A, Bp = jw2w(a, gape)[0], jw2w(b, gape)[0]
        GUMS.append([*jw2w(np.array([s_, w / .84 * .93, t]) * mm, gape)[0], r * mm])
        P.append(cone(A, Bp, jw2w(a + np.array([.12 * L, .06 * L, 0]) * mm, gape)[0] - A, r * mm))
    V, F = join(P)
    return join([(V, F), (V * [1, -1, 1], F[:, ::-1])])


def tongue(gape, low=False):
    m = __import__('sdf').Model()
    m.group('t')
    fl = lambda s_: np.interp(s_, LO[::-1, 0], (LO[:, 1] - LO[:, 4])[::-1])
    J = lambda *p: jw2w(np.array(p, float) * mm, gape)
    m.tube('t', J(*[(s_, 0, fl(s_) + up_, w, th) for s_, up_, w, th in ((90, 6, 50, 22), (200, 12, 50, 22), (330, 18, 38, 19), (460, 20, 27, 15), (570, 22, 21, 11), (650, 25, 16, 8), (690, 28, 9, 5))]), 0, wide=(0, 1, 0), n=40)
    m.group('groove', .01, 1)
    m.tube('groove', J(*[(s_, 0, fl(s_) + up_, 3, 3) for s_, up_ in ((250, 42), (330, 38), (460, 36), (570, 34), (660, 34))]), 0)
    b = m.tubes[0][:, :3]
    if low:                                     # a few plain rings for the game file
        T = m.tubes[0][np.r_[0, np.linspace(0, len(b) - 1, 11).astype(int), len(b) - 1]]; k, n = len(T), 10; th = np.arange(n) / n * 2 * np.pi
        r = np.r_[.02, np.ones(k - 2), .02][:, None]; c_ = T[:, :3].copy(); c_[0] -= (c_[2] - c_[1]) * .3; c_[-1] += (c_[-2] - c_[-3]) * .25
        V = (c_[:, None] + (r * T[:, 3:4] * np.cos(th))[..., None] * T[:, None, 5:8] + (r * T[:, 4:5] * np.sin(th))[..., None] * T[:, None, 8:11]).reshape(-1, 3)
        i = np.arange((k - 1) * n); j = (i // n) * n + (i + 1) % n; F = np.vstack([np.c_[i, j, i + n], np.c_[j, j + n, i + n]])
        vol = (V[F[:, 0]] * np.cross(V[F[:, 1]] - V.mean(0), V[F[:, 2]] - V.mean(0))).sum(1).sum() - (V.mean(0) * np.cross(V[F[:, 1]] - V.mean(0), V[F[:, 2]] - V.mean(0))).sum()
        return V, F if vol > 0 else F[:, ::-1]
    V, F = m.mesh(b.min(0) - .07, b.max(0) + .07, .003)
    return V, F


def eyeball(ctr, r=ER):
    k, n = 90, 120
    ph = np.linspace(.001, np.pi - .001, k); th = np.arange(n) / n * 2 * np.pi
    V = np.stack([(np.sin(ph)[:, None] * np.cos(th)), np.repeat(np.cos(ph)[:, None], n, 1), np.sin(ph)[:, None] * np.sin(th)], -1).reshape(-1, 3)
    i = np.arange((k - 1) * n); j = (i // n) * n + (i + 1) % n
    F = np.vstack([np.c_[i, i + n, j], np.c_[j, i + n, j + n]])
    # gentle corneal bulge
    b = np.clip((V[:, 1] - .80) / .20, 0, 1); V = V * (1 + .05 * b[:, None])
    A = V * r + ctr
    return join([(A, F[:, ::-1]), (A * [1, -1, 1], F)])


def mouth_lining(P, N, gape):
    """1 on palate, gums and jaw floor, 0 on outside skin. P, N folded to +y."""
    from skin import smoothstep as S
    J = jaw_rot(gape)
    x, y, z = P.T; w = y / mm
    u, v = (SK @ np.vstack([x, z, np.ones(len(x))])); un, vn = N[:, 0] * SK[0, 0] + N[:, 2] * SK[0, 1], N[:, 0] * SK[1, 0] + N[:, 2] * SK[1, 1]
    s_, h_ = J @ np.vstack([u, v, np.ones(len(x))]); hn = J[1, 0] * un + J[1, 1] * vn
    u, v, s_, h_ = u / mm, v / mm, s_ / mm, h_ / mm
    lip, W = np.interp(u, UP[:, 0], UP[:, 2]), np.interp(u, UP[:, 0], UP[:, 3])
    top, Wl = np.interp(s_, LO[::-1, 0], LO[::-1, 1]), np.interp(s_, LO[::-1, 0], LO[::-1, 3])
    pal = np.interp(u, UP[:, 0], UP[:, 4])
    a = S(np.interp(u, [160, 320], [.88, .98]), np.interp(u, [160, 320], [.76, .90]), w / W) * S(.25, -.15, vn + .25 * N[:, 1]) * (v < lip + pal + 14) * (v > lip - 12) * (u > 6) * (u < 950)
    b = S(.98, .90, w / Wl) * S(-.25, .15, hn - .25 * N[:, 1]) * (h_ > top - 70) * (h_ < top + 10) * (s_ > 30) * (s_ < 945)
    # deep in the throat everything between the jaws is lining
    c_ = (u > 640) * (u < 955) * (v < lip + pal + 14) * (h_ > top - 70) * S(.90, .80, w / np.minimum(W, 130))
    return np.clip(np.maximum(np.maximum(a, b), c_ * (N[:, 1] < .5)), 0, 1)
