"""Carcharodontosaurus head (C. saharicus: deep, narrow, three-cornered in side view, rough bone along the snout and brow), built level in its own frame then pitched into place.
Outline from the reconstruction of the Moroccan skull SGM-Din 1 (Eotyrannu5, CC BY-SA 4.0): 1 px = .654 here. Front of the snout, back of the skull and lower jaw are not known and follow its relatives.
Skull frame: u = distance back from the snout tip, v = up, y = out to the side. Jaw frame: s = forward from the hinge, h = up."""
import numpy as np
from sdf import loft
from bits import _interp, join, eyeball as _eyeball

HIP = 3.80           # snout tip to hip joint, measured along the ground
LIFT = .21           # the trunk's heights below were set out for a deeper crouch; everything above the legs is raised by this
TIP_Z = 1.80 + LIFT  # height of the skull's level line at the snout tip
PITCH = np.radians(22.0)
HINGE = (1.063, -0.160)
CLOSED = 0           # jaw angle (deg) when shut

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
 [0,     -52, -112,  14,   4], [4,   -30, -120,  30,   8], [14,   -4, -124,  45,  16], [35,   28, -126,  59,  26],
 [65,     58, -130,  70,  32], [100,  84, -136,  78,  38], [140, 110, -145,  84,  46], [190, 142, -156,  89,  54],
 [245,   178, -163,  93,  60], [300, 203, -166,  97,  62], [365, 219, -164, 101,  62], [440, 238, -158, 106,  60],
 [510,   253, -150, 112,  58], [590, 264, -146, 120,  58], [665, 276, -146, 131,  60], [735, 288, -150, 142,  62],
 [800,   284, -158, 151,  64], [870, 266, -166, 155,  66], [940, 244, -170, 157,  66], [1000, 226, -170, 158, 66], [1050, 214, -168, 157, 66], [1110, 206, -160, 154, 66]])
# cross-section landmark fractions (width fraction, height fraction) at a few stations, four points top -> lip
SHAPE = {
 0:    [(.55, .92), (.90, .68), (1.0, .38), (.97, .12)],
 100:  [(.48, .95), (.82, .78), (.98, .45), (1.0, .14)],
 300:  [(.48, .965), (.74, .81), (.92, .48), (1.0, .15)],
 500:  [(.47, .975), (.70, .84), (.86, .52), (1.0, .16)],
 700:  [(.49, .98), (.72, .87), (.81, .56), (1.0, .18)],
 800:  [(.50, .98), (.76, .88), (.81, .60), (1.0, .20)],
 900:  [(.46, .96), (.74, .83), (.88, .55), (1.0, .22)],
 1050: [(.42, .94), (.74, .78), (.94, .50), (1.0, .22)]}
# s: top edge, lower edge, half-width, depth of mouth floor
LO = np.array([
 [1036, -8, -34, 8, 3], [1030, 14, -62, 29, 8], [1013, 27, -80, 46, 14], [983, 34, -90, 58, 20], [938, 33, -92, 65, 24],
 [868, 24, -94, 70, 28], [780, 11, -95, 74, 32], [680, 9, -101, 80, 36], [570, 16, -109, 88, 42], [450, 24, -128, 100, 48],
 [330, 26, -152, 116, 54], [220, 24, -170, 127, 56], [120, 14, -168, 134, 50], [40, 4, -142, 134, 34], [-25, -8, -98, 120, 22]])


def cone(root, tip, bend, r, n=12, k=9):
    """Blade tooth: broad from front to back, thin from side to side. Same arguments and point order as bits.cone."""
    t = np.linspace(0, 1, k)[:, None]
    P = root * (1 - t) ** 2 + 2 * (root * .5 + tip * .5 + bend) * t * (1 - t) + tip * t ** 2
    T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]
    a = np.cross(T, [0, 1, 0]); a /= np.linalg.norm(a, axis=1)[:, None]; b = np.cross(T, a)
    rr = r * np.clip(1 - t[:, 0] ** 1.35, .004, 1) ** .72
    th = np.arange(n) / n * 2 * np.pi
    V = (P[:, None] + rr[:, None, None] * (np.cos(th)[None, :, None] * a[:, None] + .46 * np.sin(th)[None, :, None] * b[:, None])).reshape(-1, 3)
    i = np.arange((k - 1) * n); j = (i // n) * n + (i + 1) % n
    return V, np.vstack([np.c_[i, j, i + n], np.c_[j, j + n, i + n]])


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


EYE = (790, 168)
ER = .0320
# the rough rim along each side of the snout's top, running into the shelf over the eye: u, out, v, half-height, half-width
RIM = np.array([(105, 26, 66, 4, 4), (190, 37, 130, 9, 9), (270, 43, 180, 14, 11), (345, 46, 206, 15, 12), (430, 49, 226, 14, 12), (510, 53, 241, 15, 12), (590, 60, 252, 16, 13), (660, 74, 258, 19, 15),
                (720, 97, 250, 25, 18), (770, 116, 236, 27, 20), (815, 125, 220, 26, 19), (862, 122, 202, 20, 15), (920, 108, 186, 7, 7)], float)


def add_head(m, gape=11.0, h=0.0025):
    W = lambda *p: sk2w(np.array(p, float) * mm)
    J = lambda *p: jw2w(np.array(p, float) * mm, gape)
    out = (0, 1, 0)
    F = (c, 0, -s)            # forward along the skull in world space
    U = (s, 0, c)             # up across the skull
    # --- skull
    m.group('skull', .13)
    m.vol('skull', upper(h), rot=SK)
    m.tube('skull', W(*RIM), .035, wide=U, n=60)
    # tooth-bearing bone swells the side of the snout, so it is never one flat plane
    m.tube('skull', W((60, 40, -80, 14, 8), (150, 55, -86, 34, 14), (260, 62, -92, 44, 17), (380, 70, -96, 42, 16), (500, 82, -98, 32, 14), (620, 98, -100, 16, 9)), .07, wide=U)
    m.tube('skull', W((150, 44, 30, 14, 8), (240, 54, 50, 36, 13), (330, 58, 70, 40, 12), (420, 58, 110, 22, 8)), .07, wide=U)
    # cheekbone under the eye to the jaw corner
    m.tube('skull', W((560, 84, -92, 8, 6), (660, 102, -92, 17, 11), (760, 120, -98, 23, 14), (860, 138, -112, 29, 16), (950, 146, -132, 30, 16), (1010, 136, -148, 22, 13)), .05, wide=U)
    # bar of bone in front of the eye, and the one behind it
    m.tube('skull', W((690, 86, 220, 10, 8), (694, 100, 130, 22, 12), (700, 106, 30, 24, 12), (716, 112, -60, 24, 12)), .06, wide=F)
    m.tube('skull', W((856, 112, 190, 14, 10), (862, 124, 110, 24, 13), (846, 128, 20, 24, 13), (850, 134, -70, 22, 12)), .06, wide=F)
    # soft pad under the eye
    m.tube('skull', W((740, 104, 108, 8, 5), (770, 114, 102, 19, 11), (800, 120, 100, 21, 12), (832, 121, 108, 18, 10), (862, 116, 124, 6, 5)), .035, wide=U)
    # the great opening in front of the eye, and the ones behind it, read faintly through skin
    def dent(P, depth, k):
        m.tube('skull', W(*[(u, surf_y(m, u, v) / mm + t - depth * q, v, r, t) for u, v, r, t, q in P]), k, 1, wide=U)
    dent([(330, 60, 34, 26, .2), (400, 66, 74, 40, .9), (480, 72, 92, 44, 1), (560, 76, 98, 44, 1), (630, 80, 90, 40, .8)], 13, .045)
    dent([(915, 100, 34, 30, .1), (930, 40, 52, 36, 1), (935, -20, 36, 30, .1)], 6, .08)
    # nostril mound
    m.tube('skull', W((78, 46, 12, 12, 8), (112, 52, 34, 22, 12), (156, 52, 62, 20, 10), (196, 46, 88, 9, 6)), .03, wide=U)
    # --- jaw
    m.group('jaw', .0)
    m.vol('jaw', lower(h), rot=jaw_rot(gape) @ np.vstack([SK, [0, 0, 1]]))
    m.tube('jaw', J((620, 58, -40, 8, 6), (500, 72, -46, 20, 11), (360, 92, -62, 30, 14), (220, 118, -78, 36, 16), (90, 126, -78, 26, 13)), .05, wide=U)
    # --- cheek: jaw-closing muscle, hinge and the web of skin at the mouth corner
    m.group('cheek', .11)
    a = W((985, 104, 120, 66, 36)); b = W((1000, 114, -30, 84, 42)); d = J((95, 108, -10, 86, 42)); e = J((135, 92, -108, 72, 38))
    m.tube('cheek', np.vstack([a, b, d, e]), .0, wide=F)
    a = W((1000, 0, 60, 110, 112)); d = J((60, 0, -66, 100, 108))
    m.tube('cheek', np.vstack([a, d]), .05, wide=F)
    m.tube('cheek', np.vstack([W((1020, 100, 50, 90, 42)), W((1075, 98, 10, 120, 54)), W((1160, 84, 0, 120, 54))]), .06, wide=U)
    # --- mouth hollow behind the tooth rows
    m.group('mouth', .012, 1)
    A = lambda u, sj, r1, r2: np.r_[((sk2w([u * mm, 0, np.interp(u, UP[:, 0], UP[:, 2] + UP[:, 4] * .8) * mm])[0] + jw2w([sj * mm, 0, 0], gape)[0]) / 2)[:3], r1 * mm, r2 * mm]
    m.tube('mouth', [A(720, 343, 60, 40), A(790, 273, 80, 48), A(865, 198, 92, 48), A(940, 123, 84, 38), A(995, 68, 48, 24), A(1028, 35, 18, 10)], .0, wide=out)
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
    ys = [surf_y(m, 100, 22) / mm, surf_y(m, 122, 36) / mm, surf_y(m, 150, 56) / mm]
    m.tube('nostril', W((88, ys[0] - 4, 14, 7, 6), (106, ys[0] - 5, 24, 13, 10), (128, ys[1] - 4, 40, 12, 8), (156, ys[2] + 1, 60, 4, 4)), 0, wide=U)
    m.group('ear', .008, 1)
    y = surf_y(m, 1052, 84) / mm
    m.tube('ear', W((1046, y + 3, 98, 6, 5), (1052, y + 2, 82, 8, 6)), 0, wide=F)


GUMS = []  # where each tooth leaves the gum, filled by teeth()


def teeth(gape):
    GUMS.clear()
    rng = np.random.default_rng(3)
    P = []
    f = lambda tab, x, i: np.interp(x, tab[:, 0], tab[:, i])
    # (position, visible length, radius)
    # 4 teeth in the front bone and 14 in the main one, as in the drawing of SGM-Din 1; 16 below, as in its relatives
    U = np.r_[14, 34, 56, 79, np.linspace(104, 592, 14)]
    for i, u in enumerate(U):
        L = np.interp(u, [14, 34, 56, 80, 104, 150, 260, 400, 480, 592], [30, 42, 45, 38, 48, 60, 68, 60, 47, 24]); r = 4.8 + L * .225
        L *= (rng.choice([1, 1, 1, .62]) if i > 4 else 1) * rng.uniform(.88, 1.08); w = f(UP, u, 3) * .84
        if u < 60: w = np.interp(u, [0, 14, 34, 60], [6, 28, 46, 57])
        v = f(UP, u, 2); fw = np.interp(u, [0, 60, 130, 300], [.10, -.08, -.20, -.26])
        a = np.array([u, w, v + 14]) * mm; b = np.array([u - fw * L, w + .07 * L, v - L]) * mm
        bend = np.array([-.09 * L, .05 * L, 0]) * mm
        A, Bp = sk2w(a)[0], sk2w(b)[0]
        P.append(cone(A, Bp, sk2w(a + bend)[0] - A, r * mm)); GUMS.append([*sk2w(np.array([u, f(UP, u, 3) * .92, v]) * mm)[0], r * mm])
    lo_ = lambda s_, i: np.interp(s_, LO[::-1, 0], LO[::-1, i])
    for i, s_ in enumerate(np.linspace(1022, 545, 16)):
        L = np.interp(i, [0, 1, 3, 7, 10, 15], [22, 35, 40, 42, 34, 15]); r = 4.2 + L * .205
        L *= (rng.choice([1, 1, 1, .62]) if i > 3 else 1) * rng.uniform(.86, 1.10); w = lo_(s_, 3) * .80; t = lo_(s_, 1)
        if s_ > 975: w = np.interp(s_, [975, 1000, 1022, 1036], [46, 36, 20, 4])
        fw = np.interp(s_, [600, 960, 1022], [-.18, -.02, .22])
        a = np.array([s_, w, t - 12]) * mm; b = np.array([s_ + fw * L, w + .04 * L, t + L]) * mm
        A, Bp = jw2w(a, gape)[0], jw2w(b, gape)[0]
        GUMS.append([*jw2w(np.array([s_, w / .80 * .92, t]) * mm, gape)[0], r * mm])
        P.append(cone(A, Bp, jw2w(a + np.array([.10 * L, .05 * L, 0]) * mm, gape)[0] - A, r * mm))
    V, F = join(P)
    return join([(V, F), (V * [1, -1, 1], F[:, ::-1])])


def tongue(gape, low=False):
    m = __import__('sdf').Model()
    m.group('t')
    fl = lambda s_: np.interp(s_, LO[::-1, 0], (LO[:, 1] - LO[:, 4])[::-1])
    J = lambda *p: jw2w(np.array(p, float) * mm, gape)
    m.tube('t', J(*[(s_, 0, fl(s_) + up_, w, th) for s_, up_, w, th in ((100, 8, 64, 26), (220, 14, 62, 26), (360, 20, 50, 23), (500, 22, 38, 18), (620, 24, 31, 14), (720, 27, 23, 10), (775, 30, 13, 6))]), 0, wide=(0, 1, 0), n=40)
    m.group('groove', .01, 1)
    m.tube('groove', J(*[(s_, 0, fl(s_) + up_, 3, 3) for s_, up_ in ((280, 46), (360, 44), (500, 40), (620, 38), (730, 38))]), 0)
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
    return _eyeball(ctr, r)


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
    a = S(np.interp(u, [160, 320], [.90, .98]), np.interp(u, [160, 320], [.80, .90]), w / W) * S(.25, -.15, vn + .25 * N[:, 1]) * (v < lip + pal + 14) * (v > lip - 12) * (u > 8) * (u < 1045)
    b = S(.98, .90, w / Wl) * S(-.25, .15, hn - .25 * N[:, 1]) * (h_ > top - 74) * (h_ < top + 10) * (s_ > 30) * (s_ < 1030)
    # deep in the throat everything between the jaws is lining
    c_ = (u > 720) * (u < 1050) * (v < lip + pal + 14) * (h_ > top - 74) * S(.90, .80, w / np.minimum(W, 142))
    return np.clip(np.maximum(np.maximum(a, b), c_ * (N[:, 1] < .5)), 0, 1)
