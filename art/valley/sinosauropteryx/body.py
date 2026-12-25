"""Sinosauropteryx prima: trunk, tail, limbs and loose fuzz. World: x forward (0 = hip joint), y left, z up.
BUILT AT ABOUT EIGHT TIMES LIFE SIZE so folds, coat, baking and cameras work as for the big animals; rig.py shrinks everything once, by LIFE.
Side outline measured from Jaime Headden's skeletal of NIGP 127587 (CC BY 3.0, 120 px = 10 cm), the bigger of the two well-known skeletons: thigh 86 mm, shin 97, skull 97. The neck is raised from level, and the coat's depth is added on top, as in Robert Nicholls's restoration for Smithwick and others 2017. Widths follow their cut through the chest, about 0.65 as wide as deep."""
import numpy as np
from quad import spine, leg_loft, BODY, LEGROT
from feather import pair

LIFE = .127
# world x, top, bottom, half-width. The tail is as thick as its coat
SP = np.array([
 [2.34, 2.340, 2.170, .035], [2.24, 2.405, 2.085, .090], [2.12, 2.405, 2.010, .122], [1.98, 2.350, 1.915, .138], [1.84, 2.262, 1.805, .150], [1.70, 2.165, 1.685, .164], [1.56, 2.085, 1.560, .184], [1.41, 2.030, 1.450, .210], [1.22, 2.002, 1.350, .236],
 [1.00, 2.002, 1.278, .255], [.75, 2.015, 1.240, .266], [.50, 2.028, 1.220, .266], [.25, 2.032, 1.222, .254], [.00, 2.025, 1.270, .234], [-.20, 2.010, 1.355, .216], [-.40, 1.990, 1.445, .202], [-.65, 1.966, 1.520, .188], [-.95, 1.940, 1.560, .174],
 [-1.30, 1.916, 1.585, .160], [-1.70, 1.900, 1.605, .146], [-2.10, 1.898, 1.630, .134], [-2.50, 1.908, 1.660, .124], [-2.90, 1.924, 1.695, .114], [-3.30, 1.938, 1.732, .102], [-3.70, 1.944, 1.766, .088], [-4.05, 1.936, 1.790, .072], [-4.35, 1.918, 1.804, .056], [-4.62, 1.892, 1.812, .038], [-4.82, 1.866, 1.822, .018]])
SEC = {
 -2.10: [(.40, .960), (.78, .81), (1.0, .52), (.90, .23), (.50, .05)],
 -1.55: [(.36, .962), (.74, .82), (.98, .52), (.95, .25), (.54, .05)],
 -1.05: [(.32, .960), (.68, .83), (.97, .54), (.96, .25), (.56, .05)],
 -.40: [(.30, .958), (.66, .84), (.97, .57), (.97, .28), (.58, .055)],
 .05: [(.30, .956), (.68, .84), (1.0, .58), (.94, .29), (.54, .06)],
 .60: [(.36, .955), (.76, .82), (1.0, .53), (.88, .25), (.48, .06)],
 2.10: [(.40, .955), (.78, .80), (1.0, .50), (.86, .23), (.44, .05)],
 4.82: [(.42, .94), (.84, .77), (1.0, .50), (.88, .24), (.46, .07)]}
NECKLINE = np.array([(x, (t + b) / 2) for x, t, b, w in SP[(SP[:, 0] >= 1.2) & (SP[:, 0] < 2.2)]][::-1])


def line():
    """Middle line from tail tip to skull: x, z, half-depth square to the line, length along it (0 at the hip)."""
    k = SP[SP[:, 0] < 2.0][::-1]; m = (k[:, 1] + k[:, 2]) / 2; sl = np.gradient(m, k[:, 0]); q = np.vstack([np.c_[k[:, 0], m, (k[:, 1] - k[:, 2]) / 2 / np.sqrt(1 + sl ** 2)], [(2.30, 2.25, .18), (2.70, 2.20, .13)]])
    t = np.r_[0, np.cumsum(np.hypot(*np.diff(q[:, :2], axis=0).T))]; tt = np.linspace(0, t[-1], 900); C = np.stack([np.interp(tt, t, q[:, i]) for i in range(3)], 1); ker = np.ones(41) / 41; C = np.stack([np.convolve(np.pad(C[:, i], 20, mode='edge'), ker, 'valid') for i in range(3)], 1)
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(C[:, :2], axis=0).T))]; return np.c_[C, s - np.interp(0, C[:, 0], s)]


LINE = line()


def along(A):
    """For points: length along the body from the hip (forward is +), height across it 0 (belly) .. 1 (back), forward direction (x, z)."""
    from scipy.spatial import cKDTree
    d, i = cKDTree(LINE[:, :2]).query(A[:, [0, 2]], k=24); w = 1 / (d + .02) ** 2; w /= w.sum(1)[:, None]; T = np.gradient(LINE[:, :2], axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; s = (w * LINE[i, 3]).sum(1); t = (T[i] * w[..., None]).sum(1); t /= np.linalg.norm(t, axis=1)[:, None]
    c = np.stack([np.interp(s, LINE[:, 3], LINE[:, k]) for k in (0, 1, 2)], 1); h = -(A[:, 0] - c[:, 0]) * t[:, 1] + (A[:, 2] - c[:, 1]) * t[:, 0]; return s, np.clip(.5 + .5 * h / c[:, 2], -.1, 1.1), t


def add_trunk(m, h=.007):
    m.group('body', .08); m.vol('body', spine(SP, SEC, h), rot=BODY); U, O = (0, 0, 1), (0, 1, 0); T = lambda pts, k, w, n=60: m.tube('body', np.array(pts, float), k, wide=w, n=n)
    T([[1.30, .12, 1.72, .08, .03], [1.02, .205, 1.66, .20, .045], [.72, .228, 1.62, .23, .05], [.42, .205, 1.62, .17, .04], [.22, .17, 1.66, .09, .03]], .14, U)                      # rib cage
    T([[1.52, 0, 1.62, .07, .05], [1.36, 0, 1.49, .10, .07], [1.14, 0, 1.38, .11, .07], [.86, 0, 1.31, .08, .04]], .12, O)                                                              # breast
    T([[.42, .10, 1.76, .08, .03], [.12, .150, 1.73, .13, .045], [-.18, .140, 1.72, .12, .045], [-.48, .09, 1.72, .07, .03]], .18, U)                                                   # hip bones
    T([[-.05, .14, 1.68, .13, .07], [-.40, .135, 1.68, .13, .075], [-.85, .10, 1.72, .10, .06], [-1.40, .05, 1.74, .06, .04]], .11, U)                                                  # thigh-to-tail muscle
    T([[2.10, .05, 2.26, .06, .03], [1.86, .075, 2.10, .09, .045], [1.60, .11, 1.93, .11, .05], [1.34, .165, 1.80, .11, .04], [1.08, .20, 1.76, .05, .02]], .11, U)                       # neck onto the shoulder blade


# height, back x, front x, inner y, outer y. Hip (0, 1.80), knee (.40, 1.225), ankle (-.06, .58), ball of the foot (.10, .085). Coat down to just above the ankle; the long foot is bare
HIND = np.array([
 [2.02, -.16, .16, .00, .100], [1.93, -.27, .27, .00, .170], [1.80, -.335, .36, .00, .228], [1.66, -.315, .420, .012, .258], [1.52, -.225, .455, .030, .270], [1.40, -.100, .475, .052, .268], [1.30, .010, .488, .072, .260],
 [1.22, .085, .488, .085, .252], [1.12, .100, .440, .086, .246], [1.00, .050, .352, .090, .242], [.88, -.022, .250, .097, .232], [.76, -.088, .148, .106, .220], [.67, -.130, .064, .114, .210], [.58, -.140, .008, .118, .206],
 [.48, -.118, .010, .122, .202], [.34, -.066, .056, .122, .204], [.22, -.018, .106, .116, .210], [.14, .036, .130, .124, .204], [.095, .066, .124, .136, .192]])
FY = .164      # middle line of a foot
TX = .100      # where the toes leave the ball of the foot
TOES = {2: (.138, -17, .245, .031, .085), 3: (.165, 2, .350, .033, .092), 4: (.192, 20, .275, .030, .080)}      # side offset, angle out, length, radius, claw


def add_hind(m):
    F, O = (1, 0, 0), (0, 1, 0); m.group('hind', .06); m.vol('hind', leg_loft(HIND, .006, .54), rot=LEGROT); T = lambda pts, k, w=F, n=40: m.tube('hind', pts, k, wide=w, n=n)
    T([(.15, .11, 1.90, .05, .025), (.280, .165, 1.70, .075, .050), (.370, .195, 1.52, .080, .056), (.420, .195, 1.36, .058, .050), (.430, .190, 1.24, .03, .034)], .05)        # front of the thigh
    T([(-.02, .11, 1.90, .08, .03), (.03, .185, 1.70, .120, .056), (.11, .205, 1.52, .105, .060), (.22, .205, 1.36, .064, .046)], .06)
    T([(-.24, .09, 1.76, .06, .04), (-.19, .155, 1.62, .085, .060), (-.07, .185, 1.46, .080, .060), (.07, .190, 1.30, .056, .050)], .06)                                         # hamstrings
    T([(.24, .180, 1.18, .045, .045), (.155, .182, 1.03, .070, .060), (.065, .176, .87, .046, .040), (-.030, .170, .70, .022, .024)], .04)                                       # calf
    T([(-.055, .140, .585, .016, .018), (-.055, .190, .585, .016, .018)], .03)                                                                                                  # ankle
    T([(-.115, .165, .60, .010, .012), (-.105, .165, .48, .014, .016), (-.060, .165, .33, .014, .016), (.01, .165, .19, .020, .02)], .02, O)                                       # heel cord
    for y0, y1 in ((.144, .138), (.165, .166), (.186, .194)): T([(-.010, y0, .54, .008, .011), (.030, (y0 + y1) / 2, .34, .013, .015), (.098, y1, .150, .018, .019)], .011, O)      # three long foot bones
    T([(.080, FY, .066, .022, .024), (.110, FY + .001, .056, .046, .032), (.150, FY + .003, .050, .046, .028)], .03, O)                                                          # sole pad
    for k, (y0, ang, L, r, cl) in TOES.items():
        nm = f'toe{k}'; m.group(nm, .014); a = np.radians(ang); d = np.array([np.cos(a), np.sin(a), 0]); o = np.array([TX, y0, 0]); nj = 3 + (k == 3); P = []
        for t in np.linspace(0, 1, 6 * nj + 1): c = np.cos(t * nj * 2 * np.pi); rr = r * (1 - .26 * t) * (1 - .10 * c); P.append((*(o + d * L * t)[:2], .062 * (1 - t) ** 2.4 + r * .84 + .008 * np.sin(t * np.pi), rr, rr * (1.02 - .11 * t)))
        m.tube(nm, P, 0, wide=(-d[1], d[0], 0), n=60); e = np.array(P[-1][:3]); m.claws.append((e - d * r * .62 + [0, 0, .006], d + [0, 0, .10], d + [0, 0, -.68], cl, r * .72, r * .52, 'toe'))
    m.group('toe1', .014); P = [(-.018, .140, .262, .015, .015), (-.040, .122, .215, .016, .014), (-.044, .112, .176, .013, .012)]; m.tube('toe1', P, 0, wide=O); m.claws.append((np.array(P[-1][:3]) + [0, 0, .010], (0, -.25, -1), (.55, -.1, -.75), .055, .012, .009, 'toe'))      # small first toe, clear of the ground


# upper arm and forearm together only 30% as long as thigh and shin; the hand nearly as long as both, with a thumb thicker than the forearm bones (Currie and Chen 2001)
SHO, ELB, WRI = np.array([1.30, .215, 1.500]), np.array([1.130, .300, 1.330]), np.array([1.300, .290, 1.240])
FIN = {1: [WRI + [.066, -.024, -.052], WRI + [.150, -.048, -.142], WRI + [.176, -.056, -.196]], 2: [WRI + [.076, .000, -.112], WRI + [.110, -.004, -.186], WRI + [.126, -.012, -.268]], 3: [WRI + [.040, .020, -.104], WRI + [.050, .020, -.160], WRI + [.050, .014, -.210]]}


def add_arm(m):
    F, U = (1, 0, 0), (0, 0, 1); m.group('arm', .07); T = lambda pts, k, w=F, n=40: m.tube('arm', [tuple(p) for p in pts], k, wide=w, n=n)
    T([(.84, .15, 1.84, .04, .02), (1.04, .195, 1.76, .06, .026), (1.20, .208, 1.64, .085, .040), (1.285, .225, 1.525, .085, .052), (1.225, .262, 1.425, .068, .050), (*(ELB + [.008, -.004, .010]), .050, .046)], 0)      # shoulder blade, shoulder, upper arm
    T([(1.38, .05, 1.47, .06, .035), (1.34, .13, 1.46, .07, .035), (1.26, .20, 1.45, .05, .03)], .09, U)                                                                     # breast muscle
    fo = lambda t: ELB * (1 - t) + WRI * t; T([(*fo(0.), .047, .045), (*fo(.35), .050, .042), (*fo(.98), .034, .032)], .04, U)                                                    # forearm
    T([(*(WRI + [-.008, 0, .010]), .032, .030), (*(WRI + [.028, .000, -.045]), .044, .026), (*(WRI + [.052, .002, -.092]), .040, .023)], .02)                                    # palm, facing in
    for k, r, L, rh, rw, d1 in ((1, .0265, .180, .032, .018, (-.20, -.20, -.95)), (2, .0200, .130, .022, .0125, (-.60, -.15, -.80)), (3, .0155, .090, .016, .010, (-.75, -.12, -.65))):
        nm = f'fin{k}'; m.group(nm, .010); P = [WRI + (np.array(FIN[k][0]) - WRI) * .40] + [np.array(p) for p in FIN[k]]; n = len(P) - 1; Q = []
        for t in np.linspace(0, n, 6 * n + 1): i = min(int(t), n - 1); f = t - i; rr = r * (1.06 - .055 * t) * (1 - .12 * np.sin(np.pi * f)); Q.append((*(P[i] * (1 - f) + P[i + 1] * f), rr, rr * .92))
        m.tube(nm, Q, 0, wide=F); d0 = P[-1] - P[-2]; d0 /= np.linalg.norm(d0); m.claws.append((P[-1] - d0 * .016, d0, d1, L, rh, rw, 'hand'))


# pigment bands along the tail, measured from the colour drawing of Smithwick and others 2017 (CC BY 4.0): px from the tail tip, brown then white in turn; the hip is at 885
BANDS = -(885 - np.array([47, 80, 123, 165, 208, 249, 297, 333, 378, 415, 439, 462, 487, 512, 535, 554, 578, 601, 626, 650, 675, 696.])) * 4.82 / 880


def brown(s, t):
    """1 where the coat is chestnut, 0 where it is white: s along the body, t height across it. Back dark to two thirds of the way down the flank, pale below, bands down the tail that reach right round it only towards the tip."""
    on = np.searchsorted(BANDS, s) % 2 == 0; reach = np.interp(s, [-2.05, -1.70, -1.20, -.60, -.10, .30, 1.10, 1.50, 2.00, 2.40], [-.3, .12, .46, .56, .50, .38, .37, .42, .55, .62]); return on & (t > reach)


def vanes():
    """Loose locks where the coat stands clear of the body and breaks the outline: along the nape, back and tail above, under the tail below, behind the arm. Simple threads, never vaned feathers. Up to 40 mm long half way down the tail, 35 on the back, 14 on the forearm (Chen and others 1998). kind 0 body, 2 tail."""
    Q = []; r = np.random.default_rng(12); low = lambda x, k: np.interp(x, SP[::-1, 0], SP[::-1, k])
    def lock(p, d, up, L, w, kind, droop): Q.append(dict(root=np.array(p) + r.normal(0, .006, 3), dir=np.array(d, float) + r.normal(0, .09, 3), up=np.array(up, float) + r.normal(0, .12, 3), L=L * r.uniform(.75, 1.15), w=w * r.uniform(.85, 1.15), droop=droop + r.uniform(-12, 12), sweep=r.uniform(-14, 14), lead=.5, kind=kind, joint='', order=r.random(), lock=True))
    for i in range(58):                                                                                              # along the top of the tail
        x = -.9 - 3.82 * (i + .5 * r.random()) / 58; y = low(x, 3) * r.uniform(.05, .42); lock((x, y, low(x, 1) - .30 * y - .012), (-.97, .08, .19), (.3, .5, .9), np.interp(x, [-4.8, -4, -2.6, -1.7, -1.0], [.19, .25, .18, .14, .16]), .0145, 2, 9)
    for i in range(52):                                                                                              # and under it
        x = -1.15 - 3.55 * (i + .5 * r.random()) / 52; y = low(x, 3) * r.uniform(.05, .42); lock((x, y, low(x, 2) + .30 * y + .012), (-.97, .08, -.19), (.3, .5, -.9), np.interp(x, [-4.8, -4, -2.6, -1.7], [.19, .24, .17, .13]), .0145, 2, 9)
    for i in range(14): a = i / 13 * np.pi - np.pi / 2; lock((-4.74 - .05 * (i % 2), .010 * np.cos(a), 1.845 + .016 * np.sin(a)), (-.97, .14 * np.cos(a), .16 * np.sin(a) - .05), (0, .5, .8), .22, .015, 2, 6)      # tail tip
    for i in range(34): x = 2.08 - 2.7 * (i + .5 * r.random()) / 34; y = low(x, 3) * r.uniform(.05, .35); sl = (low(x + .05, 1) - low(x - .05, 1)) / .1; lock((x, y, low(x, 1) - .30 * y - .010), (-.96, .07, .17 - sl), (.3, .4, .9), np.interp(x, [-.6, .5, 1.3, 2.0], [.20, .20, .20, .13]), .0135, 0, 9)      # nape and shoulders
    for i in range(9): t = i / 8; lock(ELB * (1 - t) + (WRI + [-.02, 0, 0]) * t + [-.012, .022, -.030], (-.62 + .35 * t, .12, -.72), (.2, 1, .1), .115, .0085, 0, 10)                                                   # behind the forearm
    return pair(Q)
