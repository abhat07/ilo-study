"""Dimetrodon grandis neck, trunk, tail, sail and half-sprawling legs, at TWO AND A HALF TIMES life size (rig.py shrinks it). World: x forward (0 = hip joint), y left, z up, metres.
Bone lengths from Gilmore 1919 (USNM 8635, public domain), enlarged 1.07 times to an animal 2.9 m long: upper arm 235 mm, radius 190, thigh 240, shin 195, longest rib 395. His tail was a guess and too short; this one follows later mounts.
The thigh is held about 40 degrees out from the body (Abbott and Sues 2017, who warn that it rests on few animals) and the belly well off the ground, as the trackways show no drag marks."""
import numpy as np
from sdf import loft
from quad import spine, add_toes, BODY

LIFE = .4
# world x, top (without the sail), bottom, half-width
SP = np.array([
 [3.40, 1.44, 1.06, .13], [3.22, 1.475, .985, .185], [3.02, 1.475, .90, .235], [2.80, 1.46, .80, .275], [2.50, 1.45, .675, .315], [2.15, 1.46, .575, .355], [1.75, 1.49, .52, .395], [1.35, 1.50, .495, .42], [.95, 1.475, .505, .425], [.55, 1.425, .55, .405], [.15, 1.365, .63, .365],
 [-.25, 1.29, .705, .310], [-.65, 1.195, .735, .250], [-1.1, 1.07, .72, .190], [-1.6, .925, .655, .137], [-2.1, .785, .575, .098], [-2.6, .665, .505, .064], [-2.95, .590, .475, .038], [-3.16, .548, .488, .015], [-3.26, .530, .506, .006]])
SEC = {-3.40: [(.48, .95), (.86, .78), (1.0, .48), (.86, .18), (.46, .04)], -2.15: [(.34, .960), (.72, .82), (1.0, .50), (.90, .20), (.48, .04)], -1.0: [(.34, .960), (.76, .84), (1.0, .52), (.90, .20), (.50, .04)], 0.: [(.38, .955), (.78, .82), (1.0, .52), (.88, .21), (.48, .04)], 1.6: [(.36, .95), (.74, .78), (1.0, .48), (.88, .20), (.46, .05)], 3.18: [(.42, .92), (.84, .74), (1.0, .48), (.88, .24), (.46, .08)]}
NECKLINE = np.array([(2.05, 1.02), (2.35, 1.05), (2.65, 1.08), (2.95, 1.12)])
# sail: x where the skin edge is, height. The first spines are short, then they climb fast to the twelfth and lean back over the hips (Gilmore)
EDGE = np.array([(2.80, 1.47), (2.62, 1.66), (2.46, 1.90), (2.30, 2.23), (2.12, 2.62), (1.92, 2.99), (1.68, 3.30), (1.42, 3.51), (1.14, 3.62), (.86, 3.62), (.58, 3.52), (.30, 3.33), (.04, 3.06), (-.20, 2.71), (-.40, 2.30), (-.55, 1.92), (-.68, 1.60), (-.82, 1.32), (-1.0, 1.10)])
SPINES = np.array([(2.70, 2.74), (2.59, 2.66), (2.48, 2.56), (2.37, 2.44), (2.25, 2.30), (2.12, 2.15), (1.99, 1.98), (1.86, 1.79), (1.73, 1.60), (1.60, 1.40), (1.47, 1.20), (1.34, 1.00), (1.21, .80), (1.08, .60), (.95, .41), (.82, .23), (.69, .06), (.56, -.09), (.43, -.23), (.30, -.35), (.17, -.46), (.04, -.56), (-.10, -.66), (-.25, -.77)])      # each spine: x at its foot, x at its tip


def edge(x):
    """Height of the sail's edge: skin sags a little between the tips of the spines."""
    t = np.interp(x, EDGE[::-1, 0], EDGE[::-1, 1]); tip = SPINES[::-1, 1]; i = np.interp(x, tip, np.arange(len(tip))); k = np.interp(x, tip, np.gradient(tip)); return t + (.60 * (np.abs(np.cos(np.pi * i)) ** 3 - .35)) * np.clip(k, 0, .2) * .55 * np.clip((t - 1.45) / .6, 0, 1)


def back(x): return np.interp(x, SP[::-1, 0], SP[::-1, 1])


def on_sail(x, z):
    """For points on the sail: which spine they lie by (0 at the back, whole numbers on a spine), and how far up it (0 at the back's skin, 1 at the tip). Each spine leaves the back upright and curves away."""
    from scipy.spatial import cKDTree
    k, q = np.meshgrid(np.linspace(0, len(SPINES) - 1, 1200), np.linspace(0, 1.04, 210), indexing='ij'); k, q = k.ravel(), q.ravel(); K = np.arange(len(SPINES)); a, t = (np.interp(k, K, SPINES[::-1, i]) for i in (0, 1)); b = back(a)
    d, i = cKDTree(np.c_[a + (t - a) * q ** 1.6, b + (np.interp(t, EDGE[::-1, 0], EDGE[::-1, 1]) - b) * q]).query(np.c_[x, z], k=10); w = 1 / (d + .002) ** 2; w /= w.sum(1)[:, None]; return (k[i] * w).sum(1), (q[i] * w).sum(1)


def add_sail(m, h=.012):
    X = np.linspace(2.80, -1.0, 150); Q = []
    for x in X:
        t, b = max(edge(x), back(x) + .02), back(x) - .16; H = t - b; thin = np.clip((H - .16) / .30, 0, 1) ** .7; w0 = .022 + .063 * thin; wt = .012 + .009 * thin + .010 * min(1, H / 1.5)
        Q.append([(0, t), (wt * .8, t - .02), (wt, t - .06 * min(1, H)), (np.interp(.55, [0, 1], [w0 * .62, wt]), b + .55 * H), (w0 * .72, b + .25 * H), (w0, b + .06 * H), (0, b)])
    m.group('sail', .10); m.vol('sail', loft(-X, np.array(Q), h), rot=BODY)


def along(A):
    """For points: x along the body, height across it 0 (belly) .. 1 (back), forward direction (x, z)."""
    x, z = A[:, 0], A[:, 2]; t, b = back(x), np.interp(x, SP[::-1, 0], SP[::-1, 2]); d = np.stack([np.ones(len(x)), np.interp(x, [-2.5, -.6, .2], [.26, .26, 0])], 1); return x, np.clip((z - b) / (t - b + 1e-6), -.1, 1.1), d / np.linalg.norm(d, axis=1)[:, None]


def add_trunk(m):
    m.group('body', .12); m.vol('body', spine(SP, SEC, .012), rot=BODY); U, O, F = (0, 0, 1), (0, 1, 0), (1, 0, 0); T = lambda pts, k, w, n=60: m.tube('body', np.array(pts, float), k, wide=w, n=n)
    T([[2.25, .24, .92, .22, .06], [1.85, .30, .93, .26, .08], [1.4, .335, .92, .27, .08], [.9, .335, .94, .24, .08], [.45, .30, .98, .14, .06]], .24, U)                          # rib cage
    T([[.42, .20, 1.24, .12, .06], [.12, .235, 1.18, .17, .09], [-.22, .22, 1.12, .17, .09], [-.60, .16, 1.05, .11, .06]], .20, U)                                                  # hip bones
    T([[-.05, .20, .98, .20, .13], [-.50, .17, .97, .19, .11], [-.95, .125, .92, .14, .08], [-1.5, .08, .81, .09, .05], [-2.2, .04, .68, .04, .02]], .12, U)                          # thick base of the tail
    T([[3.05, .15, 1.24, .13, .09], [2.75, .19, 1.22, .16, .10], [2.40, .235, 1.21, .18, .09], [2.02, .27, 1.22, .15, .06], [1.65, .28, 1.22, .08, .04]], .18, U)                      # neck muscle onto the shoulder
    T([[3.15, .08, .98, .07, .06], [2.80, .13, .84, .10, .09], [2.45, .15, .73, .13, .10], [2.1, .16, .63, .12, .07]], .16, O)                                                      # throat to the breast
    T([[2.25, 0, .60, .16, .06], [1.95, .10, .565, .21, .07], [1.65, .13, .54, .18, .05]], .14, O)                                                                                 # broad breast plates between the arms


HIP, KNEE, ANK = np.array([0, .20, 1.05]), np.array([.33, .61, .69]), np.array([.16, .62, .195])
SHO, ELB, WRI = np.array([2.10, .34, .90]), np.array([1.81, .82, .62]), np.array([1.95, .79, .150])
HTOES = (('htoe1', .40, .545, -8, .17, .046, .100, -.085), ('htoe2', .435, .590, 2, .24, .048, .105, -.092), ('htoe3', .44, .640, 12, .29, .049, .105, -.095), ('htoe4', .42, .690, 24, .31, .048, .105, -.092), ('htoe5', .34, .725, 44, .23, .042, .095, -.080))
FTOES = (('fin1', 2.105, .705, -10, .14, .043, .085, -.080), ('fin2', 2.135, .748, 1, .20, .045, .090, -.088), ('fin3', 2.140, .795, 12, .24, .046, .090, -.090), ('fin4', 2.120, .840, 25, .25, .045, .090, -.088), ('fin5', 2.060, .868, 48, .18, .040, .085, -.076))


def limb(m, g, a, b, rows, k, w):
    """A fleshy tube along one bone: share of the way from a to b, sideways shift, and its two radii."""
    a, b = np.array(a), np.array(b); m.tube(g, [(*(a + (b - a) * t + np.array(d)), r, q) for t, d, r, q in rows], k, wide=w, n=50)


def foot(m, g, a, ang, L, w, h):
    """Heel, sole and the bones of the foot under the skin. L, w: length and half-width of the palm."""
    f = np.array([np.cos(np.radians(ang)), np.sin(np.radians(ang)), 0]); s = np.array([-f[1], f[0], 0]); z = a[2]
    m.tube(g, [(*(a - f * .30 * L + [0, 0, .060 - z]), w * .62, .058), (*(a + f * .10 * L + [0, 0, .080 - z]), w * .82, h), (*(a + f * .60 * L + [0, 0, .068 - z]), w, h * .82), (*(a + f * L + [0, 0, .050 - z]), w * 1.04, .046)], .05, wide=s)
    for i in (-1.5, -.5, .5, 1.5): m.tube(g, [(*(a + f * .12 * L + s * i * w * .32 + [0, 0, -.035]), .022, .024), (*(a + f * .60 * L + s * i * w * .46 + [0, 0, .100 - z]), .022, .026), (*(a + f * L + s * i * w * .56 + [0, 0, .068 - z]), .024, .028)], .028, wide=s)


def add_hind(m):
    F = (1, 0, 0); m.group('hind', .10); L = lambda *q: limb(m, 'hind', *q)
    L(HIP, KNEE, [(-.10, (0, 0, .02), .29, .235), (.18, (-.01, 0, .01), .280, .220), (.48, (-.01, 0, .01), .235, .195), (.78, (0, 0, .01), .172, .158), (1.0, (0, 0, 0), .132, .130)], 0, F)          # thigh
    L(HIP, KNEE, [(-.05, (-.24, 0, -.04), .13, .12), (.35, (-.17, 0, -.07), .125, .115), (.80, (-.10, .01, -.07), .065, .07)], .09, F)                                                             # muscle from the tail to the back of the thigh
    L(KNEE, ANK, [(-.05, (.02, 0, .02), .124, .124), (.14, (-.025, 0, 0), .142, .132), (.36, (-.045, .005, 0), .134, .122), (.64, (-.025, 0, 0), .098, .094), (.88, (0, 0, 0), .081, .085), (1.05, (0, 0, 0), .083, .094)], .05, F)      # shin
    L(KNEE, ANK, [(-.02, (.085, .02, .02), .050, .060), (.10, (.080, .01, 0), .046, .052), (.24, (.055, 0, 0), .030, .036)], .035, F)                                                            # knee cap
    foot(m, 'hind', ANK, 11, .26, .130, .082); add_toes(m, HTOES, .024)


def add_fore(m):
    F = (1, 0, 0); m.group('fore', .10); L = lambda *q: limb(m, 'fore', *q)
    m.tube('fore', [(1.90, .215, 1.32, .12, .03), (1.96, .290, 1.19, .15, .055), (2.04, .335, 1.04, .18, .085), (2.10, .33, .88, .19, .11), (2.12, .27, .70, .17, .10)], .10, wide=F)              # shoulder blade, long and strap-like
    L(SHO, ELB, [(-.14, (0, 0, .02), .225, .190), (.14, (0, 0, .01), .220, .185), (.45, (.01, 0, 0), .178, .158), (.76, (.01, 0, 0), .142, .134), (1.0, (0, 0, 0), .128, .122)], 0, F)               # upper arm, wide at both ends
    L(SHO, ELB, [(.05, (.12, 0, -.05), .10, .09), (.45, (.11, 0, -.04), .085, .075), (.85, (.06, 0, -.02), .045, .05)], .07, F)                                                                    # biceps
    L(ELB, WRI, [(-.10, (-.045, 0, .02), .062, .072), (.02, (-.01, 0, 0), .122, .118), (.20, (0, 0, 0), .130, .118), (.50, (0, 0, 0), .105, .097), (.80, (0, 0, 0), .080, .082), (1.05, (0, 0, 0), .078, .090)], .045, F)      # forearm and elbow point
    foot(m, 'fore', WRI, 11, .19, .118, .070); add_toes(m, FTOES, .020)


def limb_side(A, bones):
    """For points (left side): share of the way along each of two bones, and which side of the bend a point is on (+ outside, - inside)."""
    a, b, c = bones; f = np.cross(b - a, c - b); f /= np.linalg.norm(f); out = []
    for p, q in ((a, b), (b, c)):
        d = q - p; L = np.linalg.norm(d); w = np.cross(d / L, f); t = (A - p) @ d / L ** 2; o = A - p - np.clip(t, 0, 1)[:, None] * d; out.append((t, np.linalg.norm(o, axis=1), o @ w))
    (t1, d1, s1), (t2, d2, s2) = out; d = (b - a) / np.linalg.norm(b - a); return t1, t2, np.where(d1 < d2, s1, s2) * np.sign(np.cross(d, f) @ (b - (a + c) / 2))
