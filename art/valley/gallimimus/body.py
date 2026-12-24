"""Gallimimus bullatus: neck, trunk, tail, limbs and loose feathers. World: x forward (0 = hip joint), y left, z up, metres.
BUILT AT 1.6 TIMES LIFE SIZE so folds, coat and cameras work as for the big animals; rig.py shrinks everything once, by LIFE.
Outline measured from the size drawing by PaleoGeekSquared (CC BY-SA 4.0, 1 m grid): about 6 m long, 1.9 m to the top of the back. Its legs are mid-stride, so these are set from the bones instead: thigh 66 cm, shin about 73, foot about 52, and a hand 0.61 of the upper arm."""
import numpy as np
from quad import spine, leg_loft, BODY, LEGROT
from feather import pair

LIFE = .625
# world x, top, bottom, half-width: tail and trunk
SP = np.array([
 [2.22, 2.80, 2.54, .06], [2.10, 2.90, 2.38, .16], [1.94, 2.94, 2.17, .25], [1.72, 2.96, 1.99, .325], [1.45, 2.97, 1.88, .355], [1.15, 2.985, 1.835, .38], [.80, 3.015, 1.84, .385], [.45, 3.025, 1.875, .37], [.10, 3.02, 1.91, .345],
 [-.20, 2.995, 1.94, .31], [-.50, 2.97, 1.965, .27], [-.80, 2.925, 1.995, .24], [-1.19, 2.85, 2.09, .195], [-1.69, 2.74, 2.17, .152], [-2.19, 2.63, 2.21, .122], [-2.69, 2.585, 2.26, .102], [-3.19, 2.60, 2.34, .087], [-3.69, 2.61, 2.415, .073], [-4.20, 2.585, 2.445, .057], [-4.60, 2.52, 2.41, .042], [-4.95, 2.43, 2.34, .027], [-5.15, 2.37, 2.31, .014]])
SEC = {
 -2.22: [(.42, .955), (.82, .80), (1.0, .50), (.86, .20), (.46, .05)],
 -1.72: [(.32, .960), (.68, .83), (.98, .54), (.88, .24), (.46, .05)],
 -1.00: [(.28, .960), (.62, .84), (.96, .56), (.96, .30), (.54, .05)],
 -.10: [(.28, .962), (.62, .85), (.96, .58), (.96, .30), (.52, .05)],
 .80: [(.32, .960), (.68, .83), (.98, .56), (.90, .26), (.48, .05)],
 1.90: [(.38, .955), (.80, .79), (1.0, .50), (.86, .22), (.44, .05)],
 5.15: [(.42, .92), (.84, .74), (1.0, .48), (.88, .24), (.46, .08)]}
# the neck as a bent tube: x, z, half-depth, half-width
NECK = np.array([(1.30, 2.50, .46, .34), (1.80, 2.60, .335, .25), (2.18, 2.67, .230, .185), (2.56, 2.75, .172, .150), (2.92, 2.90, .148, .128), (3.21, 3.14, .128, .104), (3.41, 3.43, .112, .086), (3.55, 3.69, .088, .072), (3.63, 3.79, .060, .058)])
NECKLINE = NECK[1:-1, :2]


def line():
    """Middle line from tail tip to skull: x, z, half-depth square to the line, length along it (0 at the hip)."""
    k = SP[::-1]; k = k[k[:, 0] < 1.5]; m = (k[:, 1] + k[:, 2]) / 2; sl = np.gradient(m, k[:, 0]); a = np.c_[k[:, 0], m, (k[:, 1] - k[:, 2]) / 2 / np.sqrt(1 + sl ** 2)]; q = np.vstack([a, NECK[1:, :3], [(3.80, 3.98, .10)]])
    t = np.r_[0, np.cumsum(np.hypot(*np.diff(q[:, :2], axis=0).T))]; tt = np.linspace(0, t[-1], 900); C = np.stack([np.interp(tt, t, q[:, i]) for i in range(3)], 1); ker = np.ones(41) / 41; C = np.stack([np.convolve(np.pad(C[:, i], 20, mode='edge'), ker, 'valid') for i in range(3)], 1)
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(C[:, :2], axis=0).T))]; return np.c_[C, s - np.interp(0, C[:, 0], s)]


LINE = line()


def along(A):
    """For points: length along the body from the hip (forward is +), height across it 0 (belly) .. 1 (back), forward direction (x, z)."""
    from scipy.spatial import cKDTree
    d, i = cKDTree(LINE[:, :2]).query(A[:, [0, 2]], k=24); w = 1 / (d + .02) ** 2; w /= w.sum(1)[:, None]; T = np.gradient(LINE[:, :2], axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; s = (w * LINE[i, 3]).sum(1); t = (T[i] * w[..., None]).sum(1); t /= np.linalg.norm(t, axis=1)[:, None]
    c = np.stack([np.interp(s, LINE[:, 3], LINE[:, k]) for k in (0, 1, 2)], 1); h = -(A[:, 0] - c[:, 0]) * t[:, 1] + (A[:, 2] - c[:, 1]) * t[:, 0]; return s, np.clip(.5 + .5 * h / c[:, 2], -.1, 1.1), t


def add_trunk(m):
    m.group('body', .11); m.vol('body', spine(SP, SEC, .010), rot=BODY); U, O, F = (0, 0, 1), (0, 1, 0), (1, 0, 0); T = lambda pts, k, w, n=60: m.tube('body', np.array(pts, float), k, wide=w, n=n)
    m.tube('body', np.array([(x, 0, z, b, a) for x, z, a, b in NECK]), .14, wide=O, n=160)
    T([[1.62, .19, 2.46, .16, .06], [1.30, .265, 2.38, .32, .09], [.92, .295, 2.32, .36, .09], [.56, .285, 2.33, .28, .08], [.30, .26, 2.36, .16, .05]], .20, U)       # rib cage
    T([[1.95, 0, 2.24, .15, .10], [1.70, 0, 2.06, .22, .11], [1.40, 0, 1.93, .20, .10], [1.05, 0, 1.88, .14, .06]], .16, O)                                      # breast
    T([[.60, .18, 2.62, .16, .06], [.20, .235, 2.58, .27, .08], [-.20, .215, 2.55, .27, .08], [-.60, .14, 2.50, .15, .05]], .24, U)                               # long hip bones
    T([[-.10, .22, 2.32, .26, .12], [-.55, .20, 2.28, .27, .12], [-1.05, .13, 2.32, .20, .09], [-1.70, .07, 2.38, .12, .055], [-2.4, .03, 2.38, .06, .03]], .16, U)   # thigh-to-tail muscle
    T([[2.90, .05, 2.93, .05, .04], [2.52, .08, 2.80, .10, .06], [2.12, .13, 2.76, .15, .07], [1.75, .21, 2.70, .16, .06]], .12, U)                               # neck muscle onto the shoulder
    T([[3.52, .015, 3.66, .03, .03], [3.42, .03, 3.36, .04, .04], [3.25, .035, 3.08, .045, .045], [2.98, .04, 2.80, .055, .05], [2.58, .045, 2.62, .06, .05]], .09, O)    # windpipe


# height, back x, front x, inner y, outer y. Hip (0, 2.65), knee (.68, 1.84), ankle (-.03, .90), ball of the foot (.285, .12)
HIND = np.array([
 [2.84, -.30, .28, .00, .24], [2.66, -.44, .46, .02, .345], [2.44, -.46, .60, .05, .405], [2.24, -.36, .67, .08, .428], [2.04, -.13, .755, .105, .425], [1.86, .17, .805, .125, .405], [1.70, .20, .73, .145, .385],
 [1.55, .135, .585, .160, .368], [1.40, .075, .455, .172, .350], [1.25, .025, .330, .182, .328], [1.10, -.030, .205, .190, .312], [.98, -.090, .108, .192, .308], [.90, -.122, .052, .192, .308],
 [.80, -.072, .080, .196, .304], [.65, -.004, .132, .199, .301], [.50, .062, .190, .199, .301], [.35, .116, .252, .196, .306], [.22, .160, .318, .190, .316], [.14, .182, .350, .186, .322]])
FY = .250      # middle line of a foot
TOES = {2: (.212, -13, .245, .040), 3: (.252, 2, .325, .044), 4: (.292, 17, .270, .038)}       # side offset, angle, length, radius: three toes, no fourth


def add_hind(m):
    F, O = (1, 0, 0), (0, 1, 0); m.group('hind', .09); m.vol('hind', leg_loft(HIND, .008, .54), rot=LEGROT); T = lambda pts, k, w, n=40: m.tube('hind', pts, k, wide=w, n=n)
    T([(.30, .18, 2.62, .12, .05), (.48, .29, 2.36, .16, .08), (.60, .32, 2.12, .14, .085), (.66, .30, 1.92, .09, .07), (.66, .28, 1.78, .05, .05)], .08, F)                   # front of the thigh
    T([(-.04, .24, 2.62, .18, .05), (.06, .36, 2.36, .22, .07), (.22, .38, 2.10, .18, .07), (.42, .36, 1.88, .10, .06)], .09, F)
    T([(-.30, .19, 2.44, .13, .07), (-.22, .29, 2.22, .16, .08), (.00, .33, 1.98, .14, .08), (.24, .32, 1.76, .08, .06)], .09, F)                                          # hamstrings
    T([(.38, .28, 1.82, .11, .090), (.25, .295, 1.62, .155, .108), (.145, .285, 1.42, .115, .088), (.04, .255, 1.18, .042, .044), (-.06, .25, 1.02, .026, .030)], .06, F)           # calf
    T([(.62, .26, 1.76, .06, .06), (.49, .27, 1.56, .055, .05), (.32, .26, 1.32, .042, .042), (.12, .25, 1.05, .034, .036)], .05, F)                                        # shin
    T([(.010, .206, .99, .040, .016), (-.032, .200, .905, .064, .022), (-.010, .206, .82, .040, .016)], .05, F)                                                                                       # ankle
    T([(.010, .294, .99, .040, .016), (-.032, .300, .905, .064, .022), (-.010, .294, .82, .040, .016)], .05, F)
    T([(-.100, .25, .92, .024, .034), (-.052, .25, .76, .024, .030), (.042, .25, .52, .024, .030), (.128, .25, .30, .032, .036), (.192, .25, .17, .046, .048), (.212, .25, .095, .046, .052)], .045, O)            # heel cord
    for y0, y1 in ((.224, .206), (.250, .252), (.276, .298)): T([(.035, y0, .82, .012, .020), (.150, (y0 + y1) / 2, .52, .017, .025), (.275, y1, .20, .026, .030)], .015, O)      # three long foot bones, the middle one pinched at the top
    T([(.215, FY, .070, .036, .032), (.270, FY + .002, .072, .066, .052), (.325, FY + .004, .058, .060, .040)], .045, O)                                                  # ball of the foot
    for k, (y0, ang, L, r) in TOES.items():
        nm = f'toe{k}'; m.group(nm, .022); a = np.radians(ang); d = np.array([np.cos(a), np.sin(a), 0]); o = np.array([.285, y0, 0]); nj = {2: 2, 3: 3, 4: 4}[k]; P = []
        for t in np.linspace(0, 1, 6 * nj + 1): c = np.cos(t * nj * 2 * np.pi); rr = r * (1 - .22 * t) * (1 - .08 * c); P.append((*(o + d * L * t)[:2], .085 * (1 - t) ** 2.2 + r * .84 + .010 * np.sin(t * np.pi), rr, rr * (1.02 - .10 * t)))
        m.tube(nm, P, 0, wide=(-d[1], d[0], 0), n=60); e = np.array(P[-1][:3]); m.claws.append((e - d * r * .75 + [0, 0, .002], d + [0, 0, .10], d + [0, 0, -.42], .130, r * .66, r * .56, 'claw'))      # long, nearly flat running claws


SHO, ELB, WRI = np.array([1.76, .300, 2.24]), np.array([1.190, .490, 1.650]), np.array([1.530, .475, 1.135])      # upper arm .85, forearm .62: elbows held out, clear of the knees
FIN = {1: [WRI + [.050, -.040, -.115], WRI + [.085, -.062, -.215], WRI + [.100, -.070, -.330]], 2: [WRI + [.048, 0, -.165], WRI + [.080, 0, -.275], WRI + [.090, -.004, -.400]], 3: [WRI + [.020, .036, -.160], WRI + [.040, .046, -.260], WRI + [.042, .046, -.365]]}
CLAW = {1: (.155, .025, .013), 2: (.150, .024, .0125), 3: (.135, .022, .012)}                   # length round the curve, half-height, half-width: only gently curved


def add_arm(m):
    F, O, U = (1, 0, 0), (0, 1, 0), (0, 0, 1); m.group('arm', .13); T = lambda pts, k, w=F, n=40: m.tube('arm', [tuple(p) for p in pts], k, wide=w, n=n)
    T([(1.02, .24, 2.62, .05, .03), (1.32, .275, 2.50, .08, .04), (1.58, .28, 2.36, .12, .055), (1.71, .295, 2.24, .115, .070), (1.61, .355, 2.08, .108, .078), (1.42, .425, 1.88, .085, .068), (*(ELB + [.01, -.005, .012]), .064, .060)], 0)      # shoulder blade, shoulder, upper arm
    T([(1.90, .06, 2.24, .12, .05), (1.80, .18, 2.20, .13, .055), (1.64, .29, 2.16, .09, .05)], .14, U)                                                                  # breast muscle
    fo = lambda t: ELB * (1 - t) + WRI * t; T([(*fo(0.), .064, .062), (*fo(.25), .070, .060), (*fo(.62), .054, .048), (*fo(.96), .043, .044)], .05, U)                              # forearm
    T([(*(WRI + [-.01, 0, .02]), .044, .044), (*(WRI + [.02, -.002, -.07]), .060, .036), (*(WRI + [.042, -.002, -.150]), .056, .030)], .035)                                      # long narrow palm
    for k, r in ((1, .027), (2, .027), (3, .024)):
        nm = f'fin{k}'; m.group(nm, .016); P = [WRI + (np.array(FIN[k][0]) - WRI) * .35] + [np.array(p) for p in FIN[k]]; R = [r * 1.05, r * 1.12, r * 1.0, r * 1.02]; Q = []
        for t in np.linspace(0, 3, 19): i = min(int(t), 2); f = t - i; Q.append((*(P[i] * (1 - f) + P[i + 1] * f), (R[i] * (1 - f) + R[i + 1] * f) * (1 - .10 * np.sin(np.pi * f)), (R[i] * (1 - f) + R[i + 1] * f) * (.92 - .08 * np.sin(np.pi * f))))
        m.tube(nm, Q, 0, wide=F); d0 = P[-1] - P[-2]; d0 /= np.linalg.norm(d0); L, rh, rw = CLAW[k]; m.claws.append((P[-1] - d0 * .020, d0 + [.08, 0, 0], d0 + [-.38, -.04, -.10], L, rh, rw, 'hand'))


def vanes():
    """Loose plumes where the coat hangs free: a wing-like fringe behind the forearm, as adult Ornithomimus had, and a drooping plume under the end of the tail. kind 0 arm, 2 tail."""
    Q = []; r = np.random.default_rng(12); mix = lambda a, b, t: np.array(a, float) * (1 - t) + np.array(b, float) * t
    def plume(p, d, up, L, w, kind, droop, sweep=0., rough=.03, soft=True): Q.append(dict(root=np.array(p) + r.normal(0, .006, 3), dir=np.array(d, float) + r.normal(0, rough, 3), up=np.array(up, float) + r.normal(0, .06, 3), L=L * r.uniform(.90, 1.10), w=w * r.uniform(.9, 1.12), droop=droop + r.uniform(-4, 5), sweep=sweep + r.uniform(-5, 5), lead=.42 if kind == 0 else .5, kind=kind, joint='', order=r.random(), **({'lock': True} if soft else {})))
    out = (.18, 1, .10)
    for row, (n, L, w, y, k) in enumerate(((17, .43, .046, .0, -.040), (15, .31, .042, .022, -.020), (12, .20, .038, .042, .008))):      # back of the forearm: long plumes, two rows of coverts over their roots, all lying the same way
        for i in range(n): t = i / (n - 1); plume(mix(ELB + [-.01, y, k], WRI + [-.015, y * .8, k * .4 - .03], t), mix((-.93, .05, -.36), (-.42, .04, -.91), t ** .9), out, L * (1 - .28 * t) * (.72 + .28 * min(1, t / .25)), w * (1 - .12 * t), 0, 12, -8, .025, False)
    for row in range(3):
        for i in range(19):                                                                                          # under the far half of the tail, longer towards the tip
            x = -2.70 - 2.30 * (i + .33 * row) / 19; wd, bt, tp = (np.interp(x, SP[::-1, 0], SP[::-1, k]) for k in (3, 2, 1)); plume((x, wd * (.20 + .28 * row), bt + (.10 + .16 * row) * (tp - bt)), (-.80, .04, -.62 + .14 * row), (0, .75, .65), np.interp(x, [-5.0, -4.4, -3.5, -2.70], [.50, .48, .36, .20]) * (1 - .12 * row), .044, 2, 24)
    for i in range(14): a = (i % 7) / 6; plume((-5.00 - .012 * (i % 5), .006 + .010 * a, 2.325 + .055 * a), (-.86, .08 * a, -.52 + .26 * a), (0, .6, .8), (.36, .50, .43, .54, .39)[i % 5], .042, 2, 26)              # tail tip
    return pair(Q)
