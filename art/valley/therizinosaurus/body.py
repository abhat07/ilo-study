"""Therizinosaurus cheloniformis, life size: neck, trunk, tail, limbs and long filaments. World: x forward (0 = hip joint), y left, z up, metres.
Only the arms, some ribs and a hind foot are known. Outline measured from the size drawing by PaleoNeolitic (CC0, 1 m grid), itself filled in from relatives (Nothronychus, Segnosaurus, Alxasaurus). Arm bones: upper arm 76 cm, forearm 62, hand 29 + 28, claws over 50."""
import numpy as np
from quad import spine, leg_loft, BODY, LEGROT
from feather import pair

# world x, top, bottom, half-width: tail and trunk
SP = np.array([
 [1.90, 2.98, 2.66, .06], [1.80, 3.22, 2.46, .22], [1.66, 3.42, 2.31, .37], [1.46, 3.57, 2.12, .49], [1.22, 3.66, 1.91, .60], [.96, 3.68, 1.67, .69], [.68, 3.63, 1.46, .76], [.38, 3.53, 1.31, .80], [.05, 3.40, 1.24, .79], [-.25, 3.22, 1.23, .73],
 [-.52, 3.00, 1.27, .63], [-.78, 2.78, 1.38, .52], [-1.02, 2.58, 1.53, .44], [-1.25, 2.42, 1.58, .37], [-1.55, 2.21, 1.56, .31], [-1.87, 2.03, 1.54, .26], [-2.20, 1.92, 1.54, .215], [-2.55, 1.86, 1.55, .18], [-3.00, 1.81, 1.55, .145], [-3.40, 1.72, 1.48, .115], [-3.75, 1.56, 1.34, .088], [-4.02, 1.38, 1.20, .06], [-4.20, 1.22, 1.11, .03]])
SEC = {
 -1.92: [(.42, .955), (.82, .80), (1.0, .50), (.86, .20), (.46, .05)],
 -1.52: [(.32, .960), (.68, .83), (.98, .52), (.88, .21), (.46, .05)],
 -.80: [(.28, .960), (.62, .84), (.96, .52), (.96, .25), (.56, .05)],
 .00: [(.26, .962), (.58, .85), (.90, .56), (1.0, .28), (.62, .055)],
 .80: [(.30, .960), (.66, .82), (.98, .52), (.92, .22), (.50, .05)],
 1.60: [(.38, .955), (.80, .78), (1.0, .48), (.86, .20), (.44, .05)],
 4.20: [(.42, .92), (.84, .74), (1.0, .48), (.88, .24), (.46, .08)]}
# the neck as a bent tube: x, z, half-depth, half-width
NECK = np.array([(.90, 2.92, .62, .50), (1.34, 3.03, .54, .42), (1.70, 3.19, .43, .33), (1.98, 3.42, .335, .255), (2.20, 3.73, .270, .205), (2.40, 4.07, .230, .175), (2.63, 4.38, .200, .155), (2.92, 4.57, .180, .142), (3.22, 4.64, .167, .132), (3.46, 4.63, .155, .124)])
NECKLINE = NECK[1:-1, :2]


def line():
    """Middle line from tail tip to skull: x, z, half-depth square to the line, length along it (0 at the hip)."""
    k = SP[::-1]; k = k[k[:, 0] < 1.2]; m = (k[:, 1] + k[:, 2]) / 2; sl = np.gradient(m, k[:, 0]); a = np.c_[k[:, 0], m, (k[:, 1] - k[:, 2]) / 2 / np.sqrt(1 + sl ** 2)]; q = np.vstack([a, NECK[1:, :3], [(3.70, 4.60, .14)]])
    t = np.r_[0, np.cumsum(np.hypot(*np.diff(q[:, :2], axis=0).T))]; tt = np.linspace(0, t[-1], 900); C = np.stack([np.interp(tt, t, q[:, i]) for i in range(3)], 1); ker = np.ones(41) / 41; C = np.stack([np.convolve(np.pad(C[:, i], 20, mode='edge'), ker, 'valid') for i in range(3)], 1)
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(C[:, :2], axis=0).T))]; return np.c_[C, s - np.interp(0, C[:, 0], s)]


LINE = line()


def along(A):
    """For points: length along the body from the hip (forward is +), height across it 0 (belly) .. 1 (back), forward direction (x, z)."""
    from scipy.spatial import cKDTree
    d, i = cKDTree(LINE[:, :2] / [1, 1]).query(A[:, [0, 2]], k=24); w = 1 / (d + .02) ** 2; w /= w.sum(1)[:, None]; T = np.gradient(LINE[:, :2], axis=0); T /= np.linalg.norm(T, axis=1)[:, None]; s = (w * LINE[i, 3]).sum(1); t = (T[i] * w[..., None]).sum(1); t /= np.linalg.norm(t, axis=1)[:, None]
    c = np.stack([np.interp(s, LINE[:, 3], LINE[:, k]) for k in (0, 1, 2)], 1); h = -(A[:, 0] - c[:, 0]) * t[:, 1] + (A[:, 2] - c[:, 1]) * t[:, 0]; return s, np.clip(.5 + .5 * h / c[:, 2], -.1, 1.1), t


def add_trunk(m):
    m.group('body', .16); m.vol('body', spine(SP, SEC, .012), rot=BODY); U, O, F = (0, 0, 1), (0, 1, 0), (1, 0, 0); T = lambda pts, k, w, n=60: m.tube('body', np.array(pts, float), k, wide=w, n=n)
    m.tube('body', np.array([(x, 0, z, b, a) for x, z, a, b in NECK]), .16, wide=O, n=160)
    T([[1.66, .30, 2.72, .20, .10], [1.36, .50, 2.62, .46, .14], [.95, .58, 2.50, .62, .15], [.50, .63, 2.42, .60, .14], [.12, .60, 2.34, .36, .10]], .22, U)               # rib cage
    T([[1.52, .16, 2.42, .22, .16], [1.16, .26, 2.02, .28, .18], [.74, .36, 1.70, .34, .20], [.30, .42, 1.56, .32, .20], [-.10, .34, 1.54, .22, .16]], .24, F)                   # the big gut in front of the hips
    T([[.62, .46, 2.72, .24, .10], [.22, .56, 2.72, .42, .14], [-.22, .52, 2.56, .42, .13], [-.62, .36, 2.32, .24, .09]], .34, U)                                             # broad flared hip bones
    T([[-.20, .44, 2.05, .30, .17], [-.62, .36, 2.02, .32, .18], [-1.05, .26, 1.98, .24, .15], [-1.60, .14, 1.82, .16, .10], [-2.2, .06, 1.72, .08, .05]], .18, U)              # thigh-to-tail muscle
    T([[2.72, .06, 4.42, .05, .03], [2.34, .10, 3.95, .11, .06], [2.04, .16, 3.48, .15, .08], [1.76, .24, 3.10, .18, .09], [1.46, .36, 2.88, .18, .09]], .14, F)                                          # neck muscle onto the shoulder
    T([[2.98, .03, 4.40, .03, .03], [2.62, .05, 4.14, .05, .05], [2.32, .07, 3.70, .06, .06], [2.06, .08, 3.26, .08, .07], [1.82, .08, 2.90, .09, .07]], .12, F)                                          # windpipe


# height, back x, front x, inner y, outer y
HIND = np.array([
 [2.72, -.44, .40, .00, .60], [2.52, -.52, .62, .06, .80], [2.30, -.50, .78, .10, .90], [2.06, -.42, .88, .15, .93], [1.82, -.28, .92, .20, .92], [1.60, -.12, .89, .25, .87], [1.42, -.03, .80, .28, .80],
 [1.24, -.05, .65, .30, .72], [1.06, -.11, .48, .31, .65], [.88, -.155, .32, .315, .60], [.72, -.165, .19, .32, .565], [.58, -.160, .105, .32, .555], [.46, -.115, .115, .325, .55], [.34, -.05, .165, .315, .555], [.24, .01, .225, .305, .565], [.16, .05, .275, .295, .575]])
_fwd = np.interp(HIND[:, 0], [.16, .58, 1.42, 2.3], [.22, .20, .10, 0]); HIND[:, 1] += _fwd; HIND[:, 2] += _fwd      # feet under the centre of mass
LEAN = lambda z: float(np.interp(z, [.16, .58, 1.42, 2.3], [.22, .20, .10, 0]))
FY = .435      # middle line of a foot
TOES = {1: (.335, -21, .30, .062), 2: (.385, -7, .43, .072), 3: (.445, 6, .47, .074), 4: (.515, 21, .40, .065)}       # side offset, angle, length, radius: all four carry weight, unlike other theropods


def add_hind(m):
    F, O = (1, 0, 0), (0, 1, 0); m.group('hind', .13); m.vol('hind', leg_loft(HIND, .010, .54), rot=LEGROT); T = lambda pts, k, w, n=40: m.tube('hind', [(p[0] + LEAN(p[2]), *p[1:]) for p in pts], k, wide=w, n=n)
    T([(.46, .42, 2.36, .20, .10), (.68, .58, 2.06, .24, .14), (.76, .62, 1.76, .20, .15), (.76, .60, 1.48, .13, .13), (.68, .56, 1.30, .08, .09)], .12, F)                  # front of the thigh
    T([(-.02, .54, 2.44, .26, .10), (.16, .74, 2.10, .34, .13), (.32, .78, 1.76, .26, .13), (.48, .72, 1.48, .14, .10)], .13, F)
    T([(-.36, .40, 2.20, .18, .12), (-.26, .56, 1.86, .22, .15), (-.02, .62, 1.56, .19, .14), (.24, .60, 1.32, .12, .11)], .12, F)
    T([(.46, .56, 1.34, .13, .12), (.24, .58, 1.12, .17, .125), (.06, .56, .92, .12, .10), (-.08, .48, .74, .055, .055)], .09, F)                                         # calf
    T([(.70, .52, 1.34, .09, .09), (.50, .54, 1.12, .09, .085), (.26, .50, .88, .065, .065), (.05, .45, .66, .045, .05)], .07, F)                                         # shin
    T([(-.02, .355, .575, .075, .030), (-.02, .525, .575, .075, .030)], .06, F)                                                                                       # ankle
    T([(-.135, .435, .60, .035, .045), (-.105, .435, .46, .030, .040), (-.01, .435, .28, .045, .055), (.05, .435, .15, .05, .08)], .05, O)                              # heel cord and pad
    for y0, y1 in ((.375, .345), (.415, .40), (.455, .455), (.495, .515)): T([(.045, y0, .52, .018, .028), (.095, (y0 + y1) / 2, .36, .028, .034), (.200, y1, .19, .036, .040)], .025, O)      # four foot bones, short and wide
    T([(.10, FY, .075, .10, .045), (.20, FY, .080, .155, .070), (.30, FY + .005, .070, .165, .055)], .07, O)                                                              # broad sole
    for k, (y0, ang, L, r) in TOES.items():
        nm = f'toe{k}'; m.group(nm, .035); a = np.radians(ang); d = np.array([np.cos(a), np.sin(a), 0]); o = np.array([.425, y0, 0]); nj = {1: 2, 2: 2, 3: 3, 4: 4}[k]; P = []
        for t in np.linspace(0, 1, 6 * nj + 1): c = np.cos(t * nj * 2 * np.pi); rr = r * (1 - .20 * t) * (1 - .07 * c); P.append((*(o + d * L * t)[:2], .150 * (1 - t) ** 2.2 + r * .80 + .012 * np.sin(t * np.pi), rr, rr * (1.0 - .10 * t)))
        m.tube(nm, P, 0, wide=(-d[1], d[0], 0), n=60); e = np.array(P[-1][:3]); m.claws.append((e - d * r * .55 + [0, 0, .018], d + [0, 0, .16], d + [0, 0, -.62], .215, r * .74, r * .44, 'claw'))


SHO, ELB, WRI = np.array([1.40, .56, 2.52]), np.array([1.08, .86, 1.90]), np.array([1.61, .90, 1.58])
KNU = WRI + .287 * np.array([.62, -.02, -.78])
FIN = {1: [WRI + [.075, -.055, -.085], WRI + [.150, -.075, -.175], WRI + [.205, -.085, -.265]], 2: [KNU, KNU + [.080, -.005, -.118], KNU + [.150, -.012, -.242]], 3: [WRI + [.120, .055, -.200], WRI + [.165, .062, -.290], WRI + [.205, .064, -.385]]}
CLAW = {1: (.60, .050, .024), 2: (.63, .052, .025), 3: (.50, .044, .021)}                   # length round the curve with its horn sheath, half-height, half-width


def add_arm(m):
    F, O, U = (1, 0, 0), (0, 1, 0), (0, 0, 1); m.group('arm', .13); T = lambda pts, k, w=F, n=40: m.tube('arm', [tuple(p) for p in pts], k, wide=w, n=n)
    T([(.62, .40, 3.18, .10, .04), (.96, .50, 2.98, .15, .055), (1.24, .54, 2.74, .20, .085), (1.40, .58, 2.52, .19, .115), (1.34, .67, 2.32, .175, .12), (1.22, .77, 2.10, .135, .105), (1.09, .855, 1.915, .105, .095)], 0)      # shoulder blade, shoulder, upper arm
    T([(1.72, .26, 2.66, .16, .07), (1.62, .42, 2.52, .18, .08), (1.42, .56, 2.40, .13, .07)], .12, U)                                                                  # chest muscle
    T([(1.08, .86, 1.91, .105, .10), (1.23, .875, 1.82, .115, .098), (1.42, .89, 1.70, .090, .080), (1.59, .90, 1.592, .070, .072)], .07, U)                                # forearm
    T([(1.59, .90, 1.60, .072, .070), (1.66, .90, 1.50, .095, .058), (1.74, .895, 1.40, .088, .050)], .05)                                                               # broad hand
    for k, r in ((1, .046), (2, .048), (3, .040)):
        nm = f'fin{k}'; m.group(nm, .030); P = [WRI + (np.array(FIN[k][0]) - WRI) * .35] + [np.array(p) for p in FIN[k]]; R = [r * 1.05, r * 1.12, r * 1.0, r * 1.08]; Q = []
        for t in np.linspace(0, 3, 19): i = min(int(t), 2); f = t - i; Q.append((*(P[i] * (1 - f) + P[i + 1] * f), (R[i] * (1 - f) + R[i + 1] * f) * (1 - .10 * np.sin(np.pi * f)), (R[i] * (1 - f) + R[i + 1] * f) * (.92 - .08 * np.sin(np.pi * f))))
        m.tube(nm, Q, 0, wide=F); d0 = P[-1] - P[-2]; d0 /= np.linalg.norm(d0); L, rh, rw = CLAW[k]; m.claws.append((P[-1] - d0 * .035, d0 + [.10, 0, 0], d0 + [-.75, -.06, -.35], L, rh, rw, 'hand'))


def vanes():
    """Long loose filaments where the coat hangs free: back of the forearm, belly edge, rump and under the tail, like the long broad filaments of Beipiaosaurus. kind 0 arm, 1 body, 2 tail."""
    Q = []; r = np.random.default_rng(12); mix = lambda a, b, t: np.array(a, float) * (1 - t) + np.array(b, float) * t
    def lock(p, d, up, L, w, kind, droop=26): Q.append(dict(root=np.array(p) + r.normal(0, .016, 3), dir=np.array(d, float) + r.normal(0, .11, 3), up=np.array(up, float) + r.normal(0, .18, 3), L=L * r.uniform(.78, 1.22), w=w * r.uniform(.8, 1.25), droop=droop + r.uniform(-8, 10), sweep=r.uniform(-14, 14), lead=.5, kind=kind, lock=True, joint='', order=r.random()))
    for row, (h, L) in enumerate(((-.075, .42), (-.050, .36), (-.015, .30))):                                          # forearm and hand: three rows deep
        for i in range(19): t = i / 18; lock(mix(ELB + [-.03, .02 + .035 * row, h], WRI + [.0, .015 + .020 * row, h * .7], t), mix((-.62, .04, -.78), (-.10, .02, -.99), t), (.5, .75, .1), L * (1 - .30 * t), .021, 0)
    for i in range(16): t = i / 15; lock(mix(ELB + [.0, .085, .02], WRI + [-.03, .062, .01], t), mix((-.30, .16, -.93), (.25, .10, -.96), t), (.1, 1, .1), .22, .021, 0)                 # over the outer face
    for i in range(9): t = i / 8; lock(mix(ELB + [-.06, .0, .10], SHO + [-.16, .10, -.10], t), (-.55, .06, -.83), (.3, .9, .1), .30, .024, 0)                                       # back of the upper arm
    for row in range(2):
        for i in range(27):                                                                                          # under the tail
            x = -1.65 - 2.52 * i / 26; wd, bt = (np.interp(x, SP[::-1, 0], SP[::-1, k]) for k in (3, 2)); lock((x, wd * (.30 + .42 * row), bt + .025 + .055 * row), (-.80, .10, -.60), (0, 1, -.1), np.interp(x, [-4.2, -3, -1.5], [.40, .32, .16]), .022, 2, 14)
    for i in range(14): a = (i % 7) / 6; lock((-4.08 - .008 * (i % 5), .014 + .022 * a, 1.13 + .13 * a), (-.84, .14 * a, -.52 + .14 * a), (0, .6, .8), .46, .023, 2, 16)              # tail tip
    return pair(Q)
