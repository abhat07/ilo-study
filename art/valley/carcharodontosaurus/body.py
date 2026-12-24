"""Neck, trunk and tail as one loft; limbs as muscle tubes along the bones.
Sculpted at 1/1.4 of life size (LIFE), so that skin, claws and texture come out right beside the Baryonyx it was reshaped from; rig.py enlarges the finished file.
Outline measured from Marco Auditore's skeletal in Ibrahim et al. 2020, ZooKeys 928 (CC BY 4.0), with flesh added and the tail's droop eased. Widths are judged from its relative Giganotosaurus."""
import numpy as np
from sdf import loft
from bits import claw
from head import HIP, LIFT

LIFE = 1.4
# distance back from snout, top z, bottom z, half-width
SP = np.array([
 [.72, 2.200, 2.040, .050], [.82, 2.300, 1.980, .110], [.92, 2.372, 1.925, .148], [1.02, 2.428, 1.890, .168], [1.12, 2.460, 1.875, .180], [1.24, 2.465, 1.875, .190],
 [1.36, 2.430, 1.860, .196], [1.50, 2.375, 1.800, .212], [1.64, 2.325, 1.720, .232], [1.78, 2.300, 1.615, .258], [1.92, 2.305, 1.490, .280],
 [2.06, 2.345, 1.370, .305], [2.22, 2.405, 1.280, .330], [2.40, 2.470, 1.225, .354], [2.62, 2.525, 1.190, .368], [2.90, 2.560, 1.172, .382],
 [3.15, 2.585, 1.170, .384], [3.40, 2.600, 1.165, .370], [3.60, 2.610, 1.175, .334], [3.80, 2.610, 1.220, .302], [4.00, 2.600, 1.300, .284],
 [4.20, 2.585, 1.390, .274], [4.40, 2.565, 1.475, .268], [4.65, 2.530, 1.575, .268], [4.95, 2.475, 1.665, .245], [5.30, 2.405, 1.730, .214],
 [5.65, 2.340, 1.785, .184], [6.00, 2.285, 1.830, .156], [6.40, 2.235, 1.875, .130], [6.80, 2.190, 1.910, .107], [7.20, 2.142, 1.925, .086],
 [7.55, 2.090, 1.920, .069], [7.85, 2.030, 1.895, .054], [8.10, 1.965, 1.860, .041], [8.30, 1.900, 1.815, .030], [8.46, 1.840, 1.775, .020],
 [8.58, 1.785, 1.745, .012], [8.62, 1.765, 1.750, .007]])
SP[:, 1:3] += LIFT
# section: (width frac, height frac) from top midline down the side; five points between the midlines
SEC = {
 .8:  [(.42, .95), (.76, .78), (1.0, .52), (.88, .24), (.50, .05)],
 1.4: [(.40, .96), (.76, .80), (1.0, .52), (.90, .23), (.50, .05)],
 1.9: [(.36, .965), (.72, .82), (.98, .50), (.95, .24), (.54, .05)],
 2.4: [(.24, .965), (.62, .835), (.97, .54), (.96, .25), (.55, .05)],
 3.1: [(.21, .960), (.61, .840), (.97, .57), (.97, .28), (.60, .055)],
 3.6: [(.22, .958), (.64, .835), (1.0, .60), (.94, .30), (.55, .06)],
 4.1: [(.25, .956), (.72, .83), (1.03, .56), (.84, .27), (.45, .06)],
 4.7: [(.34, .960), (.72, .81), (1.0, .50), (.86, .23), (.42, .05)],
 5.7: [(.33, .955), (.69, .79), (1.0, .50), (.82, .22), (.36, .05)],
 8.6: [(.45, .92), (.86, .74), (1.0, .50), (.86, .26), (.45, .08)]}


def spine(h, lo=0, hi=9):
    from head import _interp
    S = []
    k = (SP[:, 0] >= lo) & (SP[:, 0] <= hi)
    for d, t, b, w in SP[k]:
        f = _interp(SEC, d)
        S.append([(0, t)] + [(a * w, b + q * (t - b)) for a, q in f] + [(0, b)])
    return loft(SP[k, 0], np.array(S), h)


BODY = np.array([[-1, 0, HIP], [0, 1, 0]], float)  # world (X,Z,1) -> (distance back, z)


def X(d):  # distance back from the snout -> world x
    return HIP - d


def add_trunk(m, h=.008, hi=9):
    m.group('body', 0)
    m.vol('body', spine(h, 0, hi), rot=BODY)
    U, O = (0, 0, 1), (0, 1, 0)
    T = lambda P, k, **q: m.tube('body', np.array([[X(p[0]), p[1], p[2] + LIFT, *p[3:]] for p in P]), k, **q)
    # neck: upper strand from the back of the skull to the shoulder blade, lower strand from jaw corner to breastbone, windpipe
    T([(.80, .070, 2.200, .040, .020), (1.08, .100, 2.300, .084, .036), (1.42, .130, 2.215, .098, .042), (1.74, .172, 2.070, .108, .046), (2.06, .230, 1.930, .115, .044), (2.42, .30, 1.79, .05, .015)], .085, wide=U, n=32)
    T([(1.04, .100, 1.990, .045, .032), (1.24, .122, 1.985, .062, .038), (1.48, .146, 1.900, .070, .042), (1.74, .168, 1.730, .076, .044), (2.00, .190, 1.500, .076, .042), (2.22, .215, 1.34, .035, .014)], .055, wide=U, n=32)
    T([(1.00, 0, 1.900, .04, .025), (1.22, 0, 1.885, .046, .034), (1.46, 0, 1.800, .048, .034), (1.72, 0, 1.640, .046, .030), (1.96, 0, 1.43, .02, .01)], .065, wide=O, n=28)
    # side of the neck between those two, so no gutter runs back from the jaw
    T([(1.00, .098, 2.110, .070, .036), (1.18, .128, 2.140, .094, .050), (1.44, .150, 2.060, .104, .054), (1.72, .180, 1.900, .108, .054), (2.00, .225, 1.710, .100, .046), (2.26, .27, 1.55, .045, .016)], .085, wide=U, n=32)
    # breastbone keel
    T([(1.98, .0, 1.44, .06, .04), (2.16, .05, 1.335, .12, .07), (2.42, .06, 1.275, .12, .06), (2.85, .05, 1.25, .06, .03)], .16, wide=O)
    # tail: big side muscle above and below the midline septum
    T([(3.80, .13, 2.10, .07, .04), (4.20, .165, 2.05, .12, .06), (4.80, .165, 1.98, .125, .06), (5.45, .125, 1.96, .10, .055), (6.20, .080, 1.98, .065, .038), (6.95, .05, 1.99, .035, .02)], .06, wide=U, n=30)


# ---- hind leg. The muscles were laid out on the Baryonyx's bones; `leg` carries any point of them onto this animal's shorter ones
JB = dict(hip=(0, 1.78), knee=(.44, 1.10), ankle=(-.03, .52), ball=(.10, .085))
JL = dict(hip=(0, 2.26), knee=(.42, 1.35), ankle=(-.03, .66), ball=(.11, .10))
_ZB, _ZL = [0, .085, .52, 1.10, 1.78, 2.12], [0, .10, .66, 1.35, 2.26, 2.63]
_XB, _XL = [.10, .10, -.03, .44, 0, 0], [.11, .11, -.03, .42, 0, 0]
TOEX = .115               # where the toes leave the ball of the foot
TOES = dict(toe2=(.226, -17, .325, .064, .130), toe3=(.283, 1, .430, .069, .150), toe4=(.343, 21, .340, .061, .130))      # side offset, angle out, length, radius, claw
KW, KY = 1.14, 1.05        # how much thicker front to back, and side to side


def leg(x, z):
    """Baryonyx leg coordinates -> this animal's."""
    x, z = np.asarray(x, float), np.asarray(z, float)
    return np.interp(z, _ZB, _XL) + KW * (x - np.interp(z, _ZB, _XB)), np.interp(z, _ZB, _ZL)


def unleg(x, z):
    z0 = np.interp(z, _ZL, _ZB); return np.interp(z0, _ZB, _XB) + (x - np.interp(z0, _ZB, _XL)) / KW, z0


# leg as one loft of horizontal slices: height, back x, front x, inner y, outer y
LEG = np.array([
 [2.12, -.20, .12, .00, .110], [2.03, -.34, .25, .00, .180], [1.90, -.45, .37, .00, .280], [1.75, -.50, .445, .00, .346], [1.60, -.475, .482, .02, .388],
 [1.45, -.375, .488, .065, .398], [1.32, -.250, .510, .105, .394], [1.20, -.110, .528, .140, .380], [1.10, .010, .532, .160, .362],
 [1.00, .085, .505, .172, .358], [.90, .068, .444, .172, .364], [.80, .018, .370, .180, .356], [.70, -.038, .285, .189, .347],
 [.60, -.090, .184, .196, .341], [.52, -.118, .094, .194, .342], [.42, -.102, .088, .195, .341], [.30, -.066, .120, .188, .348], [.20, -.020, .172, .178, .360], [.13, .050, .180, .212, .328], [.095, .090, .160, .238, .302]])


# sturdier shin, ankle and long foot
_k = np.interp(LEG[:, 0], [.10, .3, .9, 1.25], [.004, .011, .011, 0])
LEG[:, 1] -= _k; LEG[:, 2] += _k; LEG[:, 3] -= _k; LEG[:, 4] += _k
# drumstick: full calf high up, tapering to a lean ankle
_c = np.interp(LEG[:, 0], [.12, .30, .52, .68, .86, 1.0, 1.2, 1.35], [0, -.014, -.022, -.010, .024, .030, .012, 0])
LEG[:, 3] -= _c; LEG[:, 4] += _c; LEG[:, 1] -= _c * 1.1
LEG = np.c_[np.interp(LEG[:, 0], _ZB, _ZL), leg(LEG[:, 1], LEG[:, 0])[0], leg(LEG[:, 2], LEG[:, 0])[0], LEG[:, 3:] * KY]


def leg_loft(h):
    """Ring landmarks: front, front-outer, outer, back-outer, back, back-inner, inner, front-inner (y, x)."""
    S = []
    for z, xb, xf, yi, yo in LEG[::-1]:
        yc, w, d = (yi + yo) / 2, (yo - yi) / 2, xf - xb
        up = np.clip((z - .62) / .66, 0, 1)
        sq = .74 + .05 * up                      # how full the corners are
        pk = .56 + .03 * up                      # widest point sits a little forward of centre
        S.append([(yc + w * .10, xf), (yc + w * sq, xf - d * .13), (yo, xb + d * pk), (yc + w * (sq - .10 * up), xb + d * .15),
                  (yc, xb), (yc - w * sq, xb + d * .15), (yi, xb + d * .50), (yc - w * sq, xf - d * .13)])
    return loft(LEG[::-1, 0], np.array(S), h, ring=True)


def add_leg(m, hip=0.0):
    F, O = (1, 0, 0), (0, 1, 0)
    m.group('leg', .060)
    m.vol('leg', leg_loft(.007), rot=[[0, 0, 1, 0], [0, 1, 0, 0], [1, 0, 0, 0]])
    T = m.tube; tube = lambda P, k, wide=F, **q: T('leg', [(*(lambda a: (float(a[0]), p[1] * KY, float(a[1])))(leg(p[0], p[2])), p[3] * KW, p[4] * KY) for p in P], k * 1.08, wide=wide, **q)
    # thigh: front muscle, broad outer sheet, hamstring
    tube([(.20, .150, 1.96, .05, .03), (.330, .235, 1.72, .095, .070), (.412, .285, 1.47, .098, .078), (.462, .295, 1.26, .070, .066), (.480, .290, 1.10, .035, .045)], .05, wide=F)
    tube([(-.02, .160, 1.98, .10, .04), (.05, .262, 1.72, .165, .080), (.13, .292, 1.47, .140, .085), (.27, .305, 1.23, .080, .062), (.36, .298, 1.08, .03, .03)], .06, wide=F)
    tube([(-.36, .120, 1.80, .07, .05), (-.30, .215, 1.62, .115, .085), (-.17, .262, 1.42, .110, .088), (.01, .280, 1.20, .080, .072), (.13, .278, 1.02, .040, .040)], .06, wide=F)
    # tail-to-thigh muscle
    tube([(.02, .150, 1.52, .10, .07), (-.20, .185, 1.560, .150, .095), (-.52, .165, 1.610, .170, .105), (-.92, .125, 1.645, .130, .088), (-1.38, .080, 1.680, .085, .058), (-1.95, .03, 1.70, .03, .02)], .10, wide=(0, 0, 1), n=60)
    # drumstick: calf, outer strand, shin edge
    tube([(.25, .272, 1.10, .05, .05), (.170, .282, .94, .104, .100), (.070, .276, .755, .068, .062), (-.045, .270, .60, .028, .032), (-.080, .268, .51, .022, .028)], .035, wide=F)
    tube([(.42, .290, 1.08, .045, .045), (.355, .308, .94, .062, .054), (.225, .300, .745, .044, .040), (.055, .284, .575, .018, .022)], .03, wide=F)
    tube([(.475, .262, 1.04, .035, .035), (.375, .252, .86, .036, .036), (.215, .256, .67, .026, .028), (.07, .262, .54, .015, .018)], .03, wide=F)
    # knee cap, ankle knobs, heel tendon
    tube([(.475, .282, 1.150, .050, .050), (.495, .282, 1.085, .046, .046), (.475, .285, 1.02, .03, .03)], .04, wide=O)
    tube([(-.018, .234, .530, .020, .022), (-.018, .306, .530, .020, .022)], .06, wide=F)
    # long foot bones, three strands
    tube([(-.070, .268, .62, .010, .012), (-.088, .268, .50, .023, .026), (-.075, .268, .36, .022, .022), (-.01, .268, .20, .035, .03)], .03, wide=O)
    for y0, y1 in ((.236, .206), (.270, .270), (.304, .336)):
        tube([(.045, y0, .50, .012, .016), (.062, (y0 + y1) / 2, .33, .022, .024), (.140, y1, .165, .030, .030)], .018, wide=O)
    # sole pad
    tube([(.082, .270, .088, .036, .030), (.122, .270, .074, .076, .046), (.180, .270, .066, .086, .044)], .04, wide=O)
    m.claws = []
    for nm, (y0, ang, L, r, cl) in TOES.items():
        m.group(nm, .022)
        a = np.radians(ang); d = np.array([np.cos(a), np.sin(a), 0]); o = np.array([TOEX, y0, 0]); nj = 3 + (nm == 'toe3')
        P = []
        for t in np.linspace(0, 1, 4 * nj + 1):
            k = np.cos(t * nj * 2 * np.pi)            # fat at pads, slim at the creases between them
            rr = r * (1 - .28 * t) * (.86 + .14 * min(1, t / .22)) * (1 + .07 * -k)
            z = .114 * (1 - t) ** 2.4 + .052 + .013 * np.sin(t * np.pi) - .011 * t
            P.append((*(o + d * L * t)[:2], z, rr * .98, rr * (1.02 - .12 * t)))
        m.tube(nm, P, 0, wide=(-d[1], d[0], 0), n=34)
        tip = np.array(P[-1][:3])
        m.claws.append((tip - d * .032 + [0, 0, .010], d + [0, 0, .10], d + [0, 0, -.70], cl, .044, .033, 'toe'))
    # first toe: small, carried clear of the ground
    m.group('toe1', .02)
    P = [(*(lambda a: (float(a[0]), y * KY, float(a[1])))(leg(x, z)), a * 1.12, b * 1.12) for x, y, z, a, b in ((.012, .222, .260, .024, .022), (-.012, .196, .205, .024, .021), (-.016, .182, .155, .021, .019))]
    m.tube('toe1', P, 0, wide=O)
    m.claws.append((np.array(P[-1][:3]) + [0, 0, .015], (.0, -.25, -1), (.55, -.1, -.75), .085, .020, .014, 'toe'))


# ---- arm: the Baryonyx's muscles again, on much shorter bones; the flesh is thinned less than the bones are shortened
SHO, ELB, WRI = (1.600, .250, 1.600), (1.335, .345, 1.310), (1.475, .333, 1.020)      # the Baryonyx's
SHOL, KA, KR = np.array([1.770, .300, 1.560 + LIFT]), .74, .84
_r = lambda a: np.array([[np.cos(np.radians(a)), -np.sin(np.radians(a))], [np.sin(np.radians(a)), np.cos(np.radians(a))]])
UPA, FOR = _r(-6), _r(20)
_elb = SHOL[[0, 2]] + KA * UPA @ (np.array(ELB)[[0, 2]] - np.array(SHO)[[0, 2]])


def arm(P, lower):
    """Baryonyx arm points (x, y, z) -> this animal's; `lower` for everything below the elbow."""
    P = np.asarray(P, float); q = P[..., [0, 2]]
    r = _elb + KA * (q - np.array(ELB)[[0, 2]]) @ FOR.T if lower else SHOL[[0, 2]] + KA * (q - np.array(SHO)[[0, 2]]) @ UPA.T
    return np.stack([r[..., 0], P[..., 1] * .92 + .058, r[..., 1]], -1)


def unarm(x, z):
    """Side-view points -> where they would lie on the Baryonyx's arm."""
    q = np.stack([x, z], -1); lo = (q - _elb) / KA @ FOR + np.array(ELB)[[0, 2]]; up = (q - SHOL[[0, 2]]) / KA @ UPA + np.array(SHO)[[0, 2]]
    w = np.clip(((lo[..., 0] - 1.335) * -.35 + (lo[..., 1] - 1.31) * .94) / .08 + .5, 0, 1)[..., None]; r = lo * (1 - w) + up * w
    return r[..., 0], r[..., 1]


def armdir(d): q = FOR @ np.array([d[0], d[2]]); return (float(q[0]), d[1], float(q[1]))


def add_arm(m):
    F, O = (1, 0, 0), (0, 1, 0)
    tuck = lambda P: [(q[0], q[1] - .34 * max(0, q[1] - .24), *q[2:]) for q in P]   # keep the elbow close to the ribs
    T = m.tube
    def tube(g, P, k, wide=F, lower=False, **q):
        Q = np.array(tuck(P)); T(g, np.c_[arm(Q[:, :3], lower), Q[:, 3:] * KR], k, wide=armdir(wide) if lower else wide, **q)
    m.group('arm', .10)
    tube('arm', [(1.35, .150, 1.985, .03, .012), (1.45, .195, 1.88, .066, .028), (1.56, .238, 1.72, .115, .058), (1.575, .282, 1.560, .135, .078), (1.49, .322, 1.44, .122, .084), (1.385, .345, 1.345, .096, .078), (1.335, .352, 1.295, .076, .066)], 0, wide=F, n=30)
    tube('arm', [(1.44, .02, 1.36, .06, .03), (1.50, .12, 1.39, .095, .040), (1.52, .21, 1.42, .100, .050), (1.50, .290, 1.42, .060, .040)], .14, wide=(0, 0, 1))
    tube('arm', [(1.46, .255, 1.67, .06, .05), (1.40, .312, 1.52, .066, .056), (1.335, .348, 1.38, .045, .045), (1.300, .352, 1.30, .03, .034)], .04, wide=F)
    tube('arm', [(1.62, .30, 1.53, .04, .04), (1.55, .330, 1.41, .050, .045), (1.43, .352, 1.30, .030, .03)], .03, wide=F)
    tube('arm', [(1.335, .352, 1.315, .076, .068), (1.372, .356, 1.225, .096, .080), (1.425, .346, 1.120, .074, .061), (1.468, .336, 1.030, .057, .045)], .03, wide=F, lower=True)
    tube('arm', [(1.40, .368, 1.29, .025, .025), (1.435, .372, 1.205, .036, .030), (1.470, .352, 1.09, .024, .022)], .025, wide=F, lower=True)
    fw = np.array([.94, 0, .34])
    tube('arm', [(1.466, .336, 1.035, .057, .045), (1.497, .332, .975, .075, .045), (1.522, .328, .905, .068, .041)], .025, wide=tuple(fw), lower=True)
    fingers = (
        ('fin1', [(1.520, .330, .985, .040, .036), (1.572, .322, .915, .042, .038), (1.606, .312, .850, .035, .033), (1.622, .304, .800, .034, .032)], .165, .031, .018, (.42, -.14, -.86), (-.55, -.22, -.76)),
        ('fin2', [(1.528, .328, .930, .033, .031), (1.550, .322, .845, .034, .031), (1.553, .310, .770, .028, .027), (1.535, .296, .705, .031, .029), (1.522, .290, .675, .027, .025)], .150, .028, .016, (-.15, -.18, -.95), (-.80, -.25, -.50)),
        ('fin3', [(1.487, .330, .930, .028, .026), (1.494, .325, .855, .028, .026), (1.485, .314, .792, .023, .022), (1.462, .302, .742, .025, .023), (1.452, .298, .722, .022, .021)], .115, .023, .013, (-.25, -.18, -.93), (-.85, -.25, -.42)))
    for nm, P, L, rh, rw, d0, d1 in fingers:
        m.group(nm, .016)
        tube(nm, P, 0, wide=tuple(fw), lower=True)
        d0, d1 = armdir(d0), armdir(d1); t = arm(tuck(P)[-1][:3], True); d = np.array(d0) / np.linalg.norm(d0)
        m.claws.append((t - d * .022, d0, d1, L, rh, rw, 'hand'))


def claws(m):
    from head import join
    V, F = join([claw(*c) for c in m.claws])
    return join([(V, F), (V * [1, -1, 1], F[:, ::-1])])
