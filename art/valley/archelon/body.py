"""Archelon ischyros shell, trunk, neck, tail and four flippers, life size, lying on sand. World: x forward (0 = middle of the shell), y left, z up, metres.
Ratios from the skeleton drawn from below in Abel 1919 (public domain; docs/valley-refs/archelon): shell nearly as wide as long (.96), skull .38 of the shell, fore flipper .76, span about twice the shell. With a 2.42 m shell that makes 4.35 m from beak to tail tip; the largest one known was about 4.6 m."""
import numpy as np
from quad import spine, BODY
from skin import smoothstep as S

# x, top, bottom, half-width
SHELL = np.array([[1.17, .60, .51, .26], [1.11, .65, .48, .50], [1.0, .70, .455, .74], [.80, .76, .43, .97], [.50, .81, .385, 1.10], [.20, .83, .34, 1.14], [-.20, .82, .31, 1.09], [-.60, .75, .30, .93], [-.90, .65, .30, .69], [-1.12, .53, .28, .41], [-1.25, .43, .27, .18]])
SSEC = {-1.17: [(.40, .96), (.74, .80), (.95, .52), (1.0, .30), (.72, .04)], -.2: [(.34, .955), (.70, .775), (.935, .42), (1.0, .17), (.74, .03)], 1.25: [(.36, .95), (.72, .76), (.94, .42), (1.0, .20), (.70, .03)]}
TRUNK = np.array([[1.16, .50, .20, .28], [1.0, .57, .11, .54], [.8, .65, .055, .74], [.5, .71, .03, .86], [.0, .73, .022, .90], [-.5, .66, .03, .74], [-.85, .55, .06, .52], [-1.12, .44, .11, .29], [-1.25, .38, .14, .18]])
TSEC = {-1.16: [(.42, .95), (.80, .78), (1.0, .48), (.86, .18), (.46, .03)], 0.: [(.42, .95), (.80, .78), (1.0, .42), (.90, .09), (.52, .01)], 1.25: [(.42, .95), (.80, .78), (1.0, .48), (.86, .18), (.46, .04)]}
NECK = np.array([(.85, .33, .20, .34), (1.10, .365, .215, .30), (1.32, .455, .240, .260), (1.55, .500, .235, .230), (1.75, .50, .190, .20)])      # x, z, half-depth, half-width
NECKLINE = NECK[1:, :2]
TAIL = [(-1.0, 0, .33, .22, .16), (-1.25, 0, .265, .145, .115), (-1.5, 0, .17, .085, .07), (-1.75, 0, .10, .048, .042), (-1.94, 0, .062, .020, .020)]

# joints of the flippers, and the blade: point, half chord, half thickness, direction of the chord
SHO, ELB, WRI, TIP = np.array([.92, .60, .32]), np.array([.93, 1.06, .278]), np.array([.73, 1.45, .195]), np.array([-.10, 2.16, .055])
HIP, KNE, ANK, HTIP = np.array([-.82, .40, .235]), np.array([-1.00, .72, .20]), np.array([-1.20, .95, .145]), np.array([-1.74, 1.19, .05])
FORE = np.array([(.92, .46, .32, .19, .150), (.94, .80, .30, .195, .125), (.92, 1.08, .275, .21, .100), (.79, 1.38, .215, .25, .076), (.56, 1.67, .150, .27, .055), (.27, 1.93, .100, .235, .040), (.02, 2.10, .070, .15, .028), (-.17, 2.20, .052, .06, .016), (-.23, 2.23, .048, .016, .010)])
HIND = np.array([(-.80, .32, .24, .19, .130), (-.94, .60, .215, .18, .105), (-1.09, .83, .175, .195, .076), (-1.27, .98, .130, .23, .054), (-1.49, 1.09, .090, .225, .040), (-1.67, 1.17, .065, .155, .028), (-1.78, 1.215, .050, .065, .016), (-1.84, 1.24, .046, .016, .010)])


def chord(B):
    """Level direction across each flipper, towards its front edge."""
    t = np.gradient(B[:, :2], axis=0); t /= np.linalg.norm(t, axis=1)[:, None]; return np.c_[t[:, 1], -t[:, 0], 0 * t[:, 0]]


def add_trunk(m):
    O, U = (0, 1, 0), (0, 0, 1); m.group('body', .10); m.vol('body', spine(TRUNK, TSEC, .008), rot=BODY)
    m.tube('body', np.array([(x, 0, z, b, a) for x, z, a, b in NECK]), .16, wide=O, n=120); m.tube('body', np.array(TAIL), .14, wide=O, n=120)
    m.tube('body', [(1.04, .30, .33, .15, .15), (.92, .52, .32, .17, .17), (.80, .68, .30, .14, .14)], .14, wide=U); m.tube('body', [(-.72, .30, .25, .14, .14), (-.92, .44, .24, .13, .13)], .14, wide=U)      # shoulder and hip under the shell
    m.tube('body', [(1.05, 0, .19, .14, .06), (1.35, 0, .225, .12, .05), (1.70, 0, .33, .03, .02)], .12, wide=O)                                                          # loose throat


def add_shell(m):
    """After the limbs, so its edge stays crisp over them."""
    m.group('shell', .028); m.vol('shell', spine(SHELL, SSEC, .008), rot=BODY)


def flipper(m, g, B, bones, k):
    """A blade with a thick rounded front edge, muscle on the upper arm and the finger bones showing under the skin."""
    W = chord(B); m.group(g, k); m.tube(g, B, 0, wide=W, n=150)
    f = B.copy(); f[:, :3] += W * (B[:, 3] * .62)[:, None]; f[:, 3] = B[:, 3] * .36; f[:, 4] = np.minimum(B[:, 4] * 1.22, B[:, 3] * .36); f[-1, 3:] *= .5; m.tube(g, f[1:], .05, wide=W[1:], n=140)                      # front edge
    for a, b, r in bones: m.tube(g, [(*(a + (b - a) * t), q * r, q * r) for t, q in ((-.05, .9), (.2, 1.), (.55, .86), (1.02, 1.))], .07, wide=(0, 0, 1))


def add_flippers(m):
    flipper(m, 'fore', FORE, ((SHO, ELB, .095), (ELB, WRI, .062)), .11)
    flipper(m, 'hind', HIND, ((HIP, KNE, .085), (KNE, ANK, .058)), .10)
    for B, i, L in ((FORE, 3, .075), (HIND, 3, .060)): p, w = B[i], chord(B)[i]; m.claws.append((p[:3] + w * p[3] * .93, w * .7 + [-.5, .3, 0], w * .2 + [-.9, .4, -.2], L, .017, .014, 'claw'))      # one small claw on each front edge


def blade(A, B):
    """For points: share of the way along a flipper 0..1, and place across it, -1 back edge .. 1 front edge."""
    from sdf import bez
    c = bez(B, 200); w = chord(c); from scipy.spatial import cKDTree
    d, i = cKDTree(c[:, :2]).query(A[:, :2]); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c[:, :3], axis=0), axis=1))]; return s[i] / s[-1], np.clip(((A - c[i, :3]) * w[i]).sum(1) / c[i, 3], -1.1, 1.1)


half = lambda x: np.interp(x, SHELL[::-1, 0], SHELL[::-1, 3])
