"""Archelon ischyros shell, trunk, neck, tail and four flippers, life size, lying on sand. World: x forward (0 = middle of the shell), y left, z up, metres.
Measured from Wieland's 1896 skeleton and the published totals for the largest one: 4.6 m from beak to tail, shell about 2.35 m long and nearly as wide, flippers over 4 m across."""
import numpy as np
from quad import spine, BODY
from skin import smoothstep as S

# x, top, bottom, half-width
SHELL = np.array([[1.17, .63, .52, .22], [1.11, .71, .47, .44], [1.0, .785, .42, .64], [.80, .875, .365, .855], [.50, .955, .31, 1.0], [.20, .985, .28, 1.045], [-.20, .965, .25, .99], [-.60, .875, .225, .83], [-.90, .75, .21, .61], [-1.12, .61, .21, .36], [-1.25, .49, .23, .16]])
SSEC = {-1.17: [(.40, .96), (.74, .80), (.95, .52), (1.0, .30), (.72, .04)], -.2: [(.34, .955), (.70, .775), (.935, .42), (1.0, .17), (.74, .03)], 1.25: [(.36, .95), (.72, .76), (.94, .42), (1.0, .20), (.70, .03)]}
TRUNK = np.array([[1.16, .55, .24, .26], [1.0, .62, .13, .50], [.8, .74, .065, .68], [.5, .86, .035, .80], [.0, .87, .025, .82], [-.5, .78, .035, .68], [-.85, .64, .065, .48], [-1.12, .49, .115, .27], [-1.25, .42, .15, .17]])
TSEC = {-1.16: [(.42, .95), (.80, .78), (1.0, .48), (.86, .18), (.46, .03)], 0.: [(.42, .95), (.80, .78), (1.0, .42), (.90, .09), (.52, .01)], 1.25: [(.42, .95), (.80, .78), (1.0, .48), (.86, .18), (.46, .04)]}
NECK = np.array([(.85, .44, .27, .36), (1.10, .43, .230, .30), (1.32, .480, .236, .255), (1.55, .515, .222, .225), (1.75, .51, .190, .20)])      # x, z, half-depth, half-width
NECKLINE = NECK[1:, :2]
TAIL = [(-1.0, 0, .33, .22, .16), (-1.25, 0, .265, .145, .115), (-1.5, 0, .17, .085, .07), (-1.75, 0, .10, .048, .042), (-1.94, 0, .062, .020, .020)]

# joints of the flippers, and the blade: point, half chord, half thickness, direction of the chord
SHO, ELB, WRI, TIP = np.array([.80, .60, .42]), np.array([.80, 1.06, .37]), np.array([.62, 1.45, .245]), np.array([-.16, 2.13, .055])
HIP, KNE, ANK, HTIP = np.array([-.80, .40, .33]), np.array([-.98, .70, .28]), np.array([-1.18, .92, .175]), np.array([-1.72, 1.16, .05])
FORE = np.array([(.80, .48, .43, .21, .185), (.81, .80, .41, .205, .150), (.80, 1.08, .365, .215, .110), (.68, 1.38, .270, .255, .080), (.46, 1.67, .175, .275, .056), (.17, 1.93, .108, .235, .040), (-.08, 2.10, .072, .150, .028), (-.27, 2.20, .052, .060, .016), (-.33, 2.23, .048, .016, .010)])
HIND = np.array([(-.76, .32, .34, .20, .170), (-.90, .58, .30, .180, .125), (-1.05, .80, .235, .195, .085), (-1.24, .96, .165, .230, .056), (-1.46, 1.07, .105, .225, .040), (-1.64, 1.15, .070, .155, .028), (-1.75, 1.195, .050, .065, .016), (-1.81, 1.22, .046, .016, .010)])


def chord(B):
    """Level direction across each flipper, towards its front edge."""
    t = np.gradient(B[:, :2], axis=0); t /= np.linalg.norm(t, axis=1)[:, None]; return np.c_[t[:, 1], -t[:, 0], 0 * t[:, 0]]


def add_trunk(m):
    O, U = (0, 1, 0), (0, 0, 1); m.group('body', .10); m.vol('body', spine(TRUNK, TSEC, .008), rot=BODY)
    m.tube('body', np.array([(x, 0, z, b, a) for x, z, a, b in NECK]), .16, wide=O, n=120); m.tube('body', np.array(TAIL), .14, wide=O, n=120)
    m.tube('body', [(1.02, .34, .40, .16, .15), (.86, .56, .42, .20, .18), (.70, .72, .40, .15, .15)], .16, wide=U); m.tube('body', [(-.70, .30, .32, .17, .15), (-.92, .42, .30, .16, .14)], .14, wide=U)      # shoulder and hip under the shell
    m.tube('body', [(1.05, .10, .24, .10, .06), (1.35, .07, .255, .09, .06), (1.62, .05, .285, .07, .05)], .12, wide=O)                                                          # loose throat
    m.group('shell', .035); m.vol('shell', spine(SHELL, SSEC, .008), rot=BODY)


def flipper(m, g, B, bones, k):
    """A blade with a thick rounded front edge, muscle on the upper arm and the finger bones showing under the skin."""
    W = chord(B); m.group(g, k); m.tube(g, B, 0, wide=W, n=150)
    f = B.copy(); f[:, :3] += W * (B[:, 3] * .62)[:, None]; f[:, 3] = B[:, 3] * .36; f[:, 4] = np.minimum(B[:, 4] * 1.22, B[:, 3] * .36); f[-1, 3:] *= .5; m.tube(g, f[1:], .05, wide=W[1:], n=140)                      # front edge
    for a, b, r in bones: m.tube(g, [(*(a + (b - a) * t), q * r, q * r) for t, q in ((-.05, .9), (.2, 1.), (.55, .86), (1.02, 1.))], .07, wide=(0, 0, 1))


def add_flippers(m):
    flipper(m, 'fore', FORE, ((SHO, ELB, .125), (ELB, WRI, .074)), .11)
    flipper(m, 'hind', HIND, ((HIP, KNE, .115), (KNE, ANK, .075)), .10)
    for B, i, L in ((FORE, 3, .075), (HIND, 3, .060)): p, w = B[i], chord(B)[i]; m.claws.append((p[:3] + w * p[3] * .93, w * .7 + [-.5, .3, 0], w * .2 + [-.9, .4, -.2], L, .017, .014, 'claw'))      # one small claw on each front edge


def blade(A, B):
    """For points: share of the way along a flipper 0..1, and place across it, -1 back edge .. 1 front edge."""
    from sdf import bez
    c = bez(B, 200); w = chord(c); from scipy.spatial import cKDTree
    d, i = cKDTree(c[:, :2]).query(A[:, :2]); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c[:, :3], axis=0), axis=1))]; return s[i] / s[-1], np.clip(((A - c[i, :3]) * w[i]).sum(1) / c[i, 3], -1.1, 1.1)


half = lambda x: np.interp(x, SHELL[::-1, 0], SHELL[::-1, 3])
