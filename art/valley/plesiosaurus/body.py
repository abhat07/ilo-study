"""Plesiosaurus dolichodeirus trunk, neck, tail and four flippers, swimming level. World: x forward (0 = half way between shoulder and hip), y left, z up; the middle of the trunk is 2 up, clear of the pipeline's floor.
Sculpted at three times life size (LIFE), so that skin, eyes and texture come out right beside the Elasmosaurus it was reshaped from; rig.py shrinks the finished file.
Outline between Slate Weasel's (public domain) and the plumper one of its relative Seeleyosaurus (Zhao 2026, PeerJ, CC BY); shoulder, hip and flipper lengths from the first complete skeleton (NHMUK OR 22656). See docs/valley-refs/plesiosaurus. All tables are in life-size millimetres: p back from the snout tip, q up from the middle line."""
import numpy as np
from quad import spine, BODY

LIFE = 1 / 3
K, MID = .003, 2050
X, Z = lambda p: (MID - np.asarray(p, float)) * K, lambda q: 2 + np.asarray(q, float) * K

# along, top, bottom, half-width
_T = [(1240, 66, -30, 38), (1360, 122, -84, 90), (1480, 150, -124, 128), (1600, 168, -154, 158), (1720, 181, -177, 180), (1850, 190, -196, 194), (1980, 194, -206, 200), (2100, 191, -206, 199), (2230, 181, -193, 188), (2360, 163, -168, 168), (2490, 138, -134, 138), (2620, 108, -98, 104), (2740, 72, -64, 65), (2840, 30, -34, 26)]
TRUNK = np.array([(X(p), Z(t), Z(b), w * K) for p, t, b, w in _T])
TSEC = {-2.4: [(.42, .95), (.80, .78), (1.0, .50), (.82, .20), (.44, .04)], 0.: [(.33, .955), (.69, .81), (.97, .50), (.98, .25), (.66, .035)], 2.4: [(.40, .95), (.80, .78), (1.0, .48), (.86, .18), (.46, .035)]}      # narrow back, flat belly, as deep as wide: Seeleyosaurus and Plesiopterys in Zhao 2026, figure 4
_N = [(275, 40, 51, 47), (400, 40, 56, 52), (600, 38, 64, 59), (800, 35, 73, 67), (1000, 31, 85, 78), (1180, 26, 101, 94), (1360, 18, 123, 113), (1520, 8, 146, 134), (1660, 0, 158, 144)]      # along, middle, half-depth, half-width
NECK = np.array([(X(p), Z(q), a * K, b * K) for p, q, a, b in _N])[::-1]
NECKLINE = NECK[:, :2]
tube = lambda rows: np.array([(float(X(p)), 0, float(Z(q)), a * K, b * K) for p, q, a, b in rows])
TAIL = tube([(2360, -2, 128, 130), (2500, -2, 110, 102), (2660, 0, 88, 77), (2820, 3, 68, 55), (2960, 6, 52, 37), (3080, 8, 37, 23), (3190, 9, 22, 12), (3262, 9, 9, 6)])
FIN = tube([(2890, 6, 56, 15), (2970, 10, 72, 12.5), (3050, 14, 94, 10), (3115, 18, 108, 8), (3175, 18, 92, 6.5), (3228, 14, 60, 5), (3272, 9, 27, 3.6), (3300, 7, 7, 2.4)])


def _p(p, q, out, c, t): return (float(X(p)), out * K, float(Z(q)), c * K, t * K)
# flippers: along, height, distance out, half chord, half thickness. Long and narrow; the hind pair a little smaller
FORE = np.array([_p(1690, -72, 118, 62, 44), _p(1694, -94, 238, 45, 32), _p(1706, -118, 350, 58, 25), _p(1734, -140, 448, 74, 20), _p(1778, -162, 552, 77, 15.5), _p(1836, -183, 648, 63, 11), _p(1894, -200, 716, 39, 7.6), _p(1936, -210, 752, 18, 4.8), _p(1952, -214, 764, 6, 3.2)])
HIND = np.array([_p(2392, -62, 92, 52, 38), _p(2408, -82, 190, 38, 28), _p(2434, -102, 284, 48, 22), _p(2470, -121, 368, 62, 17.5), _p(2520, -140, 454, 64, 13.5), _p(2580, -157, 534, 52, 9.8), _p(2636, -170, 590, 32, 6.8), _p(2676, -178, 620, 15, 4.4), _p(2692, -181, 630, 5, 3.)])
SHO, ELB, WRI, HIP, KNE, ANK = np.array(_p(1690, -86, 158, 0, 0)[:3]), FORE[2, :3], FORE[3, :3], np.array(_p(2396, -74, 128, 0, 0)[:3]), HIND[2, :3], HIND[3, :3]


def chord(B):
    """Level direction across each flipper, towards its front edge."""
    t = np.gradient(B[:, :2], axis=0); t /= np.linalg.norm(t, axis=1)[:, None]; return np.c_[t[:, 1], -t[:, 0], 0 * t[:, 0]]


def add_trunk(m):
    U = (0, 0, 1); m.group('body', .14); m.vol('body', spine(TRUNK, TSEC, .011), rot=BODY)
    m.tube('body', np.array([(x, 0, z, a, b) for x, z, a, b in NECK]), .24, wide=U, n=200); m.tube('body', TAIL, .18, wide=U, n=130); m.tube('body', FIN, .040, wide=U, n=110)
    p = lambda p_, q, out, a, b: (float(X(p_)), out * K, float(Z(q)), a, b)
    m.tube('body', [p(1590, -54, 82, .20, .18), p(1680, -72, 116, .24, .20), p(1790, -66, 120, .19, .15)], .20, wide=U); m.tube('body', [p(2310, -46, 86, .19, .15), p(2400, -56, 94, .20, .16), p(2500, -46, 70, .15, .12)], .19, wide=U)      # shoulder and hip muscle


def flipper(m, g, B, bones, k):
    """A stiff wing: thick rounded front edge, upper arm round, the long rows of finger bones showing a little."""
    W = chord(B); m.group(g, k); m.tube(g, B, 0, wide=W, n=150)
    f = B.copy(); f[:, :3] += W * (B[:, 3] * .58)[:, None]; f[:, 3] = B[:, 3] * .40; f[:, 4] = np.minimum(B[:, 4] * 1.14, B[:, 3] * .40); f[-1, 3:] *= .5; m.tube(g, f[1:], .07, wide=W[1:], n=140)
    for a, b, r in bones: m.tube(g, [(*(a + (b - a) * t), q * r, q * r) for t, q in ((-.05, .95), (.2, 1.), (.55, .88), (1.02, .92))], .09, wide=(0, 0, 1))


def add_flippers(m):
    flipper(m, 'fore', FORE, ((SHO, ELB, .108),), .17); flipper(m, 'hind', HIND, ((HIP, KNE, .092),), .15)
    m.claws.append(((0, .05, 2.0), (1, 0, 0), (1, 0, -.1), .012, .004, .004, 'claw'))      # plesiosaurs had no claws; the shared steps expect one, so a speck sits hidden in the trunk


def blade(A, B):
    """For points: share of the way along a flipper 0..1, and place across it, -1 back edge .. 1 front edge."""
    from sdf import bez
    from scipy.spatial import cKDTree
    c = bez(B, 200); w = chord(c); d, i = cKDTree(c[:, :2]).query(A[:, :2]); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c[:, :3], axis=0), axis=1))]; return s[i] / s[-1], np.clip(((A - c[i, :3]) * w[i]).sum(1) / c[i, 3], -1.1, 1.1)
