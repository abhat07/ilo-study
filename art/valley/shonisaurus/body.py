"""Shonisaurus trunk, long tail with a low fluke and four long narrow flippers, swimming level. World: x forward (0 = middle of the trunk), y left, z up; the middle of the trunk is 2 up, clear of the pipeline's floor.
Sculpted at two thirds of life size (LIFE), so that blends, skin and texture come out right beside the Ichthyosaurus it was reshaped from; rig.py enlarges the finished file.
Outline measured on a scaled skeletal after Kosch 1990 (docs/valley-refs/shonisaurus), 13.9 m long, with the belly drawn in: the pot-bellied drawings are out of date. No back fin (Bindellini and others 2024). All tables are in life-size millimetres: p back from the snout tip, q up from the middle line."""
import numpy as np
from quad import spine, BODY

LIFE = 1.5
K, MID = .001 / LIFE, 5600
X, Z = lambda p: (MID - np.asarray(p, float)) * K, lambda q: 2 + np.asarray(q, float) * K
at = lambda p, top, bot, hw: (float(X(p)), 0, float(Z((top + bot) / 2)), (top - bot) / 2 * K, hw * K)      # a point of a tube: half-depth, half-width

# along, top, bottom, half-width
_T = [(2750, 620, -115, 345), (3000, 680, -190, 410), (3350, 760, -330, 495), (3800, 855, -520, 585), (4300, 930, -690, 665), (4900, 985, -825, 725), (5600, 1005, -890, 745), (6300, 995, -880, 730), (7000, 965, -810, 685), (7700, 925, -690, 610), (8400, 880, -535, 515), (9000, 840, -365, 420), (9600, 800, -160, 330), (10200, 765, 50, 250), (10700, 735, 175, 200), (11200, 700, 242, 152), (11700, 662, 290, 104), (12200, 600, 330, 56)]
TRUNK = np.array([(X(p), Z(t), Z(b), w * K) for p, t, b, w in _T])
TSEC = {-4.: [(.38, .965), (.72, .84), (.95, .63), (1.0, .47), (.78, .18), (.38, .032)], 4.: [(.36, .965), (.70, .84), (.94, .63), (1.0, .48), (.76, .18), (.36, .03)]}
TAIL = [at(9900, 700, 0, 200), at(10600, 735, 180, 205), at(11200, 705, 235, 165), at(11700, 680, 262, 138), at(12100, 650, 262, 115), at(12450, 590, 230, 95), at(12750, 500, 170, 80), at(13000, 400, 100, 66), at(13200, 290, 60, 50), at(13380, 170, 0, 30)]      # the backbone bends down gently into the lower lobe


def fin(rows):
    """Height, front edge, back edge, half thickness -> tube points whose wide axis lies across the fin."""
    r = np.array(rows, float); c = np.c_[(r[:, 1] + r[:, 2]) / 2, r[:, 0]]; t = np.gradient(c, axis=0); s = np.abs(t[:, 1]) / np.linalg.norm(t, axis=1)
    return np.array([(float(X(a)), 0, float(Z(b)), h * k * K, w * K) for (a, b), h, k, w in zip(c, (r[:, 2] - r[:, 1]) / 2, s, r[:, 3])])


UPPER = fin([(470, 12080, 13010, 78), (600, 12190, 13040, 62), (735, 12370, 13055, 48), (860, 12560, 13075, 36), (970, 12720, 13115, 26), (1070, 12870, 13160, 17), (1140, 12980, 13200, 10), (1175, 13060, 13215, 6), (1190, 13110, 13205, 3.5)])
LOWER = np.array([(float(X(p)), 0, float(Z(q)), c * K, t * K) for p, q, c, t in ((12250, 440, 150, 70), (12600, 372, 205, 62), (12950, 250, 212, 50), (13250, 118, 176, 38), (13520, -18, 130, 27), (13730, -130, 84, 17), (13880, -214, 40, 9), (13945, -252, 13, 4.5))])      # along, height, half chord, half thickness


def flip(root, L, d0, d1, chord=1.):
    """A long narrow flipper of true length L from its root (p, q, out), turning from direction d0 to d1 (back, up, out): along, half chord, half thickness."""
    T = [(0, 190, 120), (.10, 165, 88), (.24, 178, 64), (.40, 196, 48), (.56, 192, 36), (.72, 164, 26), (.87, 112, 17), (.96, 54, 10), (1., 13, 6)]; s = np.linspace(0, 1, 201); d = np.outer(1 - s, d0) + np.outer(s, d1); d /= np.linalg.norm(d, axis=1)[:, None]; P = np.array(root, float) + np.r_[[[0, 0, 0]], np.cumsum((d[1:] + d[:-1]) / 2, axis=0) / 200] * L
    return np.array([(float(X(p[0])), p[2] * K, float(Z(p[1])), c * chord * K, t * K) for a, c, t in T for p in [P[round(a * 200)]]])


# fore and hind flippers are much the same size, unlike those of later ichthyosaurs
FORE, HIND = flip((3800, -250, 430), 2400, (.42, -.52, .74), (.86, -.42, .36)), flip((8950, -110, 250), 2300, (.42, -.52, .74), (.88, -.42, .32), .92)
SHO, ELB, WRI, HIP, KNE, ANK = FORE[0, :3], FORE[2, :3], FORE[3, :3], HIND[0, :3], HIND[2, :3], HIND[3, :3]
SPINE = np.array([(X(a), Z(b)) for a, b in ((2800, 420), (3600, 520), (4600, 600), (5600, 620), (6600, 610), (7600, 580), (8600, 540), (9600, 490), (10600, 470), (11600, 470), (12100, 455), (12750, 335), (13250, 155), (13650, -20), (13920, -140))])      # the backbone itself


def chord(B):
    """Direction across each paddle, towards its front edge: halfway between level and upright, so its face shows from the side."""
    t = np.gradient(B[:, :3], axis=0); t /= np.linalg.norm(t, axis=1)[:, None]; u = lambda a: a / np.linalg.norm(a, axis=1)[:, None]; return u(.55 * u(np.c_[t[:, 1], -t[:, 0], 0 * t[:, 0]]) + .45 * u(np.c_[-t[:, 2], 0 * t[:, 0], t[:, 0]]))


def add_trunk(m):
    U = (0, 0, 1); m.group('body', .13); m.vol('body', spine(TRUNK, TSEC, .012), rot=BODY); m.tube('body', np.array(TAIL), .10, wide=U, n=240)
    for f, k in ((UPPER, .13), (LOWER, .06)):
        g = np.gradient(f[:, [0, 2]], axis=0); g /= np.linalg.norm(g, axis=1)[:, None]; m.tube('body', f, k, wide=np.c_[g[:, 1], 0 * g[:, 0], -g[:, 0]] * np.sign(f[-1, 2] - f[0, 2]), n=160)
    p = lambda p_, q, hw, a, b: (float(X(p_)), hw * K, float(Z(q)), a, b)
    m.tube('body', [p(3250, 90, 270, .15, .12), p(3750, -130, 420, .22, .18), p(4250, -230, 480, .20, .17), p(4900, -240, 470, .10, .10)], .26, wide=U); m.tube('body', [p(8200, 80, 330, .10, .10), p(8950, -40, 275, .19, .15), p(9800, 180, 150, .10, .07)], .24, wide=U)      # shoulder and hip muscle


def flipper(m, g, B, k):
    """A long narrow paddle: thick rounded front edge, a short arm, long rows of finger bones."""
    W = chord(B); m.group(g, k); m.tube(g, B, 0, wide=W, n=150)
    f = B.copy(); f[:, :3] += W * (B[:, 3] * .56)[:, None]; f[:, 3] = B[:, 3] * .42; f[:, 4] = np.minimum(B[:, 4] * 1.12, B[:, 3] * .42); f[-1, 3:] *= .5; m.tube(g, f[1:], .07, wide=W[1:], n=140)


def add_flippers(m):
    flipper(m, 'fore', FORE, .17); flipper(m, 'hind', HIND, .15)
    m.claws.append(((0, .05, 2.0), (1, 0, 0), (1, 0, -.1), .012, .004, .004, 'claw'))      # no claws; the shared steps expect one, so a speck sits hidden in the trunk


def blade(A, B):
    """For points: share of the way along a paddle 0..1, and place across it, -1 back edge .. 1 front edge."""
    from sdf import bez
    from scipy.spatial import cKDTree
    c = bez(B, 200); w = chord(c); d, i = cKDTree(c[:, :3]).query(A); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c[:, :3], axis=0), axis=1))]; return s[i] / s[-1], np.clip(((A - c[i, :3]) * w[i]).sum(1) / c[i, 3], -1.1, 1.1)
