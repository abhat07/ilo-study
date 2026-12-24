"""Ichthyosaurus trunk, tail with its upright fluke, back fin and four paddles, swimming level. World: x forward (0 = middle of the trunk), y left, z up; the middle of the trunk is 2 up, clear of the pipeline's floor.
Sculpted at three times life size (LIFE), so that skin, eyes and texture come out right beside the Mosasaurus it was reshaped from; rig.py shrinks the finished file.
Outline measured on Red Natters' skeletal (CC BY-SA 4.0; docs/valley-refs/ichthyosaurus), a young animal, stretched to the adult lengths of NHMUK OR2013 (Lomax and Sachs 2017). All tables are in life-size millimetres: p back from the snout tip, q up from the middle line."""
import numpy as np
from quad import spine, BODY

LIFE = 1 / 3
K, MID = .003, 1050
X, Z = lambda p: (MID - np.asarray(p, float)) * K, lambda q: 2 + np.asarray(q, float) * K
at = lambda p, top, bot, hw: (float(X(p)), 0, float(Z((top + bot) / 2)), (top - bot) / 2 * K, hw * K)      # a point of a tube: half-depth, half-width

# along, top, bottom, half-width
_T = [(425, 90, -84, 78), (470, 116, -100, 94), (530, 147, -122, 111), (610, 180, -154, 132), (700, 204, -187, 157), (800, 230, -218, 180), (910, 243, -238, 195), (1030, 246, -247, 197), (1160, 242, -249, 191), (1300, 226, -245, 176), (1430, 202, -236, 157), (1550, 173, -216, 133), (1670, 137, -178, 107), (1780, 104, -135, 83), (1880, 80, -96, 63), (1960, 66, -68, 48), (2010, 48, -44, 28)]
TRUNK = np.array([(X(p), Z(t), Z(b), w * K) for p, t, b, w in _T])
TSEC = {-3.: [(.38, .965), (.72, .84), (.95, .63), (1.0, .47), (.78, .18), (.38, .032)], 3.: [(.36, .965), (.70, .84), (.94, .63), (1.0, .48), (.76, .18), (.36, .03)]}
TAIL = [at(1500, 70, -120, 60), at(1640, 112, -150, 88), at(1780, 99, -130, 80), at(1890, 77, -92, 60), at(1970, 63, -65, 45), at(2050, 54, -46, 34), at(2130, 49, -32, 27), at(2200, 46, -28, 22.5), at(2252, 20, -44, 18.5), at(2290, -28, -76, 15), at(2332, -77, -115, 11.5), at(2374, -136, -164, 8), at(2408, -184, -202, 5)]      # the backbone bends down into the lower lobe


def fin(rows):
    """Height, front edge, back edge, half thickness -> tube points whose wide axis lies across the fin."""
    r = np.array(rows, float); c = np.c_[(r[:, 1] + r[:, 2]) / 2, r[:, 0]]; t = np.gradient(c, axis=0); s = np.abs(t[:, 1]) / np.linalg.norm(t, axis=1)
    return np.array([(float(X(a)), 0, float(Z(b)), h * k * K, w * K) for (a, b), h, k, w in zip(c, (r[:, 2] - r[:, 1]) / 2, s, r[:, 3])])


UPPER = fin([(0, 2150, 2360, 24), (50, 2205, 2378, 20), (105, 2262, 2398, 15.5), (170, 2330, 2434, 11.5), (235, 2402, 2482, 8), (290, 2470, 2530, 5.4), (325, 2524, 2564, 3.4), (338, 2552, 2578, 2.2), (345, 2571, 2581, 1.2)])
LOWER = fin([(20, 2160, 2358, 23), (-30, 2204, 2372, 19.5), (-85, 2254, 2394, 15.5), (-150, 2314, 2428, 11.5), (-215, 2384, 2474, 8), (-270, 2452, 2524, 5.4), (-306, 2510, 2562, 3.4), (-322, 2546, 2580, 2.2), (-329, 2566, 2580, 1.2)])
DORSAL = fin([(170, 1090, 1470, 40), (225, 1140, 1446, 29), (275, 1196, 1424, 21), (325, 1244, 1408, 15.5), (370, 1290, 1400, 11), (403, 1322, 1404, 8), (424, 1346, 1410, 5.5), (434, 1364, 1409, 4), (441, 1382, 1402, 2.4)])


def _p(p, q, hw, c, t): return (float(X(p)), hw * K, float(Z(q)), c * K, t * K)
# paddles: along, height, distance out, half chord, half thickness
FORE = np.array([_p(682, -112, 118, 58, 44), _p(712, -146, 154, 58, 31), _p(748, -184, 190, 66, 22.5), _p(792, -224, 228, 74, 17.5), _p(840, -262, 264, 75, 13), _p(886, -294, 296, 64, 9), _p(922, -316, 318, 42, 6), _p(940, -326, 328, 20, 3.8), _p(946, -329, 331, 8, 2.6)])
HIND = np.array([_p(1590, -140, 72, 38, 27), _p(1612, -166, 98, 34, 18), _p(1640, -194, 124, 38, 13.5), _p(1672, -222, 150, 37, 10), _p(1702, -246, 172, 28, 7), _p(1722, -262, 186, 16, 4.4), _p(1729, -267, 191, 7, 3.)])
SHO, ELB, WRI, HIP, KNE, ANK = FORE[0, :3], FORE[2, :3], FORE[3, :3], HIND[0, :3], HIND[2, :3], HIND[3, :3]
SPINE = np.array([(X(a), Z(b)) for a, b in ((500, 60), (700, 110), (900, 138), (1100, 142), (1300, 128), (1500, 98), (1700, 58), (1900, 24), (2100, 12), (2200, 6), (2290, -50), (2371, -150), (2460, -243), (2565, -315))])      # the backbone itself


def chord(B):
    """Level direction across each paddle, towards its front edge."""
    t = np.gradient(B[:, :2], axis=0); t /= np.linalg.norm(t, axis=1)[:, None]; return np.c_[t[:, 1], -t[:, 0], 0 * t[:, 0]]


def add_trunk(m):
    U = (0, 0, 1); m.group('body', .13); m.vol('body', spine(TRUNK, TSEC, .012), rot=BODY); m.tube('body', np.array(TAIL), .10, wide=U, n=240)
    for f, k in ((UPPER, .07), (LOWER, .06), (DORSAL, .12)):
        g = np.gradient(f[:, [0, 2]], axis=0); g /= np.linalg.norm(g, axis=1)[:, None]; m.tube('body', f, k, wide=np.c_[g[:, 1], 0 * g[:, 0], -g[:, 0]] * np.sign(f[-1, 2] - f[0, 2]), n=160)
    p = lambda p_, q, hw, a, b: (float(X(p_)), hw * K, float(Z(q)), a, b)
    m.tube('body', [p(610, -50, 74, .20, .15), p(690, -84, 100, .23, .19), p(790, -92, 116, .21, .18), p(900, -84, 118, .13, .12)], .24, wide=U); m.tube('body', [p(1520, -96, 66, .19, .14), p(1596, -118, 62, .20, .15), p(1690, -106, 48, .15, .11)], .22, wide=U)      # shoulder and hip muscle


def flipper(m, g, B, k):
    """A broad paddle: thick rounded front edge, a stout short arm, wide and packed with finger bones."""
    W = chord(B); m.group(g, k); m.tube(g, B, 0, wide=W, n=150)
    f = B.copy(); f[:, :3] += W * (B[:, 3] * .56)[:, None]; f[:, 3] = B[:, 3] * .42; f[:, 4] = np.minimum(B[:, 4] * 1.12, B[:, 3] * .42); f[-1, 3:] *= .5; m.tube(g, f[1:], .07, wide=W[1:], n=140)


def add_flippers(m):
    flipper(m, 'fore', FORE, .17); flipper(m, 'hind', HIND, .13)
    m.claws.append(((0, .05, 2.0), (1, 0, 0), (1, 0, -.1), .012, .004, .004, 'claw'))      # no claws; the shared steps expect one, so a speck sits hidden in the trunk


def blade(A, B):
    """For points: share of the way along a paddle 0..1, and place across it, -1 back edge .. 1 front edge."""
    from sdf import bez
    from scipy.spatial import cKDTree
    c = bez(B, 200); w = chord(c); d, i = cKDTree(c[:, :3]).query(A); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c[:, :3], axis=0), axis=1))]; return s[i] / s[-1], np.clip(((A - c[i, :3]) * w[i]).sum(1) / c[i, 3], -1.1, 1.1)
