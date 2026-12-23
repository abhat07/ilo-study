"""Tanystropheus hydroides neck, trunk, tail and sprawling legs, at THREE TIMES life size (rig.py shrinks it). World: x forward (0 = hip joint), y left, z up, metres.
Lengths from the standing skeletal in Renesto and Saller 2018 (CC BY-SA 4.0, 347 px to the metre at 1920 px wide), checked against the skeletal of T. hydroides (CC BY 4.0): 5.3 m long, of which the neck is 2.3 m; hip 0.4 m off the ground."""
import numpy as np
from quad import spine, add_toes, BODY

# world x, top, bottom, half-width
SP = np.array([
 [2.75, 1.26, .75, .24], [2.35, 1.35, .66, .36], [2.0, 1.43, .60, .42], [1.6, 1.50, .56, .475], [1.2, 1.545, .55, .50], [.8, 1.565, .58, .495], [.4, 1.575, .64, .45], [.0, 1.56, .72, .40], [-.4, 1.50, .77, .355], [-.8, 1.41, .775, .305], [-1.3, 1.265, .745, .235],
 [-1.9, 1.05, .660, .168], [-2.6, .815, .545, .118], [-3.3, .615, .425, .084], [-4.0, .46, .315, .060], [-4.7, .335, .225, .042], [-5.3, .255, .175, .028], [-5.85, .205, .165, .013]])
SEC = {-2.75: [(.40, .955), (.78, .80), (1.0, .50), (.86, .20), (.46, .04)], -1.2: [(.38, .960), (.76, .84), (1.0, .55), (.96, .24), (.56, .04)], 0.: [(.36, .955), (.74, .82), (1.0, .53), (.92, .22), (.50, .04)], 1.6: [(.34, .95), (.72, .78), (1.0, .46), (.88, .18), (.46, .05)], 5.85: [(.42, .92), (.84, .74), (1.0, .48), (.88, .24), (.46, .08)]}
# x, z, half-depth, half-width. Thirteen neck bones, most of them very long, so it makes one slow curve and no tight bend
NECK = np.array([(1.90, 1.01, .38, .40), (2.40, 1.00, .335, .335), (2.90, 1.00, .275, .255), (3.50, 1.03, .232, .200), (4.30, 1.13, .205, .172), (5.20, 1.33, .188, .157), (6.10, 1.62, .172, .146), (7.00, 1.965, .160, .137), (7.80, 2.275, .148, .128), (8.50, 2.475, .132, .119), (9.00, 2.535, .117, .115), (9.32, 2.540, .105, .113)])
NECKLINE = NECK[1:-1, :2]
KNOTS = [(3.02, 1.0), (3.66, 1.045), (4.40, 1.145), (5.16, 1.32), (5.92, 1.56), (6.66, 1.835), (7.36, 2.105), (8.00, 2.345), (8.56, 2.485), (8.98, 2.533)]      # where one neck bone meets the next: a slight swelling


def line():
    """Middle line from tail tip to skull: x, z, half-depth square to the line, length along it (0 at the hip)."""
    k = SP[::-1]; k = k[k[:, 0] < 1.7]; q = np.vstack([np.c_[k[:, 0], (k[:, 1] + k[:, 2]) / 2, (k[:, 1] - k[:, 2]) / 2], NECK[1:, :3], [(9.7, 2.55, .11)]])
    t = np.r_[0, np.cumsum(np.hypot(*np.diff(q[:, :2], axis=0).T))]; tt = np.linspace(0, t[-1], 1200); C = np.stack([np.interp(tt, t, q[:, i]) for i in range(3)], 1); ker = np.ones(31) / 31; C = np.stack([np.convolve(np.pad(C[:, i], 15, mode='edge'), ker, 'valid') for i in range(3)], 1)
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(C[:, :2], axis=0).T))]; return np.c_[C, s - np.interp(0, C[:, 0], s)]


LINE = line()


def along(A):
    """For points: length along the body from the hip (forward is +), height across it 0 (belly) .. 1 (back), forward direction (x, z)."""
    from scipy.spatial import cKDTree
    d, i = cKDTree(LINE[:, :2]).query(A[:, [0, 2]], k=16); w = 1 / (d + .02) ** 2; w /= w.sum(1)[:, None]; T = np.gradient(LINE[:, :2], axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; s = (w * LINE[i, 3]).sum(1); t = (T[i] * w[..., None]).sum(1); t /= np.linalg.norm(t, axis=1)[:, None]
    c = np.stack([np.interp(s, LINE[:, 3], LINE[:, k]) for k in (0, 1, 2)], 1); h = -(A[:, 0] - c[:, 0]) * t[:, 1] + (A[:, 2] - c[:, 1]) * t[:, 0]; return s, np.clip(.5 + .5 * h / c[:, 2], -.1, 1.1), t


def add_trunk(m):
    m.group('body', .12); m.vol('body', spine(SP, SEC, .012), rot=BODY); U, O, F = (0, 0, 1), (0, 1, 0), (1, 0, 0); T = lambda pts, k, w, n=60: m.tube('body', np.array(pts, float), k, wide=w, n=n)
    m.tube('body', np.array([(x, 0, z, b, a) for x, z, a, b in NECK]), .14, wide=O, n=220)
    for i, (x, z) in enumerate(KNOTS): r = np.interp(x, NECK[:, 0], NECK[:, 2]); q = np.interp(x, NECK[:, 0], NECK[:, 3]); sl = .30 if 4.3 < x < 8.3 else .10; T([[x - .20, 0, z - .20 * sl, q * .72, r * .72], [x, 0, z, q * .985, r * .975], [x + .20, 0, z + .20 * sl, q * .72, r * .72]], .07, O, 24)
    T([[2.35, .24, 1.00, .10, .06], [2.0, .33, .96, .18, .08], [1.6, .37, .97, .20, .09], [1.1, .39, .97, .20, .09], [.6, .37, .96, .12, .06]], .26, U)                              # rib cage
    T([[.34, .25, 1.28, .15, .07], [.02, .29, 1.26, .20, .10], [-.36, .27, 1.19, .19, .10], [-.75, .20, 1.12, .12, .07]], .24, U)                                                        # hips
    T([[-.10, .24, 1.10, .24, .15], [-.60, .20, 1.07, .25, .14], [-1.15, .14, .98, .19, .10], [-1.8, .08, .85, .12, .06], [-2.6, .04, .68, .06, .03]], .14, U)                            # the thick base of the tail
    T([[3.5, .05, 1.10, .08, .05], [2.95, .10, 1.10, .13, .07], [2.5, .17, 1.10, .15, .07], [2.1, .22, 1.10, .08, .03]], .20, U)                                                       # neck muscle onto the shoulder
    T([[8.9, .02, 2.49, .04, .05], [7.6, .03, 2.10, .05, .06], [6.0, .03, 1.48, .055, .065], [4.4, .04, .98, .07, .07], [3.1, .05, .79, .09, .08], [2.4, .05, .72, .11, .09]], .10, O, 120)     # windpipe, gullet and the long neck ribs along the underside


HIP, KNEE, ANK = np.array([0, .28, 1.18]), np.array([.41, .95, .84]), np.array([.10, 1.15, .17])
SHO, ELB, WRI = np.array([2.30, .34, .84]), np.array([2.13, .74, .50]), np.array([2.35, .82, .14])
HTOES = (('htoe1', .43, 1.235, 8, .19, .040, .100, -.075), ('htoe2', .45, 1.275, 18, .27, .042, .105, -.080), ('htoe3', .45, 1.320, 29, .33, .043, .105, -.085), ('htoe4', .43, 1.365, 40, .35, .042, .105, -.085), ('htoe5', .235, 1.325, 58, .40, .036, .095, -.070))
FTOES = (('fin1', 2.470, .800, -4, .12, .029, .080, -.050), ('fin2', 2.485, .830, 11, .16, .030, .085, -.055), ('fin3', 2.485, .865, 26, .18, .031, .085, -.055), ('fin4', 2.465, .897, 42, .17, .030, .085, -.055), ('fin5', 2.425, .912, 66, .12, .028, .080, -.045))


def limb(m, g, a, b, rows, k, w):
    """A fleshy tube along one bone: share of the way from a to b, sideways shift, and its two radii."""
    a, b = np.array(a), np.array(b); m.tube(g, [(*(a + (b - a) * t + np.array(d)), r, q) for t, d, r, q in rows], k, wide=w, n=50)


def add_hind(m):
    F, O, U = (1, 0, 0), (0, 1, 0), (0, 0, 1); m.group('hind', .11); L = lambda *q: limb(m, 'hind', *q)
    L(HIP, KNEE, [(-.18, (0, 0, 0), .30, .27), (.15, (0, 0, 0), .285, .25), (.45, (-.02, 0, .01), .235, .205), (.75, (-.02, 0, .01), .165, .155), (1.0, (0, 0, 0), .118, .122)], 0, F)                          # thigh
    L(HIP, KNEE, [(-.05, (-.26, 0, -.06), .13, .12), (.35, (-.17, 0, -.07), .13, .12), (.75, (-.10, .02, -.06), .07, .08)], .10, F)                                                                              # muscle from the tail to the back of the thigh
    L(KNEE, ANK, [(-.04, (.02, .01, .02), .112, .115), (.14, (-.02, 0, 0), .118, .112), (.34, (-.03, 0, 0), .112, .102), (.62, (-.015, 0, 0), .080, .076), (.86, (0, 0, 0), .060, .062), (1.02, (0, 0, 0), .062, .070)], .06, F)                 # shin
    f = np.array([np.cos(np.radians(30)), np.sin(np.radians(30)), 0]); s = np.array([-f[1], f[0], 0]); T = lambda pts, k, w: m.tube('hind', [tuple(p) for p in pts], k, wide=w)
    T([(*(ANK - f * .075 + [0, 0, -.075]), .048, .052), (*(ANK + f * .03 + [0, 0, -.050]), .074, .066), (*(ANK + f * .20 + [0, 0, -.080]), .098, .056), (*(ANK + f * .36 + [0, 0, -.105]), .125, .046)], .05, s)                 # heel and long flat foot
    for i in (-1.5, -.5, .5, 1.5): T([(*(ANK + f * .06 + s * i * .026 + [0, 0, -.030]), .020, .022), (*(ANK + f * .22 + s * i * .042 + [0, 0, -.045]), .020, .026), (*(ANK + f * .37 + s * i * .056 + [0, 0, -.085]), .022, .028)], .025, s)     # the bones of the foot under the skin
    add_toes(m, HTOES, .022)


def add_fore(m):
    F, O, U = (1, 0, 0), (0, 1, 0), (0, 0, 1); m.group('fore', .10); L = lambda *q: limb(m, 'fore', *q)
    m.tube('fore', [(2.05, .27, 1.16, .08, .03), (2.18, .33, 1.04, .14, .06), (2.30, .37, .88, .17, .10), (2.36, .32, .74, .15, .10)], .10, wide=F)                                                              # shoulder blade
    L(SHO, ELB, [(-.12, (0, 0, 0), .175, .165), (.20, (0, 0, 0), .165, .150), (.55, (0, 0, 0), .125, .115), (.85, (0, 0, 0), .090, .088), (1.0, (0, 0, 0), .080, .080)], 0, F)
    L(ELB, WRI, [(-.04, (-.01, 0, .01), .076, .078), (.20, (-.01, 0, 0), .080, .078), (.50, (0, 0, 0), .064, .062), (.82, (0, 0, 0), .046, .048), (1.0, (0, 0, 0), .044, .052)], .045, F)
    f = np.array([np.cos(np.radians(24)), np.sin(np.radians(24)), 0]); s = np.array([-f[1], f[0], 0]); m.tube('fore', [(*(WRI - f * .035 + [0, 0, -.055]), .040, .038), (*(WRI + f * .05 + [0, 0, -.060]), .066, .046), (*(WRI + f * .13 + [0, 0, -.085]), .084, .038)], .04, wide=s)
    for i in (-1.5, -.5, .5, 1.5): m.tube('fore', [(*(WRI + f * .02 + s * i * .020 + [0, 0, -.025]), .013, .015), (*(WRI + f * .13 + s * i * .038 + [0, 0, -.060]), .015, .019)], .018, wide=s)
    add_toes(m, FTOES, .016)
LIFE = 1 / 3


def limb_side(A, bones):
    """For points (left side): share of the way along each of two bones, distance along the whole limb, and which side of the bend a point is on (+ outside, - inside)."""
    a, b, c = bones; f = np.cross(b - a, c - b); f /= np.linalg.norm(f); out = []
    for p, q in ((a, b), (b, c)):
        d = q - p; L = np.linalg.norm(d); w = np.cross(d / L, f); t = (A - p) @ d / L ** 2; o = A - p - np.clip(t, 0, 1)[:, None] * d; out.append((t, np.linalg.norm(o, axis=1), o @ w))
    (t1, d1, s1), (t2, d2, s2) = out; k = d1 < d2; return t1, t2, np.where(k, s1, s2) * np.sign(w_out(bones, f))


def w_out(bones, f): a, b, c = bones; d = (b - a) / np.linalg.norm(b - a); return np.cross(d, f) @ (b - (a + c) / 2)
