"""Liopleurodon ferox trunk, neck, tail and four flippers, life size, swimming level. World: x forward (0 = half way between shoulder and hip), y left, z up, metres; the middle of the trunk is 2 m up, clear of the pipeline's floor.
Trunk, tail and flipper lengths are read off Zhao's skeletal of the Tuebingen skeleton (2026, PeerJ, CC BY; docs/valley-refs/liopleurodon) and its cross-sections. The head is larger than his: 24% of the skeleton, as measured by Bartlett, Martill and Smith (2026), and the length comes out of the neck. Unlike most plesiosaurs the hind flippers are the longer pair.
Tables are in millimetres: p back from the snout tip, q up from the middle line."""
import numpy as np
from quad import spine, BODY

K, MID = .001, 3445
X, Z = lambda p: (MID - np.asarray(p, float)) * K, lambda q: 2 + np.asarray(q, float) * K

# along, top, bottom, half-width
_T = [(1040, -10, -60, 24), (1150, 60, -120, 110), (1300, 130, -184, 188), (1470, 182, -228, 240), (1690, 222, -260, 266), (1926, 253, -288, 288), (2165, 293, -322, 320), (2404, 342, -358, 354), (2643, 384, -392, 390), (2882, 411, -414, 422), (3120, 427, -430, 447), (3439, 434, -436, 462), (3757, 413, -430, 454), (4076, 370, -406, 428), (4314, 326, -374, 392), (4553, 286, -336, 342), (4792, 249, -296, 286), (5031, 212, -252, 228), (5270, 176, -206, 172), (5480, 134, -156, 116), (5640, 70, -80, 50)]
TRUNK = np.array([(X(p), Z(t), Z(b), w * K) for p, t, b, w in _T])
TSEC = {-2.2: [(.46, .95), (.82, .79), (1.0, .50), (.85, .20), (.44, .035)], -.95: [(.44, .955), (.80, .80), (1.0, .47), (.94, .20), (.58, .03)], 0.: [(.42, .96), (.78, .83), (1.0, .51), (.94, .21), (.54, .03)], .9: [(.50, .955), (.87, .80), (1.0, .49), (.95, .20), (.60, .03)], 2.0: [(.42, .95), (.80, .78), (1.0, .50), (.84, .20), (.44, .035)]}      # a tall dome with a flat floor, boxy at the hips: figure 4D
tube = lambda rows: np.array([(float(X(p)), 0, float(Z(q)), a * K, b * K) for p, q, a, b in rows])
TAIL = tube([(4792, -24, 262, 258), (5031, -20, 226, 212), (5270, -16, 188, 162), (5508, -13, 156, 118), (5747, -15, 124, 80), (5960, -20, 88, 50), (6110, -26, 54, 28), (6200, -31, 16, 10)])
FIN = tube([(5180, 100, 56, 26), (5330, 100, 76, 22), (5480, 100, 100, 18.5), (5620, 94, 122, 15), (5750, 80, 132, 12), (5870, 58, 126, 9.5), (5980, 32, 106, 7.5), (6080, 4, 78, 6), (6160, -18, 46, 4.4), (6206, -30, 14, 3)])      # a low rounded fin on top: a guess from relatives


def _flip(p, q, out, L, sweep, drop, chord, thick):
    """A flipper as rows of (x, y, z, half chord, half thickness): it leaves the body at p, q, out and curves back from sweep[0] to sweep[1] degrees while dropping."""
    s = np.linspace(0, 1, 400); a = np.radians(np.interp(s, [0, .25, 1], [sweep[0], sweep[0] + .2 * (sweep[1] - sweep[0]), sweep[1]])); d = np.radians(np.interp(s, [0, 1], drop)); h = L / 399
    P = np.c_[-np.cumsum(np.sin(a) * np.cos(d)) * h, np.cumsum(np.cos(a) * np.cos(d)) * h, -np.cumsum(np.sin(d)) * h]; at = np.array(AT)
    return np.array([(float(X(p)) + np.interp(t, s, P[:, 0]) * K, (out + np.interp(t, s, P[:, 1])) * K, float(Z(q)) + np.interp(t, s, P[:, 2]) * K, c * K, k * K) for t, c, k in zip(at, chord, thick)])


AT = (0, .12, .25, .38, .52, .66, .79, .90, .965, 1)
FORE = _flip(2530, -170, 210, 1410, (14, 50), (15, 13), (150, 122, 126, 166, 192, 178, 138, 82, 36, 8), (112, 92, 72, 55, 41, 29.5, 20, 12.5, 7.5, 4))
HIND = _flip(4300, -165, 200, 1760, (22, 56), (13, 12), (170, 138, 150, 206, 240, 224, 174, 102, 44, 9), (116, 96, 77, 60, 45, 32, 21.5, 13.5, 8, 4))
SHO, ELB, WRI, HIP, KNE, ANK = FORE[1, :3], FORE[2, :3], FORE[3, :3], HIND[1, :3], HIND[2, :3], HIND[3, :3]


def chord(B):
    """Level direction across each flipper, towards its front edge."""
    t = np.gradient(B[:, :2], axis=0); t /= np.linalg.norm(t, axis=1)[:, None]; return np.c_[t[:, 1], -t[:, 0], 0 * t[:, 0]]


def add_trunk(m):
    U = (0, 0, 1); m.group('body', .10); m.vol('body', spine(TRUNK, TSEC, .008), rot=BODY); m.tube('body', TAIL, .14, wide=U, n=150); m.tube('body', FIN, .045, wide=U, n=120)
    p = lambda p_, q, out, a, b: (float(X(p_)), out * K, float(Z(q)), a, b)
    m.tube('body', [p(2360, -120, 170, .150, .120), p(2520, -160, 230, .180, .135), p(2700, -140, 240, .140, .110)], .16, wide=U); m.tube('body', [p(4120, -110, 200, .150, .120), p(4300, -150, 220, .185, .140), p(4520, -120, 160, .130, .100)], .16, wide=U)      # shoulder and hip muscle
    m.tube('body', [p(1000, 50, 100, .060, .070), p(1180, 76, 116, .100, .115), p(1500, 88, 116, .112, .130), p(1950, 120, 120, .115, .130), p(2450, 180, 120, .100, .110), p(2900, 220, 110, .07, .08), p(3400, 230, 90, .02, .03)], .22, wide=U, n=140)      # the long muscles that carry a head this size
    m.tube('body', [p(960, 90, 0, .060, .080), p(1160, 104, 0, .096, .140), p(1400, 104, 0, .104, .150), p(1900, 130, 0, .110, .150), p(2500, 230, 0, .10, .13), p(3100, 270, 0, .03, .05)], .20, wide=U)      # nape: no notch behind the skull and no groove down the neck


def flipper(m, g, B, bones, k):
    """A stiff wing: thick rounded front edge, upper arm round, the long rows of finger bones showing a little."""
    W = chord(B); m.group(g, k); m.tube(g, B, 0, wide=W, n=170)
    f = B.copy(); f[:, :3] += W * (B[:, 3] * .58)[:, None]; f[:, 3] = B[:, 3] * .40; f[:, 4] = np.minimum(B[:, 4] * 1.14, B[:, 3] * .40); f[-1, 3:] *= .5; m.tube(g, f[1:], .05, wide=W[1:], n=150)
    for a, b, r in bones: m.tube(g, [(*(a + (b - a) * t), q * r, q * r) for t, q in ((-.05, .95), (.2, 1.), (.55, .88), (1.02, .92))], .07, wide=(0, 0, 1))


def add_flippers(m):
    flipper(m, 'fore', FORE, ((SHO, ELB, .080),), .12); flipper(m, 'hind', HIND, ((HIP, KNE, .084),), .12)
    m.claws.append(((0, .05, 2.0), (1, 0, 0), (1, 0, -.1), .012, .004, .004, 'claw'))      # plesiosaurs had no claws; the shared steps expect one, so a speck sits hidden in the trunk


def blade(A, B):
    """For points: share of the way along a flipper 0..1, and place across it, -1 back edge .. 1 front edge."""
    from sdf import bez
    from scipy.spatial import cKDTree
    c = bez(B, 200); w = chord(c); d, i = cKDTree(c[:, :2]).query(A[:, :2]); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c[:, :3], axis=0), axis=1))]; return s[i] / s[-1], np.clip(((A - c[i, :3]) * w[i]).sum(1) / c[i, 3], -1.1, 1.1)


def height(x, z):
    """Place up the side at each point: -1 belly .. 1 back."""
    t = TAIL; k = np.r_[t[1:][::-1, 0], TRUNK[2:-5][::-1, 0]]; c = np.r_[t[1:][::-1, 2], TRUNK[2:-5][::-1, 1:3].mean(1)]; r = np.r_[t[1:][::-1, 3], (TRUNK[2:-5][::-1, 1] - TRUNK[2:-5][::-1, 2]) / 2]; o = np.argsort(k); return (z - np.interp(x, k[o], c[o])) / np.maximum(np.interp(x, k[o], r[o]), .03)


def ease(V, F, u):
    """The skull and the neck are separate shapes: rub out the faint ring where they meet."""
    from skin import smoothstep as S
    import scipy.sparse as sp
    A = sp.coo_matrix((np.ones(6 * len(F)), (F[:, [0, 1, 2, 1, 2, 0]].T.ravel(), F[:, [1, 2, 0, 0, 1, 2]].T.ravel())), (len(V),) * 2).tocsr(); A.data[:] = 1; A = sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
    e = V[F[::97]]; h = np.linalg.norm(e[:, 0] - e[:, 1], axis=1).mean(); w = (S(1080, 1230, u) * S(1980, 1700, u))[:, None]; n = int(min(500, (.075 / h) ** 2))
    for _ in range(n): V = V + w * .6 * (A @ V - V); V = V - w * .62 * (A @ V - V)
    return V
