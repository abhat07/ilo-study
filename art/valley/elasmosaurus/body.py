"""Elasmosaurus platyurus trunk, neck, tail and four flippers, life size, swimming level. World: x forward (0 = between shoulders and hips), y left, z up, metres; the middle of the trunk is 2 m up, clear of the pipeline's floor.
Lengths and depths from Slate Weasel's outlines (public domain; docs/valley-refs/elasmosaurus), drawn after Sachs, Kear & Everhart 2013: 10.3 m long, most of it neck (72 neck bones). Paddle bones from Riggs's figure in Williston 1914."""
import numpy as np
from quad import spine, BODY
from skin import smoothstep as S

# x, top, bottom, half-width
TRUNK = np.array([[2.05, 2.08, 1.95, .055], [1.8, 2.17, 1.86, .14], [1.5, 2.255, 1.755, .235], [1.2, 2.33, 1.66, .36], [.85, 2.385, 1.60, .47], [.4, 2.43, 1.555, .545], [-.05, 2.44, 1.55, .555], [-.5, 2.41, 1.585, .50], [-.95, 2.34, 1.66, .39], [-1.3, 2.235, 1.765, .255], [-1.6, 2.13, 1.87, .14], [-1.85, 2.05, 1.95, .05]])
TSEC = {-2.05: [(.42, .95), (.80, .78), (1.0, .50), (.82, .22), (.42, .05)], 0.: [(.36, .955), (.74, .80), (1.0, .46), (.88, .13), (.50, .015)], 1.85: [(.40, .95), (.80, .78), (1.0, .50), (.82, .22), (.42, .05)]}
NECK = np.array([(1.15, 2.0, .290, .27), (1.6, 2.01, .262, .236), (2.0, 2.025, .226, .202), (2.6, 2.04, .198, .176), (3.4, 2.05, .182, .161), (4.3, 2.06, .166, .147), (5.2, 2.068, .152, .134), (6.1, 2.075, .139, .122), (6.7, 2.082, .126, .112), (7.02, 2.088, .113, .104)])      # x, z, half-depth, half-width
NECKLINE = NECK[:, :2]
TAIL = [(-1.05, 0, 1.995, .27, .27), (-1.45, 0, 1.995, .212, .198), (-1.8, 0, 1.998, .158, .138), (-2.15, 0, 2.005, .112, .086), (-2.45, 0, 2.01, .074, .048), (-2.7, 0, 2.012, .042, .022), (-2.80, 0, 2.012, .014, .010)]
FIN = [(-2.26, 0, 2.02, .080, .032), (-2.40, 0, 2.03, .110, .024), (-2.53, 0, 2.04, .158, .017), (-2.63, 0, 2.038, .108, .013), (-2.74, 0, 2.03, .045, .010), (-2.82, 0, 2.025, .010, .007)]

# joints of the flippers, and the blade: point, half chord, half thickness
SHO, ELB, WRI, TIP = np.array([.74, .46, 1.735]), np.array([.735, .86, 1.62]), np.array([.69, 1.15, 1.535]), np.array([.57, 1.62, 1.40])
HIP, KNE, ANK, HTIP = np.array([-.95, .36, 1.79]), np.array([-1.03, .76, 1.685]), np.array([-1.13, 1.02, 1.62]), np.array([-1.40, 1.42, 1.515])
FORE = np.array([(.74, .32, 1.775, .215, .150), (.745, .62, 1.69, .152, .108), (.735, .87, 1.617, .186, .084), (.695, 1.14, 1.538, .236, .066), (.630, 1.42, 1.458, .222, .050), (.545, 1.69, 1.385, .162, .036), (.470, 1.88, 1.332, .094, .024), (.420, 1.99, 1.300, .042, .014), (.402, 2.03, 1.29, .013, .009)])
HIND = np.array([(-.92, .24, 1.82, .180, .130), (-.965, .53, 1.745, .132, .096), (-1.03, .77, 1.683, .168, .074), (-1.125, 1.01, 1.622, .212, .058), (-1.265, 1.25, 1.56, .198, .043), (-1.435, 1.47, 1.503, .145, .030), (-1.585, 1.63, 1.463, .084, .020), (-1.675, 1.72, 1.44, .038, .012), (-1.71, 1.755, 1.432, .012, .008)])


def chord(B):
    """Level direction across each flipper, towards its front edge."""
    t = np.gradient(B[:, :2], axis=0); t /= np.linalg.norm(t, axis=1)[:, None]; return np.c_[t[:, 1], -t[:, 0], 0 * t[:, 0]]


def add_trunk(m):
    U = (0, 0, 1); m.group('body', .12); m.vol('body', spine(TRUNK, TSEC, .010), rot=BODY)
    m.tube('body', np.array([(x, 0, z, a, b) for x, z, a, b in NECK]), .20, wide=U, n=220); m.tube('body', np.array(TAIL), .16, wide=U, n=120); m.tube('body', FIN, .035, wide=U, n=100)
    m.tube('body', [(1.02, .24, 1.80, .17, .15), (.84, .36, 1.77, .20, .17), (.62, .38, 1.78, .16, .13)], .16, wide=U); m.tube('body', [(-.78, .22, 1.84, .15, .12), (-.98, .27, 1.84, .16, .13)], .15, wide=U)      # shoulder and hip muscle


def flipper(m, g, B, bones, k):
    """A stiff wing: thick rounded front edge, upper arm round, the long rows of finger bones showing a little."""
    W = chord(B); m.group(g, k); m.tube(g, B, 0, wide=W, n=150)
    f = B.copy(); f[:, :3] += W * (B[:, 3] * .60)[:, None]; f[:, 3] = B[:, 3] * .38; f[:, 4] = np.minimum(B[:, 4] * 1.16, B[:, 3] * .38); f[-1, 3:] *= .5; m.tube(g, f[1:], .06, wide=W[1:], n=140)
    for a, b, r in bones: m.tube(g, [(*(a + (b - a) * t), q * r, q * r) for t, q in ((-.05, .95), (.2, 1.), (.55, .88), (1.02, .92))], .08, wide=(0, 0, 1))


def add_flippers(m):
    flipper(m, 'fore', FORE, ((SHO, ELB, .100),), .15); flipper(m, 'hind', HIND, ((HIP, KNE, .088),), .14)
    m.claws.append(((0, .05, 2.0), (1, 0, 0), (1, 0, -.1), .012, .004, .004, 'claw'))      # plesiosaurs had no claws; the shared steps expect one, so a speck sits hidden in the trunk


def blade(A, B):
    """For points: share of the way along a flipper 0..1, and place across it, -1 back edge .. 1 front edge."""
    from sdf import bez
    from scipy.spatial import cKDTree
    c = bez(B, 200); w = chord(c); d, i = cKDTree(c[:, :2]).query(A[:, :2]); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c[:, :3], axis=0), axis=1))]; return s[i] / s[-1], np.clip(((A - c[i, :3]) * w[i]).sum(1) / c[i, 3], -1.1, 1.1)
