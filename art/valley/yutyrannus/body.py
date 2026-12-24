"""Yutyrannus huali: trunk, tail, limbs and loose plumes. World: x forward (0 = hip joint), y left, z up, metres, LIFE SIZE.
Side outline measured from SirBlameson's size drawing of the largest specimen, ZCDM V5000 (CC0, 1 m grid), checked against its bones: thigh 85 cm and skull about 90 (Xu and others 2012). The neck is raised a little, the tail's drooping end eased. Widths are judged by eye: no top or rear view was found. Leg muscles were laid out on the Baryonyx, whose leg bones are the same length."""
import numpy as np
from quad import spine, leg_loft, BODY, LEGROT
from feather import pair

LIFE = 1.
# world x, top, bottom, half-width
SP = np.array([
 [2.46, 2.400, 2.200, .040], [2.34, 2.480, 2.115, .100], [2.21, 2.570, 2.045, .138], [2.08, 2.592, 1.960, .170], [1.94, 2.560, 1.876, .198], [1.80, 2.495, 1.790, .222], [1.66, 2.415, 1.700, .250], [1.52, 2.340, 1.595, .286], [1.36, 2.288, 1.485, .325], [1.18, 2.268, 1.390, .358],
 [1.00, 2.268, 1.325, .380], [.75, 2.276, 1.285, .392], [.50, 2.280, 1.266, .386], [.25, 2.275, 1.272, .362], [.00, 2.260, 1.305, .326], [-.20, 2.245, 1.372, .300], [-.40, 2.225, 1.458, .276], [-.65, 2.190, 1.556, .252], [-.95, 2.140, 1.640, .226],
 [-1.30, 2.080, 1.700, .196], [-1.70, 2.015, 1.730, .164], [-2.10, 1.962, 1.740, .136], [-2.50, 1.920, 1.745, .112], [-2.90, 1.888, 1.748, .090], [-3.30, 1.860, 1.746, .071], [-3.70, 1.828, 1.735, .054], [-4.05, 1.790, 1.715, .039], [-4.35, 1.745, 1.692, .026], [-4.58, 1.700, 1.672, .014]])
SEC = {
 -2.10: [(.40, .960), (.76, .80), (1.0, .52), (.90, .23), (.50, .05)],
 -1.55: [(.34, .962), (.72, .81), (.98, .50), (.95, .24), (.54, .05)],
 -1.05: [(.27, .960), (.64, .83), (.97, .54), (.96, .25), (.55, .05)],
 -.40: [(.24, .958), (.62, .84), (.97, .57), (.97, .28), (.58, .055)],
 .05: [(.25, .956), (.66, .835), (1.0, .60), (.94, .30), (.55, .06)],
 .40: [(.28, .955), (.72, .83), (1.02, .56), (.86, .27), (.46, .06)],
 1.00: [(.34, .960), (.72, .81), (1.0, .50), (.86, .23), (.42, .05)],
 2.10: [(.36, .955), (.72, .79), (1.0, .50), (.84, .22), (.38, .05)],
 4.58: [(.42, .92), (.84, .74), (1.0, .48), (.88, .24), (.46, .08)]}
_k = SP[SP[:, 0] < 2.1]
NECKLINE = np.array([(x, (t + b) / 2) for x, t, b, w in SP[SP[:, 0] >= 1.3]][::-1])


def line():
    """Middle line from tail tip to skull: x, z, half-depth square to the line, length along it (0 at the hip)."""
    k = _k[::-1]; m = (k[:, 1] + k[:, 2]) / 2; sl = np.gradient(m, k[:, 0]); q = np.vstack([np.c_[k[:, 0], m, (k[:, 1] - k[:, 2]) / 2 / np.sqrt(1 + sl ** 2)], [(2.40, 2.33, .24), (2.75, 2.29, .16)]])
    t = np.r_[0, np.cumsum(np.hypot(*np.diff(q[:, :2], axis=0).T))]; tt = np.linspace(0, t[-1], 900); C = np.stack([np.interp(tt, t, q[:, i]) for i in range(3)], 1); ker = np.ones(41) / 41; C = np.stack([np.convolve(np.pad(C[:, i], 20, mode='edge'), ker, 'valid') for i in range(3)], 1)
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(C[:, :2], axis=0).T))]; return np.c_[C, s - np.interp(0, C[:, 0], s)]


LINE = line()


def along(A):
    """For points: length along the body from the hip (forward is +), height across it 0 (belly) .. 1 (back), forward direction (x, z)."""
    from scipy.spatial import cKDTree
    d, i = cKDTree(LINE[:, :2]).query(A[:, [0, 2]], k=24); w = 1 / (d + .02) ** 2; w /= w.sum(1)[:, None]; T = np.gradient(LINE[:, :2], axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; s = (w * LINE[i, 3]).sum(1); t = (T[i] * w[..., None]).sum(1); t /= np.linalg.norm(t, axis=1)[:, None]
    c = np.stack([np.interp(s, LINE[:, 3], LINE[:, k]) for k in (0, 1, 2)], 1); h = -(A[:, 0] - c[:, 0]) * t[:, 1] + (A[:, 2] - c[:, 1]) * t[:, 0]; return s, np.clip(.5 + .5 * h / c[:, 2], -.1, 1.1), t


def add_trunk(m, h=.009):
    m.group('body', .10); m.vol('body', spine(SP, SEC, h), rot=BODY); U, O = (0, 0, 1), (0, 1, 0); T = lambda pts, k, w, n=60: m.tube('body', np.array(pts, float), k, wide=w, n=n)
    T([[1.42, .17, 1.90, .12, .05], [1.12, .295, 1.82, .26, .07], [.78, .320, 1.77, .30, .075], [.46, .300, 1.78, .24, .06], [.22, .27, 1.82, .13, .04]], .17, U)                      # rib cage
    T([[1.62, 0, 1.74, .10, .07], [1.44, 0, 1.58, .16, .10], [1.20, 0, 1.44, .16, .10], [.90, 0, 1.345, .12, .06]], .14, O)                                                                # breast
    T([[.52, .17, 2.00, .12, .05], [.18, .235, 1.96, .20, .07], [-.18, .225, 1.94, .20, .07], [-.52, .15, 1.90, .11, .05]], .20, U)                                                           # long hip bones
    T([[-.02, .20, 1.74, .16, .10], [-.40, .200, 1.76, .19, .11], [-.85, .155, 1.82, .16, .09], [-1.40, .095, 1.85, .10, .06], [-2.0, .03, 1.85, .04, .03]], .13, U)                         # thigh-to-tail muscle
    T([[2.24, .075, 2.36, .07, .04], [1.96, .115, 2.31, .13, .06], [1.68, .155, 2.17, .15, .07], [1.40, .23, 2.02, .16, .06], [1.1, .29, 1.95, .07, .03]], .11, U)                              # neck onto the shoulder blade
    T([[2.20, .085, 2.10, .05, .04], [1.98, .12, 2.02, .08, .05], [1.74, .15, 1.90, .09, .055], [1.50, .19, 1.72, .08, .05]], .08, U)
    T([[2.24, 0, 2.02, .05, .05], [2.04, 0, 1.94, .06, .055], [1.80, 0, 1.81, .06, .05], [1.60, 0, 1.68, .04, .03]], .08, O)                                                               # windpipe


# height, back x, front x, inner y, outer y. Hip (0, 1.80), knee (.44, 1.10), ankle (-.03, .52), ball of the foot (.10, .085)
HIND = np.array([
 [2.10, -.20, .14, .00, .120], [2.02, -.34, .27, .00, .215], [1.90, -.45, .39, .00, .312], [1.75, -.50, .465, .00, .368], [1.60, -.475, .505, .02, .398],
 [1.45, -.375, .512, .060, .404], [1.32, -.250, .528, .100, .400], [1.20, -.118, .540, .135, .388], [1.10, -.010, .540, .152, .374],
 [1.00, .045, .508, .148, .386], [.90, .028, .450, .146, .390], [.80, -.004, .376, .160, .374], [.70, -.046, .290, .178, .356],
 [.60, -.098, .192, .194, .342], [.52, -.126, .106, .198, .336], [.42, -.110, .098, .202, .334], [.30, -.074, .128, .196, .340], [.20, -.028, .176, .184, .352], [.13, .040, .184, .206, .332], [.095, .080, .165, .232, .306]])
FY = .268      # middle line of a foot
TX = .105      # where the toes leave the ball of the foot
TOES = {2: (.226, -16, .285, .052, .125), 3: (.274, 2, .385, .056, .140), 4: (.326, 20, .305, .050, .125)}      # side offset, angle out, length, radius, claw


def add_hind(m):
    F, O = (1, 0, 0), (0, 1, 0); m.group('hind', .08); m.vol('hind', leg_loft(HIND, .007, .56), rot=LEGROT); T = lambda pts, k, w=F, n=40: m.tube('hind', pts, k, wide=w, n=n)
    T([(.20, .155, 1.96, .05, .03), (.340, .245, 1.72, .098, .072), (.422, .290, 1.47, .100, .080), (.470, .298, 1.26, .074, .068), (.484, .290, 1.10, .036, .046)], .06)      # front of the thigh
    T([(-.02, .165, 1.98, .10, .04), (.05, .278, 1.72, .170, .080), (.13, .300, 1.47, .145, .085), (.27, .308, 1.23, .084, .064), (.36, .300, 1.08, .03, .03)], .07)
    T([(-.36, .125, 1.80, .07, .05), (-.30, .222, 1.62, .115, .085), (-.17, .268, 1.42, .112, .088), (.00, .283, 1.20, .082, .072), (.12, .280, 1.02, .042, .042)], .07)           # hamstrings
    T([(.25, .272, 1.10, .05, .05), (.165, .280, .94, .110, .100), (.065, .274, .755, .074, .064), (-.045, .270, .60, .030, .034), (-.082, .268, .51, .022, .028)], .045)            # calf
    T([(.42, .290, 1.08, .045, .045), (.355, .306, .94, .062, .054), (.225, .298, .745, .044, .040), (.055, .282, .575, .020, .024)], .035)
    T([(.475, .282, 1.150, .050, .050), (.495, .282, 1.085, .046, .046), (.475, .285, 1.02, .03, .03)], .05, O)
    T([(-.018, .234, .530, .020, .022), (-.018, .302, .530, .020, .022)], .06)                                                                                                   # ankle
    T([(-.070, .268, .62, .010, .012), (-.090, .268, .50, .023, .026), (-.078, .268, .36, .022, .022), (-.01, .268, .20, .035, .03)], .03, O)                                       # heel cord
    for y0, y1 in ((.238, .218), (.268, .272), (.298, .326)): T([(.045, y0, .50, .012, .016), (.062, (y0 + y1) / 2, .33, .020, .023), (.135, y1, .165, .028, .028)], .018, O)       # three long foot bones
    T([(.075, FY, .080, .034, .030), (.115, FY + .002, .070, .070, .046), (.170, FY + .006, .060, .076, .042)], .04, O)                                                          # sole pad
    for k, (y0, ang, L, r, cl) in TOES.items():
        nm = f'toe{k}'; m.group(nm, .020); a = np.radians(ang); d = np.array([np.cos(a), np.sin(a), 0]); o = np.array([TX, y0, 0]); nj = 3 + (k == 3); P = []
        for t in np.linspace(0, 1, 6 * nj + 1): c = np.cos(t * nj * 2 * np.pi); rr = r * (1 - .26 * t) * (1 - .08 * c); P.append((*(o + d * L * t)[:2], .070 * (1 - t) ** 2.4 + r * .82 + .012 * np.sin(t * np.pi), rr, rr * (1.02 - .11 * t)))
        m.tube(nm, P, 0, wide=(-d[1], d[0], 0), n=60); e = np.array(P[-1][:3]); m.claws.append((e - d * r * .62 + [0, 0, .008], d + [0, 0, .10], d + [0, 0, -.68], cl, r * .74, r * .54, 'toe'))
    m.group('toe1', .018); P = [(.004, .222, .262, .024, .022), (-.022, .198, .208, .024, .021), (-.026, .184, .160, .021, .019)]; m.tube('toe1', P, 0, wide=O); m.claws.append((np.array(P[-1][:3]) + [0, 0, .014], (0, -.25, -1), (.55, -.1, -.75), .080, .019, .013, 'toe'))      # small first toe, clear of the ground


# long arms with three fingers: this is not a T. rex
SHO, ELB, WRI = np.array([1.36, .315, 1.690]), np.array([1.060, .425, 1.385]), np.array([1.300, .405, 1.135])      # upper arm .44, forearm .35
FIN = {1: [WRI + [.080, -.022, -.090], WRI + [.128, -.036, -.165], WRI + [.142, -.046, -.225]], 2: [WRI + [.070, .000, -.150], WRI + [.100, -.004, -.250], WRI + [.096, -.014, -.340], WRI + [.072, -.026, -.405]], 3: [WRI + [.030, .024, -.145], WRI + [.040, .026, -.235], WRI + [.026, .018, -.300], WRI + [.008, .010, -.340]]}


def add_arm(m):
    F, O, U = (1, 0, 0), (0, 1, 0), (0, 0, 1); m.group('arm', .10); T = lambda pts, k, w=F, n=40: m.tube('arm', [tuple(p) for p in pts], k, wide=w, n=n)
    T([(.78, .20, 2.12, .035, .02), (1.02, .275, 2.02, .065, .032), (1.24, .300, 1.86, .105, .055), (1.33, .318, 1.70, .120, .074), (1.24, .358, 1.575, .108, .078), (1.13, .400, 1.460, .084, .066), (*(ELB + [.012, -.004, .012]), .064, .060)], 0)      # shoulder blade, shoulder, upper arm
    T([(1.46, .06, 1.62, .09, .05), (1.40, .18, 1.60, .10, .050), (1.28, .28, 1.58, .07, .045)], .12, U)                                                                     # breast muscle
    fo = lambda t: ELB * (1 - t) + WRI * t; T([(*fo(0.), .062, .060), (*fo(.25), .074, .064), (*fo(.62), .058, .052), (*fo(.98), .046, .044)], .05, U)                              # forearm
    T([(*(WRI + [-.012, 0, .015]), .044, .042), (*(WRI + [.030, .000, -.065]), .062, .036), (*(WRI + [.056, .000, -.130]), .058, .032)], .03)                                      # palm, facing in
    for k, r, L, rh, rw, d1 in ((1, .029, .170, .030, .0175, (-.35, -.20, -.90)), (2, .027, .150, .027, .0155, (-.85, -.18, -.45)), (3, .022, .120, .022, .0125, (-.90, -.15, -.40))):
        nm = f'fin{k}'; m.group(nm, .015); P = [WRI + (np.array(FIN[k][0]) - WRI) * .40] + [np.array(p) for p in FIN[k]]; n = len(P) - 1; Q = []
        for t in np.linspace(0, n, 6 * n + 1): i = min(int(t), n - 1); f = t - i; rr = r * (1.06 - .055 * t) * (1 - .12 * np.sin(np.pi * f)); Q.append((*(P[i] * (1 - f) + P[i + 1] * f), rr, rr * .92))
        m.tube(nm, Q, 0, wide=F); d0 = P[-1] - P[-2]; d0 /= np.linalg.norm(d0); m.claws.append((P[-1] - d0 * .020, d0, d1, L, rh, rw, 'hand'))


def vanes():
    """Loose locks where the coat hangs free of the body: filaments, never vaned feathers. On the fossils they were 16 cm long on the upper arm and stood off the tail at about 30 degrees. kind 0 arm, 2 tail, 3 throat and breast."""
    Q = []; r = np.random.default_rng(12); mix = lambda a, b, t: np.array(a, float) * (1 - t) + np.array(b, float) * t
    def plume(p, d, up, L, w, kind, droop): Q.append(dict(root=np.array(p) + r.normal(0, .008, 3), dir=np.array(d, float) + r.normal(0, .06, 3), up=np.array(up, float) + r.normal(0, .08, 3), L=L * r.uniform(.82, 1.14), w=w * r.uniform(.9, 1.15), droop=droop + r.uniform(-6, 8), sweep=r.uniform(-8, 8), lead=.5, kind=kind, joint='', order=r.random(), lock=True))
    for row in range(2):
        for i in range(9): t = (i + .5 * row) / 9; plume(mix(SHO + [-.13, .070, -.10], ELB + [-.045, .035, .03], t), (-.70, .16, -.68), (.3, 1, .1), .165, .026, 0, 14)                   # behind the upper arm
        for i in range(9): t = (i + .5 * row) / 9; plume(mix(ELB + [-.02, .040 - .03 * row, -.045], WRI + [-.045, .025 - .02 * row, -.02], t), mix((-.70, .10, -.70), (-.35, .06, -.93), t), (.2, 1, .1), .165 * (1 - .30 * t), .025, 0, 10)      # and the forearm
    low = lambda x, k: np.interp(x, SP[::-1, 0], SP[::-1, k])
    for row in range(4):
        for i in range(24):                                                                                          # under the far part of the tail, longer towards the tip
            x = -1.75 - 2.70 * (i + .25 * row) / 24
            if x > (0, -2.3, -3.4, -3.4)[row]: continue                                                              # higher up the side they would lie on the coat like flat chips
            a = .06 + .21 * row; plume((x, low(x, 3) * (.12 + .27 * row), low(x, 2) + a * (low(x, 1) - low(x, 2))), (-.93, .05, -.36 + .10 * row), (0, .6 + .1 * row, .7), np.interp(x, [-4.5, -3.9, -3.0, -2.3, -1.75], [.32, .30, .24, .17, .10]) * (1 - .08 * row), .030, 2, 20)
    for i in range(20): a = (i % 6) / 5; plume((-4.38 - .05 * (i // 6), .004 + .010 * a, 1.685 + .040 * a), (-.94, .10 * a, -.28 + .32 * a), (0, .6, .8), (.30, .36, .33, .28)[i // 6] * r.uniform(.85, 1.1), .030, 2, 18)              # tail tip
    for row in range(2):
        for i in range(17): x = 2.02 - 1.10 * (i + .5 * row) / 17; plume((x, low(x, 3) * (.10 + .34 * row), low(x, 2) + (.035 + .055 * row)), (-.88, .06, -.48 + .06 * row), (0, .5 + .3 * row, -.7 + .5 * row), np.interp(x, [.9, 1.3, 1.8, 2.02], [.13, .17, .17, .11]), .027, 3, 14)      # throat and breast
    return pair(Q)
