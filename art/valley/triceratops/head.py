"""Triceratops head, built level in its own frame then pitched into place.
Skull frame: u = distance back from the front of the beak, v = up, y = out to the side (tables in millimetres).
Side outline measured from Hartman's T. horridus; widths from Hatcher 1907, plates 28 and 42."""
import numpy as np
from scipy.interpolate import CubicSpline
from scipy.spatial import cKDTree
from sdf import loft
from bits import _interp

ORG = (4.322, 1.195)          # world x, z of the frame's origin. World x = 0 is the hip joint
PITCH = np.radians(30.0)
HINGE = (1.220, -.160)
CLOSED = 6.0                  # the jaw table is drawn at this gape
mm = 1e-3

c, s = np.cos(PITCH), np.sin(PITCH)
SK = np.array([[-c, s, ORG[0] * c - ORG[1] * s], [s, c, -ORG[0] * s - ORG[1] * c]])  # world (x,z,1) -> (u,v)
SKi = np.linalg.inv(np.vstack([SK, [0, 0, 1]]))[:2]


def jaw_rot(gape):
    a = np.radians(CLOSED - gape)
    J = np.array([[-np.cos(a), np.sin(a), 0], [np.sin(a), np.cos(a), 0]])
    J[:, 2] = -J[:, :2] @ HINGE
    return J


def sk2w(p):
    p = np.atleast_2d(np.asarray(p, float)).copy()
    p[:, 0], p[:, 2] = SKi @ np.vstack([p[:, 0], p[:, 2], np.ones(len(p))])
    return p


def jw2w(p, gape):
    p = np.atleast_2d(np.asarray(p, float)).copy()
    J = np.linalg.inv(np.vstack([jaw_rot(gape), [0, 0, 1]]))[:2]
    p[:, 0], p[:, 2] = J @ np.vstack([p[:, 0], p[:, 2], np.ones(len(p))])
    return sk2w(p)


def skull_uv(P):
    x, z = P[:, 0], P[:, 2]
    return (SK[0, 0] * x + SK[0, 1] * z + SK[0, 2]) * 1e3, (SK[1, 0] * x + SK[1, 1] * z + SK[1, 2]) * 1e3


# u: top, lip, half-width, palate height above the lip
UP = np.array([
 [-82, -5, -65, 12, 3], [-74, 45, -115, 23, 6], [-50, 105, -186, 32, 8], [-18, 162, -240, 30, 4], [20, 212, -238, 46, 26],
 [50, 248, -180, 64, 40], [90, 288, -122, 82, 55], [130, 325, -108, 95, 55], [180, 372, -106, 108, 55], [240, 424, -106, 119, 55],
 [320, 462, -102, 128, 58], [420, 468, -90, 137, 60], [520, 468, -76, 147, 60], [620, 480, -78, 162, 60], [720, 508, -80, 186, 60],
 [820, 548, -78, 216, 60], [900, 590, -70, 256, 60], [980, 622, -58, 300, 60], [1060, 645, -45, 334, 60], [1150, 660, -30, 348, 60],
 [1250, 660, -10, 340, 60], [1350, 642, 10, 296, 60], [1430, 604, 70, 225, 50]], float)
SHAPE = {
 -82: [(.50, .93), (.85, .72), (1.0, .45), (.90, .15)],
 20:  [(.30, .965), (.66, .80), (.95, .52), (1.0, .22)],
 130: [(.32, .965), (.62, .81), (.92, .50), (1.0, .17)],
 320: [(.42, .965), (.63, .83), (.88, .50), (1.0, .17)],
 620: [(.50, .965), (.71, .83), (.88, .52), (.99, .19)],
 900: [(.52, .965), (.77, .85), (.92, .55), (1.0, .20)],
 1100: [(.46, .970), (.71, .87), (.90, .57), (1.0, .24)],
 1430: [(.55, .950), (.88, .78), (1.0, .50), (.82, .20)]}
# s forward of the hinge: top edge, lower edge, half-width, depth of the mouth floor
LO = np.array([
 [1168, -10, -46, 9, 2], [1146, 2, -98, 27, 8], [1118, -6, -132, 43, 16], [1070, -18, -176, 63, 26], [1020, -28, -212, 79, 34],
 [940, -30, -258, 96, 42], [840, -16, -282, 108, 48], [740, -8, -270, 116, 50], [620, -8, -248, 121, 50], [470, -5, -238, 136, 50],
 [320, 0, -226, 158, 50], [170, 10, -205, 186, 48], [70, 5, -180, 198, 40], [-60, -14, -140, 170, 20]], float)


def upper(h):
    S = []
    for u, top, lip, w, pal in UP:
        H = top - lip
        S.append([(0, top)] + [(a * w, lip + b * H) for a, b in _interp(SHAPE, u)] +
                 [(w * .94, lip + 2), (w * .82, lip + 1), (w * .66, lip + pal * .55), (w * .36, lip + pal * .95), (0, lip + pal)])
    return loft(UP[:, 0] * mm, np.array(S) * mm, h)


def lower(h):
    S = []
    for s_, top, bot, w, fl in LO[::-1]:
        H = top - bot
        S.append([(0, top - fl), (w * .38, top - fl * .95), (w * .64, top - fl * .5), (w * .78, top - 3), (w * .90, top + 1),
                  (w * .99, top - H * .16), (w * 1.0, top - H * .42), (w * .84, bot + H * .20), (w * .46, bot + H * .03), (0, bot)])
    return loft(LO[::-1, 0] * mm, np.array(S) * mm, h)


# ---------- frill: a curved plate from the back of the skull (root) to a wavy edge, t = 0 midline .. 11 front lower corner
EDGE = np.array([(2.125, 0, 1.085), (2.15, .20, 1.060), (2.245, .39, .975), (2.365, .55, .825), (2.415, .675, .62), (2.380, .755, .405),
                 (2.225, .79, .19), (2.02, .795, .045), (1.83, .765, -.045), (1.65, .705, -.085), (1.505, .605, -.055), (1.40, .47, .045)])
CTRL = np.array([(1.90, 0, .600), (1.90, .10, .575), (1.89, .23, .52), (1.88, .35, .46), (1.86, .45, .41), (1.83, .51, .34),
                 (1.78, .545, .27), (1.70, .555, .20), (1.60, .54, .145), (1.50, .51, .105), (1.42, .46, .085), (1.35, .39, .09)])
ROOT = np.array([(1.36, 0, .585), (1.35, .06, .59), (1.33, .12, .59), (1.32, .17, .575), (1.31, .20, .545), (1.30, .23, .50),
                 (1.29, .25, .44), (1.28, .265, .375), (1.27, .275, .31), (1.26, .28, .25), (1.25, .28, .19), (1.24, .28, .14)])
_ct = lambda K: CubicSpline(np.arange(12), K, bc_type=((1, [0, K[1, 1] - K[0, 1], 0]), 'not-a-knot'))
_E, _C, _R = _ct(EDGE), _ct(CTRL), _ct(ROOT)


def frill_pt(t, q):
    """Middle of the plate: t along the edge, q = 0 root .. 1 edge."""
    q = np.asarray(q)[..., None]
    return _R(t) * (1 - q) ** 2 + 2 * _C(t) * q * (1 - q) + _E(t) * q ** 2


def frill_half(t, q):
    """Half thickness: thick at the skull and midline, thinnest two thirds out, a rolled rim."""
    mid = np.exp(-(np.asarray(t) / .55) ** 2)
    return .030 + .055 * np.clip(1 - q / .5, 0, 1) ** 1.6 + .012 * np.exp(-((q - .97) / .10) ** 2) + .012 * mid * (1 - q * .4)


_cache = {}


def frill_grid(h=.010):
    if h in _cache: return _cache[h]
    T, Q = np.meshgrid(np.linspace(0, 11, 260), np.linspace(0, 1, 170), indexing='ij')
    P = frill_pt(T, Q).reshape(-1, 3); r = frill_half(T, Q).ravel()
    m = P[:, 1] < .12; P = np.vstack([P, P[m] * [1, -1, 1]]); r = np.r_[r, r[m]]
    lo, hi = P.min(0) - .12, P.max(0) + .12
    ax = [np.arange(a, b, h) for a, b in ((lo[0], hi[0]), (0, hi[1]), (lo[2], hi[2]))]
    G = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
    d, i = cKDTree(P).query(G, k=12, workers=-1)
    g = (d - r[i]).min(1).reshape([len(a) for a in ax]).astype(np.float32)
    _cache[h] = g, np.array([a[0] for a in ax]), h
    return _cache[h]


def edge_bones():
    """Blunt bones round the frill edge: centre, along, outwards, size. One on the midline, eight each side."""
    t = np.linspace(0, 10.9, 400); P = _E(t); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    r = np.random.default_rng(5); out = []
    for i in range(9):
        w = L[-1] * i / 8.45
        tt = np.interp(w, L, t); p = frill_pt(tt, 1.); o = p - frill_pt(tt, .93); o /= np.linalg.norm(o)
        a = _E(min(tt + .1, 11)) - _E(max(tt - .1, 0)); a = np.array([0, 1., 0]) if i == 0 else a / np.linalg.norm(a)
        out.append((p, a, o, (1.0 if i < 6 else .88 - .09 * (i - 6)) * r.uniform(.92, 1.08)))
    return out


EYE = (985, 462)
NOS = (236, 118, .45)        # nostril: u, v, turn
ER = .050


def surf_y(m, u, v):
    y = np.arange(.0, .5, .001)
    f = m.at(np.array([sk2w([u * mm, q, v * mm])[0] for q in y]))
    i = np.where(f < 0)[0]
    return y[i.max()] if len(i) else .1


# brow horn: u, y, v, radius
HORN = [(1210, 190, 520, 120), (1150, 226, 625, 142), (1055, 262, 735, 136), (940, 300, 818, 116), (800, 341, 888, 100), (640, 380, 950, 87), (470, 412, 1016, 73), (300, 437, 1090, 58), (130, 452, 1178, 41), (-35, 457, 1276, 24), (-145, 453, 1348, 11), (-194, 450, 1382, 4)]


def add_head(m, gape=3.0, h=.0035):
    W = lambda *p: sk2w(np.array(p, float) * mm)
    J = lambda *p: jw2w(np.array(p, float) * mm, gape)
    out, F, U = (0, 1, 0), (c, 0, -s), (s, 0, c)
    A = np.array([[SK[0, 0], 0, SK[0, 1], SK[0, 2]], [0, 1, 0, 0], [SK[1, 0], 0, SK[1, 1], SK[1, 2]]])
    # --- frill first, so the skull blends over its root
    m.group('frill', .0)
    m.vol('frill', frill_grid(), rot=SK)
    # low ridge with a few bumps down the middle, and the fold line where the side bone meets the middle bone
    q = np.linspace(.12, .93, 26); P = frill_pt(np.zeros(26), q)
    m.tube('frill', sk2w(np.c_[P + np.c_[0 * q, 0 * q, -.012 + 0 * q], .170 - .030 * q, .046 + .006 * np.abs(np.sin(q * 15))]), .05, wide=out)
    q = np.linspace(.18, .80, 20); P = frill_pt(3.1 + .5 * q, q)
    m.tube('frill', sk2w(np.c_[P + np.c_[0 * q, .002 + 0 * q, .001 - .085 * np.clip((q - .45) / .35, 0, 1) ** 1.6], .085 + 0 * q, .022 - .030 * q ** 3]), .10, wide=out)
    m.group('bones', .022)
    for p, a, o, k in edge_bones():
        n = np.cross(a, o)
        X = [(*(p - o * .060), .098 * k, .036), (*(p + o * .012), .092 * k, .040), (*(p + o * .046 * k), .058 * k, .031), (*(p + o * .072 * k), .020 * k, .016)]
        d = SKi[:, :2] @ [a[0], a[2]]; m.tube('bones', sk2w(X), 0, wide=(d[0], a[1], d[1]), n=130)
    # --- skull
    m.group('skull', .070)
    m.vol('skull', upper(h), rot=SK)
    # brow shelf over the eye, dying into the horn base
    m.tube('skull', W((780, 150, 470, 50, 30), (870, 205, 520, 70, 46), (960, 246, 560, 84, 56), (1050, 258, 580, 90, 60), (1140, 240, 540, 80, 50)), .10, wide=U)
    # cheek bone: a broad flange under the eye that narrows to a blunt spike
    m.tube('skull', W((960, 225, 330, 110, 60), (1020, 268, 220, 135, 70), (1065, 308, 110, 122, 66), (1100, 344, 15, 88, 52), (1126, 376, -58, 54, 38), (1144, 402, -108, 26, 22)), .11, wide=F)
    # side of the skull back to the frill, and the bone ahead of the eye
    m.tube('skull', W((1080, 250, 240, 100, 60), (1200, 288, 250, 130, 70), (1330, 320, 225, 150, 70), (1460, 360, 180, 120, 50)), .14, wide=U)
    m.tube('skull', W((560, 70, 330, 60, 50), (700, 112, 350, 100, 62), (850, 165, 400, 120, 68), (960, 205, 420, 90, 55)), .14, wide=U)
    # tooth-bearing bone bulges under the skin
    m.tube('skull', W((330, 105, 8, 30, 18), (480, 124, 20, 58, 30), (650, 142, 40, 72, 36), (820, 172, 60, 76, 40), (960, 215, 80, 56, 34)), .07, wide=U)
    # nose: hollow of the great bony opening, fleshy pad and nostril low in front
    m.tube('skull', W((330, 172, 262, 48, 22), (420, 180, 268, 84, 32), (520, 186, 258, 84, 32), (600, 194, 240, 46, 20)), .05, 1, wide=U)
    m.tube('skull', W((120, 60, 110, 60, 30), (190, 88, 145, 88, 42), (270, 104, 165, 92, 42), (360, 104, 140, 60, 28)), .08, wide=U)
    # --- horns
    m.group('nose', .075)
    m.tube('nose', W((275, 0, 385, 130, 66), (255, 0, 452, 116, 60), (226, 0, 515, 90, 49), (196, 0, 568, 62, 36), (172, 0, 608, 36, 23), (158, 0, 634, 14, 11)), 0, wide=F)
    m.group('horn', .085)
    H = np.array(HORN, float); m.tube('horn', W(*np.c_[H, H[:, 3] * .90]), 0, wide=U, n=160)
    # --- jaw
    m.group('jaw', .0)
    m.vol('jaw', lower(h), rot=jaw_rot(gape) @ np.vstack([SK, [0, 0, 1]]))
    # --- cheeks: soft wall behind the beak that closes over the tooth rows, and the jaw muscle
    m.group('cheek', .070)
    e = lambda u, v, y, s_, h_, y2, r1, r2, f: [*(sk2w([u * mm, y * mm, v * mm])[0] * (1 - f) + jw2w([s_ * mm, y2 * mm, h_ * mm], gape)[0] * f), r1 * mm, r2 * mm]
    m.tube('cheek', [e(u, v, y, HINGE[0] * 1e3 - u, hh, y2, a, b, .5) for u, v, y, hh, y2, a, b in
                     ((440, -96, 104, -24, 92, 22, 14), (540, -72, 122, -28, 106, 80, 30), (680, -56, 142, -30, 124, 112, 42), (830, -44, 170, -30, 148, 130, 52), (980, -14, 206, -20, 178, 140, 62), (1110, 30, 236, -20, 196, 135, 66))], 0, wide=U)
    m.tube('cheek', np.vstack([W((1120, 250, 150, 110, 55)), J((90, 225, 20, 130, 70)), J((150, 190, -90, 120, 62)), J((230, 160, -150, 60, 40))]), .12, wide=F)
    m.tube('cheek', np.vstack([W((1230, 0, 120, 150, 210)), J((-20, 0, -40, 110, 170))]), .05, wide=F)
    # raised rims round the eye and the nostril
    def ring(u, v, ru, rv, turn, w, r_, lift, drop):
        P = []
        for q in np.linspace(0, 2 * np.pi, 15):
            a_, b_ = ru * np.cos(q), rv * np.sin(q); uu, vv = u + a_ * np.cos(turn) - b_ * np.sin(turn), v + a_ * np.sin(turn) + b_ * np.cos(turn)
            P.append((uu, surf_y(m, uu, vv) / mm + lift - drop * max(0, -np.sin(q)) ** .7, vv, w, r_))
        return P
    R1, R2 = ring(EYE[0], EYE[1], 106, 84, .1, 32, 24, -12, 9), ring(NOS[0], NOS[1], 72, 54, NOS[2], 21, 18, -8, 6)
    m.tube('cheek', W(*R1), .07, wide=F, n=160); m.tube('cheek', W(*R2), .045, wide=F, n=120)
    # --- mouth hollow behind the beak
    m.group('mouth', .015, 1)
    a = lambda u, r1, r2: e(u, -40, 0, HINGE[0] * 1e3 - u, -25, 0, r1, r2, .5)
    m.tube('mouth', [a(300, 52, 40), a(400, 78, 46), a(560, 92, 46), a(740, 102, 44), a(900, 96, 36), a(1000, 50, 20)], 0, wide=out)
    # --- eye: carved socket, lids wrapped round the ball
    yc = surf_y(m, *EYE) - .80 * ER
    m.eye = sk2w([EYE[0] * mm, yc, EYE[1] * mm])[0]
    m.group('socket', .010, 1)
    e_ = np.array([EYE[0] * mm, yc, EYE[1] * mm])
    m.tube('socket', sk2w([[e_[0], yc - .01, e_[2], ER * .95, ER * .72], [e_[0], yc + .07, e_[2], ER * .99, ER * .78]]), 0, wide=F)
    m.group('lids', .010)
    for up_, tilt in ((1, .68), (-1, .56)):
        for k, (r, off) in enumerate(((.0078, 0), (.0110, .55))):
            L = []
            for t in np.linspace(0, np.pi, 11):
                a_, q_ = np.cos(t) * (1.02 + .18 * k), np.sin(t) * (tilt + (.28 if up_ > 0 else .32) * k) * up_ - .08 * np.cos(t)
                R = 1.10 - .06 * k
                o = max(np.sqrt(max(R ** 2 - min(a_ * a_ + q_ * q_, R ** 2 * .93), 0)), ((0, .60) if up_ > 0 else (0, .52))[k])
                L.append([e_[0] - a_ * ER, yc + o * ER - .002 * k - .003 * (abs(np.cos(t)) > .95), e_[2] + q_ * ER, r * ((.65 + .35 * np.sin(t)) if k == 0 else (.12 + .88 * np.sin(t)))])
            m.tube('lids', sk2w(L), .007, n=30)
    m.group('nostril', .014, 1)
    y = lambda u, v: surf_y(m, u, v) / mm
    m.tube('nostril', W(*[(NOS[0] + q * np.cos(NOS[2]), y(NOS[0] + q * np.cos(NOS[2]), NOS[1] + q * np.sin(NOS[2])) - d_, NOS[1] + q * np.sin(NOS[2]), a_, 24) for q, d_, a_ in ((-46, 4, 14), (-22, 16, 32), (6, 20, 40), (30, 14, 32), (48, 2, 14))]), 0, wide=U)


def tongue(gape):
    fl = lambda s_: np.interp(s_, LO[::-1, 0], (LO[:, 1] - LO[:, 4])[::-1])
    P = jw2w(np.array([(s_, 0, fl(s_) + u_, w, t) for s_, u_, w, t in ((250, 8, 70, 30), (420, 16, 70, 32), (600, 20, 62, 30), (760, 22, 50, 25), (860, 26, 36, 18), (930, 28, 20, 11), (960, 30, 8, 5))], float) * mm, gape)
    from bits import bez_rings
    return bez_rings(P, (0, 1, 0))


def mouth_lining(P, N, gape):
    """1 on palate and jaw floor, 0 on outside skin. P, N folded to +y."""
    from skin import smoothstep as S
    u, v = skull_uv(P); w = P[:, 1] / mm
    s_, h_ = jaw_rot(gape) @ np.vstack([u * mm, v * mm, np.ones(len(u))]); s_, h_ = s_ / mm, h_ / mm
    vn = N[:, 0] * SK[1, 0] + N[:, 2] * SK[1, 1]
    lip, W_, pal = (np.interp(u, UP[:, 0], UP[:, k]) for k in (2, 3, 4))
    top, Wl = (np.interp(s_, LO[::-1, 0], LO[::-1, k]) for k in (1, 3))
    a = S(.93, .84, w / W_) * S(.15, -.25, vn) * (v < lip + pal + 14) * (v > lip - 14) * (u > 0) * (u < 1010)
    b = S(.98, .90, w / Wl) * S(-.15, .25, vn) * (h_ > top - 75) * (h_ < top + 10) * (s_ > 200) * (s_ < 1140)
    d = (u > 280) * (u < 1010) * (v < lip + pal + 14) * (h_ > top - 75) * (w < 112) * (N[:, 1] < .5)
    back = (u > 940) * (u < 1200) * (v > -215) * (v < 25) * (w < 155)                 # throat end of the hollow
    return np.clip(np.maximum.reduce([a, b, d, back]), 0, 1)
