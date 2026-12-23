"""Mosasaurus hoffmannii trunk, tail with its fluke, and four paddles, life size, swimming level. World: x forward (0 = middle of the trunk), y left, z up, metres; the middle of the trunk is 2 m up, clear of the pipeline's floor.
Every outline is read off SaltieCroc's skeletal (CC BY-SA 4.0; docs/valley-refs/mosasaurus), in its own pixels, and scaled to 12 m: 8 skull lengths, between the 7 of Fanti and others (2014) and the older 10."""
import numpy as np
from quad import spine, BODY
from skin import smoothstep as S

K = .00637                                                      # metres to a pixel of the skeletal
X, Z = lambda p: (760 - np.asarray(p, float)) * K, lambda q: 2 + (169 - np.asarray(q, float)) * K
at = lambda px, top, bot, hw: (float(X(px)), 0, float(Z((top + bot) / 2)), (bot - top) / 2 * K, hw * K)      # a point of a tube: half-depth, half-width

# pixels: along, top, bottom, half-width
_T = [(120, 128, 164, 8), (160, 111, 182, 28), (205, 96, 201, 50), (250, 86, 222, 70), (300, 75, 243, 87), (360, 64, 267, 105), (430, 52, 285, 117), (520, 45.5, 294, 121.5), (610, 47.5, 292, 119), (700, 56, 283, 110), (800, 65, 267, 100), (900, 72, 248, 88), (1000, 78, 228, 76), (1080, 82, 211, 65), (1160, 86, 197, 53), (1240, 92, 184, 38), (1320, 106, 164, 18), (1360, 124, 146, 6)]
TRUNK = np.array([(X(p), Z(t), Z(b), w * K) for p, t, b, w in _T])
TSEC = {-4.: [(.36, .96), (.70, .83), (.95, .60), (1.0, .44), (.72, .16), (.32, .025)], 0.: [(.36, .965), (.70, .84), (.96, .58), (1.0, .42), (.74, .16), (.34, .025)], 4.1: [(.38, .96), (.72, .83), (.96, .58), (1.0, .42), (.73, .16), (.33, .025)]}
TAIL = [at(1090, 84, 209, 60), at(1180, 87.5, 194, 50), at(1290, 91, 178, 37), at(1380, 93, 166, 27), at(1460, 95, 158, 21), at(1530, 100, 172, 17), at(1600, 111, 200, 14), at(1680, 124, 221, 11), at(1760, 146, 226, 8.5), at(1830, 172, 220, 6), at(1875, 192, 213, 3.6), at(1892, 202, 209, 1.8)]      # the end of the tail bends down
LOBE = np.array([(X(px), 0, Z(py), c * K, t * K) for px, py, c, t in ((1572, 130, 98, 11.5), (1590, 103, 77, 9.5), (1614, 75, 56, 7), (1637, 52, 40, 5), (1657, 35, 25, 3.4), (1668, 27, 12, 2.), (1671, 25, 4, 1.4))])      # the upper lobe has no bones in it: known from the outline kept round one tail

def _p(px, py, hw, c, t): return (float(X(px)), hw * K, float(Z(py)), c * K, t * K)
# paddles: along, height, distance out, half chord, half thickness
FORE = np.array([_p(425, 214, 84, 28, 20), _p(438, 240, 112, 25, 14), _p(452, 263, 135, 30, 10.5), _p(469, 288, 158, 37, 8), _p(488, 314, 181, 38, 6), _p(508, 340, 203, 32, 4.2), _p(524, 361, 220, 20, 2.8), _p(533, 373, 229, 9, 1.8), _p(536, 377, 232, 3.5, 1.2)])
HIND = np.array([_p(1012, 178, 52, 23, 15), _p(1025, 196, 80, 20, 11), _p(1040, 212, 102, 25, 8), _p(1057, 230, 124, 31, 6), _p(1077, 249, 146, 31, 4.6), _p(1096, 265, 166, 24, 3.2), _p(1109, 276, 180, 13, 2.2), _p(1115, 281, 186, 4, 1.3)])
SHO, ELB, WRI, HIP, KNE, ANK = FORE[0, :3], FORE[2, :3], FORE[3, :3], HIND[0, :3], HIND[2, :3], HIND[3, :3]
SPINE = np.array([(X(a), Z(b)) for a, b in ((200, 135), (330, 105), (450, 82), (560, 74), (700, 82), (850, 97), (1000, 108), (1200, 112), (1460, 116), (1560, 128), (1680, 158), (1780, 187), (1890, 206))])      # the backbone itself


def chord(B):
    """Level direction across each paddle, towards its front edge."""
    t = np.gradient(B[:, :2], axis=0); t /= np.linalg.norm(t, axis=1)[:, None]; return np.c_[t[:, 1], -t[:, 0], 0 * t[:, 0]]


def add_trunk(m):
    U = (0, 0, 1); m.group('body', .16); m.vol('body', spine(TRUNK, TSEC, .014), rot=BODY); m.tube('body', np.array(TAIL), .22, wide=U, n=240)
    m.tube('body', [(2.3, 0, 2.48, .14, .30), (2.8, 0, 2.445, .15, .34), (3.1, 0, 2.425, .15, .34), (3.35, 0, 2.41, .14, .31), (3.62, 0, 2.385, .11, .24)], .14, wide=U)      # neck muscle carries the line of the back up on to the skull: no notch behind the head
    m.tube('body', [(*p[:3], p[3] * .96, p[4]) for p in LOBE], .10, wide=(1, 0, .10), n=120)
    m.tube('body', [(float(X(a)), 0, float(Z(b)), r, r * .75) for a, b, r in ((1400, 108, .06), (1450, 101, .06), (1500, 88, .055), (1560, 61, .045), (1620, 38, .035), (1656, 29, .024))], .09, wide=U, n=120)      # its front edge rises smoothly off the back
    p = lambda px, py, hw, a, b: (float(X(px)), hw * K, float(Z(py)), a, b)
    m.tube('body', [p(352, 190, 62, .24, .20), p(400, 216, 74, .28, .24), p(452, 214, 80, .24, .22), p(500, 200, 84, .15, .14)], .24, wide=U); m.tube('body', [p(968, 176, 48, .20, .15), p(1014, 182, 50, .22, .17), p(1062, 178, 44, .16, .13)], .22, wide=U)      # shoulder and hip muscle
    m.tube('body', [p(330, 122, 40, .10, .10), p(480, 100, 50, .13, .13), p(640, 100, 48, .13, .13), p(860, 108, 38, .12, .11), p(1100, 114, 26, .10, .08)], .30, wide=U, n=120)      # long back muscle


def flipper(m, g, B, k):
    """A broad paddle: thick rounded front edge, a stout short arm, five fingers showing a little."""
    W = chord(B); m.group(g, k); m.tube(g, B, 0, wide=W, n=150)
    f = B.copy(); f[:, :3] += W * (B[:, 3] * .58)[:, None]; f[:, 3] = B[:, 3] * .40; f[:, 4] = np.minimum(B[:, 4] * 1.18, B[:, 3] * .40); f[-1, 3:] *= .5; m.tube(g, f[1:], .07, wide=W[1:], n=140)


def add_flippers(m):
    flipper(m, 'fore', FORE, .20); flipper(m, 'hind', HIND, .17)
    m.claws.append(((0, .05, 2.0), (1, 0, 0), (1, 0, -.1), .012, .004, .004, 'claw'))      # fingers wrapped in one paddle, no claws outside; the shared steps expect one, so a speck sits hidden in the trunk


def blade(A, B):
    """For points: share of the way along a paddle 0..1, and place across it, -1 back edge .. 1 front edge."""
    from sdf import bez
    from scipy.spatial import cKDTree
    c = bez(B, 200); w = chord(c); d, i = cKDTree(c[:, :3]).query(A); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c[:, :3], axis=0), axis=1))]; return s[i] / s[-1], np.clip(((A - c[i, :3]) * w[i]).sum(1) / c[i, 3], -1.1, 1.1)
