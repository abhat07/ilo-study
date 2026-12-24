"""Styracosaurus head: a short deep snout with a tall nose horn, low rough brows, and a notched frill crowned with three pairs of long spikes.
Skull frame as in quad.Head (mm): u back from the front of the beak, v up, y out. Side view measured from the AMNH 5372 and CMN 344 skulls, widths and spike spread from Lambe's top view of the type."""
import numpy as np
from scipy.interpolate import CubicSpline
from scipy.spatial import cKDTree
from quad import Head, mm

GAPE = 4.                                    # degrees open as modelled, so the lips stay apart; gaits.ts closes it
PITCH = 34.
# u: top, lip, half-width, palate height above the lip
UP = [[0, 50, -66, 12, 3], [12, 118, -92, 25, 6], [40, 190, -92, 38, 9], [80, 252, -72, 50, 16], [130, 304, -42, 64, 28], [190, 336, -14, 80, 36], [260, 350, -12, 94, 40], [340, 362, -6, 106, 44], [430, 384, 0, 120, 48],
      [520, 406, 0, 134, 50], [620, 424, 0, 150, 50], [720, 444, 0, 170, 52], [820, 486, 0, 198, 54], [900, 520, 5, 226, 54], [980, 540, 12, 252, 54], [1060, 548, 32, 268, 54], [1130, 540, 62, 262, 50], [1200, 512, 112, 226, 40]]
SHAPE = {0: [(.50, .93), (.85, .72), (1.0, .45), (.90, .15)], 80: [(.34, .965), (.70, .81), (.95, .52), (1.0, .20)], 260: [(.44, .965), (.76, .83), (.95, .52), (1.0, .18)], 520: [(.50, .965), (.76, .83), (.92, .52), (1.0, .18)],
         820: [(.56, .965), (.80, .85), (.92, .55), (1.0, .20)], 1000: [(.50, .970), (.76, .87), (.92, .57), (1.0, .24)], 1200: [(.55, .950), (.88, .78), (1.0, .50), (.82, .20)]}
HINGE = (.985, -.070)
# s forward of the hinge: top edge, lower edge, half-width, depth of the mouth floor
LO = [[938, 6, -36, 8, 2], [920, 14, -76, 22, 7], [893, 25, -106, 36, 13], [855, 45, -136, 50, 20], [805, 64, -160, 64, 28], [735, 69, -178, 76, 34], [650, 66, -182, 87, 38], [550, 60, -176, 98, 40], [440, 62, -168, 112, 40],
      [320, 62, -160, 132, 40], [200, 58, -154, 154, 38], [100, 46, -146, 166, 32], [20, 22, -128, 162, 20], [-60, -12, -96, 138, 12]]
EYE = (842, 398)
NOS = (268, 176, .50)
ER = .043
H_ = Head((3.409, .853), PITCH, HINGE, 0., UP, SHAPE, LO, EYE, ER)
sk2w, jw2w, skull_uv, SK, SKi = H_.sk2w, H_.jw2w, H_.uv, H_.SK, H_.SKi
SKULLISH = ('skull', 'jaw', 'cheek', 'nose')
STIFF = SKULLISH + ('frill', 'spike', 'bones')

# ---------- frill: a curved plate from the back of the skull (root) to its edge, t = 0 midline notch .. 11 lower front corner. Metres in the skull frame: u, y, v
EDGE = np.array([(1.605, 0, .865), (1.675, .125, .930), (1.700, .245, .925), (1.700, .345, .855), (1.690, .420, .760), (1.650, .470, .640), (1.575, .500, .515), (1.470, .515, .395), (1.345, .515, .285), (1.225, .490, .205), (1.100, .400, .180), (.985, .215, .270)])
CTRL = np.array([(1.390, 0, .635), (1.395, .10, .640), (1.400, .20, .630), (1.400, .29, .595), (1.395, .355, .545), (1.375, .40, .480), (1.335, .425, .415), (1.280, .43, .350), (1.215, .42, .290), (1.150, .395, .245), (1.070, .345, .230), (.985, .210, .270)])
ROOT = np.array([(1.090, 0, .520), (1.090, .05, .520), (1.085, .10, .515), (1.080, .14, .505), (1.075, .17, .485), (1.070, .19, .455), (1.065, .205, .420), (1.055, .215, .380), (1.045, .222, .340), (1.035, .226, .305), (1.020, .228, .275), (1.005, .228, .250)])
_ct = lambda K: CubicSpline(np.arange(12), K, bc_type=((1, [0, K[1, 1] - K[0, 1], 0]), 'not-a-knot'))
_E, _C, _R = _ct(EDGE), _ct(CTRL), _ct(ROOT)


def frill_pt(t, q):
    """Middle of the plate: t along the edge, q = 0 root .. 1 edge."""
    q = np.asarray(q)[..., None]; return _R(t) * (1 - q) ** 2 + 2 * _C(t) * q * (1 - q) + _E(t) * q ** 2


hollow = lambda t, q: np.exp(-((np.asarray(t) - 3.0) / 1.55) ** 4 - ((np.asarray(q) - .60) / .23) ** 4)       # the opening in the bone, covered with skin


def frill_half(t, q):
    """Half thickness: thick at the skull, on the midline bar and round the rim, thin where skin spans the opening."""
    mid = np.exp(-(np.asarray(t) / .75) ** 2); return .030 + .045 * np.clip(1 - q / .5, 0, 1) ** 1.6 + .012 * np.exp(-((q - .95) / .12) ** 2) + .012 * mid * (1 - q * .4) - .020 * hollow(t, q)


_cache = {}


def frill_grid(h=.008):
    if h in _cache: return _cache[h]
    T, Q = np.meshgrid(np.linspace(0, 11, 260), np.linspace(0, 1, 170), indexing='ij'); P = frill_pt(T, Q).reshape(-1, 3); r = frill_half(T, Q).ravel(); m = P[:, 1] < .12; P = np.vstack([P, P[m] * [1, -1, 1]]); r = np.r_[r, r[m]]
    lo, hi = P.min(0) - .12, P.max(0) + .12; ax = [np.arange(a, b, h) for a, b in ((lo[0], hi[0]), (0, hi[1]), (lo[2], hi[2]))]; G = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
    d, i = cKDTree(P).query(G, k=12, workers=-1); g = (d - r[i]).min(1).reshape([len(a) for a in ax]).astype(np.float32); _cache[h] = g, np.array([a[0] for a in ax]), h; return _cache[h]


# ---------- horn and spikes, mm in the skull frame: root (buried), points along the middle, tip; radius at the root
SPIKES = (((1500, 218, 742), (1735, 250, 952), (1960, 308, 1140), (2165, 382, 1300), (2330, 440, 1450), 76),       # third pair: the longest
          ((1500, 300, 665), (1690, 432, 800), (1850, 562, 890), (1985, 680, 962), (2090, 775, 1045), 68),           # fourth
          ((1490, 360, 580), (1640, 490, 655), (1760, 600, 705), (1855, 692, 750), (1925, 766, 806), 56),           # fifth
          ((1470, 410, 480), (1555, 490, 515), (1625, 556, 540), (1678, 610, 562), (1715, 652, 590), 40),           # sixth, short
          ((1390, 430, 385), (1460, 502, 400), (1512, 556, 410), (1548, 598, 420), (1572, 630, 436), 34),           # seventh, short
          ((1590, 120, 850), (1625, 112, 905), (1652, 98, 948), (1668, 80, 984), (1674, 60, 1012), 32))             # second: a small hook leaning over the notch
NOSE = np.array([(462, 0, 330, 118, 78), (432, 0, 430, 112, 70), (386, 0, 540, 92, 57), (334, 0, 660, 72, 46), (278, 0, 785, 53, 35), (222, 0, 900, 35, 24), (178, 0, 985, 19, 14), (156, 0, 1026, 8, 7)], float)


def spike_line(k, n=14):
    """Points and radius along one spike: swollen at the root, evenly tapered, blunt at the tip."""
    *p, r = SPIKES[k]; t = np.linspace(0, 1, n); return np.c_[CubicSpline(np.linspace(0, 1, 5), np.array(p, float))(t), r * (1 - .90 * t ** 1.35) * np.interp(t, [0, .10, .22], [.30, .80, 1.04])]


def add_head(m, gape=GAPE, h=.003):
    W, J, F, U, O = H_.W, lambda *p: H_.J(gape, *p), (H_.c, 0, -H_.s), (H_.s, 0, H_.c), (0, 1, 0)
    m.group('frill', .0); m.vol('frill', frill_grid(), rot=SK)
    q = np.linspace(.10, .90, 24); P = frill_pt(0 * q, q); m.tube('frill', sk2w(np.c_[P + np.c_[0 * q, 0 * q, -.010 + 0 * q], .110 - .020 * q, .040 + .006 * np.abs(np.sin(q * 13))]), .05, wide=O)          # bar down the middle
    m.group('bones', .020)                                                                                                                                                       # low scallops along the side
    for t, k in ((6.45, .9), (7.5, 1.), (8.3, 1.), (9.05, .85)):
        p = frill_pt(t, 1.); o = p - frill_pt(t, .93); o /= np.linalg.norm(o); a = _E(t + .1) - _E(t - .1); a /= np.linalg.norm(a); d = SKi[:, :2] @ [a[0], a[2]]
        m.tube('bones', sk2w([(*(p - o * .045), .062 * k, .026), (*(p + o * .012), .056 * k, .027), (*(p + o * .038 * k), .036 * k, .021), (*(p + o * .058 * k), .012 * k, .010)]), 0, wide=(d[0], a[1], d[1]), n=130)
    m.group('spike', .052)
    for k in range(len(SPIKES)): L = spike_line(k); m.tube('spike', W(*np.c_[L, L[:, 3] * .84]), 0, wide=F if k < 5 else O, n=150)
    # --- skull
    m.group('skull', .058); m.vol('skull', H_.upper(h, .8), rot=SK); T = lambda pts, k, w=U, n=60: m.tube('skull', W(*pts), k, wide=w, n=n)
    T([(720, 100, 440, 28, 26), (775, 126, 472, 36, 36), (840, 144, 496, 40, 42), (905, 154, 504, 38, 40), (970, 152, 494, 28, 30)], .08)                                               # low rough boss over the eye: grown animals had no brow horn
    T([(800, 168, 268, 80, 44), (860, 208, 180, 104, 52), (912, 246, 92, 98, 50), (944, 276, 18, 74, 42), (962, 298, -34, 50, 33), (972, 312, -66, 28, 23)], .09, F)                  # cheek bone narrowing to a blunt point
    T([(930, 212, 210, 78, 46), (1030, 236, 235, 104, 54), (1130, 272, 235, 122, 54), (1230, 330, 235, 96, 38)], .12); T([(885, 196, 316, 34, 22), (960, 226, 288, 50, 32), (1050, 268, 246, 54, 34), (1130, 318, 222, 40, 26)], .05)                                                                # side of the skull back to the frill
    T([(480, 74, 290, 50, 40), (590, 106, 310, 82, 50), (700, 142, 340, 96, 54), (800, 172, 356, 70, 44)], .12)                                                                      # ahead of the eye
    T([(330, 88, 20, 26, 16), (450, 104, 26, 46, 24), (590, 124, 38, 58, 28), (730, 146, 54, 58, 32), (830, 184, 70, 42, 26)], .06)                                                    # tooth-bearing bone under the skin
    T([(120, 40, 150, 58, 26), (180, 62, 200, 84, 36), (260, 80, 226, 92, 40), (350, 88, 214, 78, 34), (430, 92, 200, 48, 22)], .07)                                                    # full round nose
    m.group('nose', .070); m.tube('nose', W(*NOSE), 0, wide=F, n=150)
    # --- jaw and cheeks
    m.group('jaw', .0); m.vol('jaw', H_.lower(h, .8), rot=H_.jaw_rot(gape) @ np.vstack([SK, [0, 0, 1]]))
    m.tube('jaw', J((915, 0, -14, 30, 11), (885, 0, 6, 32, 13), (850, 0, 22, 36, 15), (800, 0, 48, 36, 17), (740, 0, 54, 36, 18), (680, 0, 40, 34, 16)), .008, wide=O)                       # a ridge inside the lips: no daylight through the shut beak, and the lips stay apart
    m.group('cheek', .058); e = lambda u, v, y, hh, y2, a, b: H_.mid(gape, u, v, y, HINGE[0] * 1e3 - u, hh, y2, a, b)
    m.tube('cheek', [e(330, -4, 86, 58, 74, 16, 10), e(420, 0, 100, 58, 88, 62, 23), e(530, 6, 116, 56, 102, 88, 33), e(650, 12, 138, 52, 124, 100, 42), e(770, 20, 166, 50, 150, 106, 48), e(870, 34, 190, 46, 166, 98, 50)], 0, wide=U)      # soft wall over the tooth rows
    m.tube('cheek', np.vstack([W((905, 208, 112, 86, 44)), J((74, 186, 18, 104, 56)), J((122, 158, -72, 94, 48)), J((190, 108, -112, 44, 32))]), .10, wide=F)                          # jaw muscle
    m.tube('cheek', np.vstack([W((1010, 0, 110, 120, 172)), J((-24, 0, -30, 88, 138))]), .04, wide=F)
    m.tube('cheek', H_.ring(m, *EYE, 88, 68, .1, 22, 15, -8, 6), .055, wide=F, n=160); m.tube('cheek', H_.ring(m, NOS[0], NOS[1], 82, 60, NOS[2], 20, 17, -8, 6), .042, wide=F, n=120)
    m.group('mouth', .013, 1); a = lambda u, r1, r2: e(u, -26, 0, 30, 0, r1, r2)
    m.tube('mouth', [a(270, 42, 32), a(350, 62, 38), a(480, 72, 38), a(620, 80, 36), a(750, 74, 30), a(830, 40, 17)], 0, wide=O)
    H_.eyes(m, .56, .98, .86); t = np.linspace(0, 2 * np.pi, 40); a_, b_ = .92 * np.cos(t), .74 * np.sin(t) + .05
    m.tube('lids', sk2w(np.c_[EYE[0] * mm + a_ * ER, m.eye[1] + ER * np.sqrt(1.17 ** 2 - a_ ** 2 - b_ ** 2), EYE[1] * mm + b_ * ER, 0 * t + .0100]), .008, n=120)                         # one unbroken rim: the heavy brow tears the two lids
    m.group('nostril', .013, 1); y = lambda u, v: H_.surf_y(m, u, v) / mm; c_, s_ = np.cos(NOS[2]), np.sin(NOS[2])
    m.tube('nostril', W(*[(NOS[0] + q * c_, y(NOS[0] + q * c_, NOS[1] + q * s_) - d_, NOS[1] + q * s_, a_, 24) for q, d_, a_ in ((-54, 4, 15), (-26, 16, 36), (6, 21, 45), (34, 15, 36), (55, 3, 15))]), 0, wide=U)


tongue = lambda: H_.tongue(GAPE, ((200, 6, 56, 24), (330, 12, 56, 25), (470, 15, 50, 24), (600, 17, 40, 20), (680, 20, 28, 14), (735, 22, 16, 9), (760, 24, 6, 4)))
mouth_lining = lambda P, N: H_.lining(P, N, GAPE, 120, 860, .8)
