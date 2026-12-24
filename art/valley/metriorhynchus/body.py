"""Metriorhynchus trunk, long tail with its fluke, small front paddles and large hind ones, swimming level. World: x forward (0 = middle of the trunk), y left, z up; the middle of the trunk is 2 up, clear of the pipeline's floor.
Sculpted at three times life size (LIFE), like the Ichthyosaurus it was reshaped from; rig.py shrinks the finished file.
Outline measured by pixel scan on LiterallyMiguel's skeletal of NHMUK PV R 2054 (CC BY 4.0; docs/valley-refs/metriorhynchus), scaled to 3.0 m. All tables are in life-size millimetres: p back from the snout tip, q up from the line of the drawing."""
import numpy as np
from quad import spine, BODY

LIFE = 1 / 3
K, MID = .003, 1230
X, Z = lambda p: (MID - np.asarray(p, float)) * K, lambda q: 2 + np.asarray(q, float) * K
at = lambda p, top, bot, hw: (float(X(p)), 0, float(Z((top + bot) / 2)), (top - bot) / 2 * K, hw * K)      # a point of a tube: half-depth, half-width

# along, top, bottom, half-width; the belly is drawn through where a limb hides it
_T = [(470, 40, -40, 40), (540, 66, -60, 66), (620, 84, -90, 86), (700, 92, -110, 97), (780, 95, -127, 102), (860, 99, -142, 111), (940, 105, -153, 124), (1020, 111, -161, 135), (1100, 117, -165, 141), (1200, 123, -166, 143), (1300, 127, -161, 140), (1380, 129, -152, 134), (1460, 130, -140, 125), (1540, 128, -128, 113), (1620, 122, -116, 98), (1700, 110, -100, 82), (1780, 90, -80, 64), (1860, 62, -54, 44), (1930, 34, -26, 24)]
TRUNK = np.array([(X(p), Z(t), Z(b), w * K) for p, t, b, w in _T])
TSEC = {-3.: [(.40, .965), (.74, .83), (.96, .60), (1.0, .44), (.78, .17), (.40, .032)], 3.: [(.40, .965), (.74, .84), (.96, .62), (1.0, .46), (.78, .17), (.40, .03)]}
TAIL = [at(1480, 78, -74, 58), at(1580, 106, -98, 80), at(1680, 122, -108, 87), at(1780, 122, -105, 81), at(1880, 118, -96, 76), at(2020, 111, -83, 71), at(2180, 97, -67, 64), at(2340, 80, -50, 56), at(2480, 73, -32, 48), at(2580, 71, -21, 40), at(2640, 68, -17, 35), at(2700, 56, -36, 27), at(2753, 10, -70, 18), at(2814, -80, -148, 13), at(2875, -148, -202, 9), at(2920, -190, -226, 5.5), at(2952, -218, -238, 3.2), at(2980, -240, -250, 1.5)]      # the backbone bends down into the lower lobe


def fin(rows):
    """Height, front edge, back edge, half thickness -> tube points whose wide axis lies across the fin."""
    r = np.array(rows, float); c = np.c_[(r[:, 1] + r[:, 2]) / 2, r[:, 0]]; t = np.gradient(c, axis=0); s = np.abs(t[:, 1]) / np.linalg.norm(t, axis=1)
    return np.array([(float(X(a)), 0, float(Z(b)), h * k * K, w * K) for (a, b), h, k, w in zip(c, (r[:, 2] - r[:, 1]) / 2, s, r[:, 3])])


UPPER = fin([(10, 2645, 2784, 22), (45, 2652, 2791, 19), (78, 2664, 2799, 16), (102, 2682, 2805, 13.5), (126, 2703, 2809, 11), (149, 2727, 2814, 8.8), (170, 2752, 2820, 6.8), (188, 2778, 2827, 4.8), (201, 2801, 2832, 3.4), (210, 2818, 2835, 2.2), (215, 2828, 2836, 1.4)])      # no bones in it: known only as skin outlines on a few slabs
LOWER = fin([(35, 2652, 2784, 20), (-10, 2672, 2796, 17), (-55, 2706, 2823, 14.5), (-96, 2740, 2851, 13), (-132, 2768, 2876, 11.5), (-163, 2797, 2901, 10), (-190, 2828, 2930, 8), (-212, 2862, 2958, 6), (-228, 2894, 2979, 4.4), (-240, 2926, 2992, 3), (-248, 2956, 2999, 2), (-252, 2978, 3000, 1.3)])


def _p(p, q, hw, c, t): return (float(X(p)), hw * K, float(Z(q)), c * K, t * K)
# paddles: along, height, distance out, half chord, half thickness. The bones keep their lengths; the pose, held out and down, is chosen so the hind pair stays clear of the swinging tail
FORE = np.array([_p(775, -78, 82, 36, 32), _p(800, -94, 108, 33, 21), _p(828, -109, 134, 36, 15), _p(858, -123, 157, 41, 11.5), _p(890, -136, 179, 41, 8.5), _p(918, -146, 197, 32, 6), _p(938, -153, 209, 25, 4.4), _p(954, -158, 216, 17, 3.2), _p(965, -161, 221, 9, 2.2), _p(971, -163, 224, 3, 1.3)])
HIND = np.array([_p(1600, -72, 78, 60, 52), _p(1640, -106, 120, 47, 36), _p(1680, -141, 165, 38, 25), _p(1718, -173, 206, 35, 18), _p(1762, -200, 234, 39, 13.5), _p(1808, -224, 256, 46, 10.5), _p(1862, -248, 280, 49, 8), _p(1914, -268, 301, 43, 5.8), _p(1950, -281, 315, 35, 4.6), _p(1976, -290, 324, 24, 3.4), _p(1993, -296, 330, 13, 2.3), _p(2002, -299, 333, 4, 1.4)])
SHO, ELB, WRI, HIP, KNE, ANK = FORE[0, :3], FORE[2, :3], FORE[3, :3], HIND[0, :3], HIND[3, :3], HIND[4, :3]
SPINE = np.array([(X(a), Z(b)) for a, b in ((560, 24), (671, 31), (916, 55), (1283, 86), (1590, 61), (1896, 37), (2263, 28), (2570, 33), (2686, 18), (2753, -31), (2814, -116), (2875, -178), (2974, -239))])      # the backbone itself


def chord(B):
    """Level direction across each paddle, towards its front edge."""
    t = np.gradient(B[:, :2], axis=0); t /= np.linalg.norm(t, axis=1)[:, None]; return np.c_[t[:, 1], -t[:, 0], 0 * t[:, 0]]


def add_trunk(m):
    U = (0, 0, 1); m.group('body', .13); m.vol('body', spine(TRUNK, TSEC, .012), rot=BODY); m.tube('body', np.array(TAIL), .10, wide=U, n=300)
    for f, k in ((UPPER, .13), (LOWER, .07)):
        g = np.gradient(f[:, [0, 2]], axis=0); g /= np.linalg.norm(g, axis=1)[:, None]; m.tube('body', f, k, wide=np.c_[g[:, 1], 0 * g[:, 0], -g[:, 0]] * np.sign(f[-1, 2] - f[0, 2]), n=160)
    p = lambda p_, q, hw, a, b: (float(X(p_)), hw * K, float(Z(q)), a, b)
    m.tube('body', [p(640, -36, 48, .09, .08), p(710, -46, 60, .13, .11), p(775, -72, 72, .17, .14), p(840, -84, 86, .15, .12), p(920, -78, 92, .10, .08), p(1000, -70, 90, .06, .05)], .20, wide=U); m.tube('body', [p(1500, -50, 72, .18, .13), p(1590, -64, 70, .23, .18), p(1690, -56, 60, .20, .14), p(1810, -36, 36, .12, .08), p(1910, -20, 14, .05, .04), p(2000, -8, 2, .015, .015)], .24, wide=U)      # shoulder and hip muscle; the hip one runs on into the tail


def flipper(m, g, B, k):
    """A broad paddle: thick rounded front edge, a short arm and five fingers in one skin."""
    W = chord(B); m.group(g, k); m.tube(g, B, 0, wide=W, n=150)
    f = B.copy(); f[:, :3] += W * (B[:, 3] * .56)[:, None]; f[:, 3] = B[:, 3] * .42; f[:, 4] = np.minimum(B[:, 4] * 1.12, B[:, 3] * .42); f[-1, 3:] *= .5; m.tube(g, f[1:], .07, wide=W[1:], n=140)


def add_flippers(m):
    flipper(m, 'fore', FORE, .12); flipper(m, 'hind', HIND, .20)
    m.claws.append(((0, .05, 2.0), (1, 0, 0), (1, 0, -.1), .012, .004, .004, 'claw'))      # no claws; the shared steps expect one, so a speck sits hidden in the trunk


def blade(A, B):
    """For points: share of the way along a paddle 0..1, and place across it, -1 back edge .. 1 front edge."""
    from sdf import bez
    from scipy.spatial import cKDTree
    c = bez(B, 200); w = chord(c); d, i = cKDTree(c[:, :3]).query(A); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c[:, :3], axis=0), axis=1))]; return s[i] / s[-1], np.clip(((A - c[i, :3]) * w[i]).sum(1) / c[i, 3], -1.1, 1.1)
