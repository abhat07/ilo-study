"""Neck, trunk and tail as one loft, with the sail and the tail's fin as a second, thin one; limbs as muscle tubes along the bones.
Sculpted at two-thirds of life size (LIFE = 1.5), so that skin, claws and texture come out right beside the Baryonyx it was reshaped from; rig.py enlarges the finished file.
Outline measured from Sereno et al. 2022, eLife 11:e80092, figure 2 (CC BY 4.0). Widths are judged: no top view was found."""
import numpy as np
from sdf import loft
from bits import claw
from head import HIP

LIFE = 1.5
# the body without its sail. distance back from snout, top z, bottom z, half-width
SP = np.array([
 [.80, 2.120, 1.840, .060], [.88, 2.175, 1.800, .098], [.98, 2.236, 1.796, .130], [1.08, 2.276, 1.806, .142], [1.18, 2.296, 1.824, .146],
 [1.28, 2.296, 1.838, .148], [1.40, 2.274, 1.822, .156], [1.52, 2.235, 1.778, .168], [1.64, 2.180, 1.690, .184], [1.77, 2.105, 1.575, .206],
 [1.90, 2.022, 1.420, .234], [2.03, 1.950, 1.275, .262], [2.17, 1.888, 1.150, .290], [2.32, 1.836, 1.065, .318], [2.50, 1.784, .985, .346],
 [2.70, 1.734, .930, .370], [2.92, 1.688, .888, .386], [3.15, 1.646, .855, .384], [3.38, 1.612, .828, .366], [3.60, 1.588, .808, .338],
 [3.80, 1.572, .806, .290], [4.00, 1.558, .826, .256], [4.20, 1.540, .838, .240], [4.40, 1.516, .834, .232], [4.65, 1.482, .828, .220],
 [4.95, 1.440, .826, .208], [5.30, 1.392, .826, .178], [5.67, 1.354, .830, .150], [6.05, 1.330, .856, .126], [6.45, 1.316, .892, .104],
 [6.85, 1.308, .934, .085], [7.25, 1.302, .982, .068], [7.60, 1.292, 1.030, .053], [7.90, 1.272, 1.080, .041], [8.12, 1.236, 1.094, .031],
 [8.30, 1.180, 1.082, .022], [8.42, 1.112, 1.058, .013], [8.46, 1.090, 1.066, .007]])
# section: (width frac, height frac) from top midline down the side; five points between the midlines
SEC = {
 .8:  [(.42, .95), (.76, .78), (1.0, .52), (.88, .24), (.50, .05)],
 1.3: [(.42, .955), (.78, .79), (1.0, .54), (.88, .24), (.50, .05)],
 1.8: [(.40, .960), (.76, .81), (.98, .50), (.94, .24), (.52, .05)],
 2.3: [(.34, .966), (.70, .83), (.97, .54), (.95, .26), (.52, .05)],
 3.0: [(.32, .966), (.66, .84), (.96, .57), (.98, .29), (.62, .06)],
 3.5: [(.34, .966), (.70, .84), (.98, .58), (.95, .29), (.55, .06)],
 3.9: [(.36, .964), (.76, .83), (1.02, .58), (.84, .28), (.44, .06)],
 4.6: [(.34, .960), (.74, .82), (1.0, .56), (.80, .27), (.36, .06)],
 5.7: [(.34, .955), (.72, .82), (1.0, .57), (.76, .27), (.32, .06)],
 8.5: [(.42, .93), (.80, .78), (1.0, .55), (.78, .28), (.40, .07)]}
# sail, then the fin along the tail: distance back, top z, half-width at its foot, half-width near the top
SAIL = np.array([
 [2.160, 1.880, 0.060, 0.016], [2.220, 1.935, 0.065, 0.017], [2.290, 2.060, 0.074, 0.018], [2.370, 2.235, 0.083, 0.019], [2.450, 2.395, 0.093, 0.020], [2.550, 2.530, 0.104, 0.021],
 [2.660, 2.632, 0.112, 0.021], [2.800, 2.722, 0.117, 0.022], [2.950, 2.786, 0.120, 0.022], [3.120, 2.820, 0.121, 0.022], [3.300, 2.834, 0.121, 0.022], [3.500, 2.834, 0.120, 0.022],
 [3.680, 2.820, 0.117, 0.022], [3.840, 2.792, 0.115, 0.022], [3.950, 2.750, 0.112, 0.022], [4.040, 2.680, 0.109, 0.021], [4.120, 2.565, 0.107, 0.021], [4.200, 2.385, 0.103, 0.020],
 [4.270, 2.170, 0.098, 0.020], [4.340, 1.950, 0.093, 0.019], [4.420, 1.782, 0.089, 0.019], [4.520, 1.698, 0.085, 0.018], [4.700, 1.656, 0.078, 0.018], [4.950, 1.622, 0.069, 0.017],
 [5.300, 1.572, 0.057, 0.016], [5.670, 1.532, 0.047, 0.015], [6.050, 1.514, 0.039, 0.015], [6.450, 1.520, 0.034, 0.014], [6.850, 1.532, 0.030, 0.014], [7.200, 1.544, 0.027, 0.013],
 [7.500, 1.540, 0.024, 0.013], [7.750, 1.524, 0.021, 0.012], [7.950, 1.496, 0.019, 0.012], [8.120, 1.440, 0.017, 0.011], [8.240, 1.350, 0.015, 0.010], [8.340, 1.235, 0.013, 0.009],
 [8.410, 1.130, 0.010, 0.007]])


def spine(h, lo=0, hi=9):
    from head import _interp
    S = []
    k = (SP[:, 0] >= lo) & (SP[:, 0] <= hi)
    for d, t, b, w in SP[k]:
        f = _interp(SEC, d)
        S.append([(0, t)] + [(a * w, b + q * (t - b)) for a, q in f] + [(0, b)])
    return loft(SP[k, 0], np.array(S), h)


def fin(h):
    S = []
    for d, t, w, e in SAIL:
        b = np.interp(d, SP[:, 0], SP[:, 1]); H = t - b; b0 = b - .10 * min(1, H / .12) - .02; r = min(e * 1.3, H * .4)
        f = lambda q: b + q * H
        S.append([(0, t), (e * .72, t - r * .28), (e, t - r), (e + (w - e) * .16, f(.62)), (e + (w - e) * .42, f(.30)), (w, f(.02)), (w * .9, b0), (0, b0)])
    return loft(SAIL[:, 0], np.array(S), h)


BODY = np.array([[-1, 0, HIP], [0, 1, 0]], float)  # world (X,Z,1) -> (distance back, z)


def X(d):  # distance back from the snout -> world x
    return HIP - d


def add_trunk(m, h=.008, hi=9):
    m.group('body', 0)
    m.vol('body', spine(h, 0, hi), rot=BODY)
    U, O = (0, 0, 1), (0, 1, 0)
    T = lambda P, k, **q: m.tube('body', np.array([[X(p[0]), *p[1:]] for p in P]), k, **q)
    # neck: upper strand from the back of the skull to the shoulder blade, lower strand from jaw corner to breastbone, windpipe
    T([(.93, .066, 2.050, .030, .015), (1.08, .068, 2.150, .055, .022), (1.36, .088, 2.150, .070, .030), (1.68, .126, 2.015, .080, .036), (1.98, .168, 1.820, .090, .036), (2.32, .22, 1.63, .04, .015)], .075, wide=U, n=32)
    T([(.97, .074, 1.935, .030, .025), (1.14, .084, 1.915, .042, .030), (1.42, .100, 1.900, .050, .034), (1.70, .118, 1.715, .056, .036), (1.96, .138, 1.450, .060, .036), (2.18, .165, 1.27, .03, .012)], .045, wide=U, n=32)
    T([(1.00, 0, 1.830, .03, .02), (1.28, 0, 1.866, .036, .03), (1.52, 0, 1.805, .040, .03), (1.78, 0, 1.590, .04, .025), (2.00, 0, 1.34, .02, .01)], .06, wide=O, n=28)
    # side of the neck between those two, so no gutter runs back from the jaw
    T([(.99, .070, 1.975, .050, .030), (1.13, .092, 2.020, .072, .042), (1.38, .104, 2.030, .080, .046), (1.66, .122, 1.880, .085, .046), (1.92, .160, 1.660, .080, .040), (2.14, .20, 1.50, .04, .015)], .08, wide=U, n=32)
    # breastbone keel
    T([(2.10, .0, 1.24, .05, .03), (2.26, .04, 1.13, .09, .05), (2.52, .05, 1.03, .07, .03)], .09, wide=O)
    # tail: big side muscle above and below the midline septum
    T([(3.68, .10, 1.40, .05, .03), (4.08, .135, 1.36, .09, .05), (4.68, .140, 1.27, .10, .055), (5.25, .112, 1.20, .080, .05), (5.95, .076, 1.14, .055, .035), (6.65, .05, 1.12, .03, .02)], .05, wide=U, n=30)
    # sail and tail fin: skin drawn over the long spines
    m.group('sail', .085)
    m.vol('sail', fin(.006), rot=BODY)


# ---- hind leg. The muscles were laid out on the Baryonyx's bones; `leg` carries any point of them onto this animal's shorter ones
JB = dict(hip=(0, 1.78), knee=(.44, 1.10), ankle=(-.03, .52), ball=(.10, .085))
JL = dict(hip=(0, 1.247), knee=(.365, .850), ankle=(.070, .346), ball=(.150, .066))
_ZB, _ZL = [0, .085, .52, 1.10, 1.78, 2.12], [0, .066, .346, .850, 1.247, 1.47]
_XB, _XL = [.10, .10, -.03, .44, 0, 0], [.150, .150, .070, .365, 0, 0]
TOEX = .155               # where the toes leave the ball of the foot
TOES = dict(toe2=(.184, -18, .235, .044, .110), toe3=(.224, 1, .310, .046, .125), toe4=(.262, 21, .260, .043, .110))      # side offset, angle out, length, radius, claw
KW, KY = .80, .86          # how much slimmer front to back, and side to side


def leg(x, z):
    """Baryonyx leg coordinates -> this animal's."""
    x, z = np.asarray(x, float), np.asarray(z, float)
    return np.interp(z, _ZB, _XL) + KW * (x - np.interp(z, _ZB, _XB)), np.interp(z, _ZB, _ZL)


def unleg(x, z):
    z0 = np.interp(z, _ZL, _ZB); return np.interp(z0, _ZB, _XB) + (x - np.interp(z0, _ZB, _XL)) / KW, z0


# leg as one loft of horizontal slices: height, back x, front x, inner y, outer y
LEG = np.array([
 [2.12, -.20, .12, .00, .110], [2.03, -.34, .25, .00, .180], [1.90, -.45, .35, .00, .255], [1.75, -.50, .415, .00, .318], [1.60, -.475, .458, .02, .378],
 [1.45, -.375, .488, .065, .398], [1.32, -.250, .510, .105, .394], [1.20, -.110, .528, .140, .380], [1.10, .010, .532, .160, .362],
 [1.00, .085, .505, .172, .358], [.90, .068, .444, .172, .364], [.80, .018, .370, .180, .356], [.70, -.038, .285, .189, .347],
 [.60, -.090, .184, .196, .341], [.52, -.118, .094, .194, .342], [.42, -.102, .088, .195, .341], [.30, -.066, .120, .188, .348], [.20, -.020, .172, .178, .360], [.13, .050, .180, .212, .328], [.095, .090, .160, .238, .302]])


# sturdier shin, ankle and long foot
_k = np.interp(LEG[:, 0], [.10, .3, .9, 1.25], [.004, .011, .011, 0])
LEG[:, 1] -= _k; LEG[:, 2] += _k; LEG[:, 3] -= _k; LEG[:, 4] += _k
# drumstick: full calf high up, tapering to a lean ankle
_c = np.interp(LEG[:, 0], [.12, .30, .52, .68, .86, 1.0, 1.2, 1.35], [0, -.008, -.010, -.002, .024, .026, .010, 0])
LEG[:, 3] -= _c; LEG[:, 4] += _c; LEG[:, 1] -= _c * 1.1
LEG = np.c_[np.interp(LEG[:, 0], _ZB, _ZL), leg(LEG[:, 1], LEG[:, 0])[0], leg(LEG[:, 2], LEG[:, 0])[0], LEG[:, 3:] * KY]


def leg_loft(h):
    """Ring landmarks: front, front-outer, outer, back-outer, back, back-inner, inner, front-inner (y, x)."""
    S = []
    for z, xb, xf, yi, yo in LEG[::-1]:
        yc, w, d = (yi + yo) / 2, (yo - yi) / 2, xf - xb
        up = np.clip((z - .36) / .5, 0, 1)
        sq = .74 + .05 * up                      # how full the corners are
        pk = .56 + .03 * up                      # widest point sits a little forward of centre
        S.append([(yc + w * .10, xf), (yc + w * sq, xf - d * .13), (yo, xb + d * pk), (yc + w * (sq - .10 * up), xb + d * .15),
                  (yc, xb), (yc - w * sq, xb + d * .15), (yi, xb + d * .50), (yc - w * sq, xf - d * .13)])
    return loft(LEG[::-1, 0], np.array(S), h, ring=True)


def add_leg(m, hip=0.0):
    F, O = (1, 0, 0), (0, 1, 0)
    m.group('leg', .070)
    m.vol('leg', leg_loft(.006), rot=[[0, 0, 1, 0], [0, 1, 0, 0], [1, 0, 0, 0]])
    T = m.tube; tube = lambda P, k, wide=F, **q: T('leg', [(*(lambda a: (float(a[0]), p[1] * KY, float(a[1])))(leg(p[0], p[2])), p[3] * KW, p[4] * KY) for p in P], k * .8, wide=wide, **q)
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
    tube([(-.018, .228, .530, .026, .022), (-.018, .312, .530, .026, .022)], .05, wide=F)
    # long foot bones, three strands
    tube([(-.092, .268, .50, .024, .026), (-.075, .268, .36, .022, .022), (-.01, .268, .20, .035, .03)], .03, wide=O)
    for y0, y1 in ((.236, .206), (.270, .270), (.304, .336)):
        tube([(.045, y0, .50, .012, .016), (.062, (y0 + y1) / 2, .33, .022, .024), (.140, y1, .165, .030, .030)], .018, wide=O)
    # sole pad
    tube([(.082, .270, .088, .036, .030), (.122, .270, .074, .076, .046), (.180, .270, .066, .086, .044)], .04, wide=O)
    m.claws = []
    for nm, (y0, ang, L, r, cl) in TOES.items():
        m.group(nm, .018)
        a = np.radians(ang); d = np.array([np.cos(a), np.sin(a), 0]); o = np.array([TOEX, y0, 0]); nj = 3 + (nm == 'toe3')
        P = []
        for t in np.linspace(0, 1, 4 * nj + 1):
            k = np.cos(t * nj * 2 * np.pi)            # fat at pads, slim at the creases between them
            rr = r * (1 - .28 * t) * (.86 + .14 * min(1, t / .22)) * (1 + .07 * -k)
            z = .078 * (1 - t) ** 2.4 + .036 + .010 * np.sin(t * np.pi) - .008 * t
            P.append((*(o + d * L * t)[:2], z, rr * .98, rr * (1.02 - .12 * t)))
        m.tube(nm, P, 0, wide=(-d[1], d[0], 0), n=34)
        tip = np.array(P[-1][:3])
        m.claws.append((tip - d * .024 + [0, 0, .006], d + [0, 0, .06], d + [0, 0, -.42], cl, .026, .027, 'toe'))      # long, low and flat below
    # first toe: low on the foot and long enough to reach the ground
    m.group('toe1', .018)
    P = [(.098, .176, .150, .022, .020), (.092, .152, .098, .022, .020), (.104, .134, .058, .022, .020), (.130, .122, .038, .021, .019), (.152, .114, .033, .018, .017)]
    m.tube('toe1', P, 0, wide=O)
    m.claws.append((np.array([.140, .118, .036]), (.92, -.36, .02), (.92, -.36, -.40), .075, .017, .017, 'toe'))


# ---- arm: the Baryonyx's muscles again, on a shoulder lower and further forward, elbow drawn back, forearm carried forward so the hands clear the ground
SHO, ELB, WRI = (1.600, .250, 1.600), (1.335, .345, 1.310), (1.475, .333, 1.020)      # the Baryonyx's
SHOL, KA = np.array([1.835, .262, 1.300]), .93
_r = lambda a: np.array([[np.cos(np.radians(a)), -np.sin(np.radians(a))], [np.sin(np.radians(a)), np.cos(np.radians(a))]])
UPA, FOR = _r(-13), _r(17)
_elb = SHOL[[0, 2]] + KA * UPA @ (np.array(ELB)[[0, 2]] - np.array(SHO)[[0, 2]])


def arm(P, lower):
    """Baryonyx arm points (x, y, z) -> this animal's; `lower` for everything below the elbow."""
    P = np.asarray(P, float); q = P[..., [0, 2]]
    r = _elb + KA * (q - np.array(ELB)[[0, 2]]) @ FOR.T if lower else SHOL[[0, 2]] + KA * (q - np.array(SHO)[[0, 2]]) @ UPA.T
    return np.stack([r[..., 0], P[..., 1] * .98 + .014, r[..., 1]], -1)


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
        Q = np.array(tuck(P)); T(g, np.c_[arm(Q[:, :3], lower), Q[:, 3:] * KA], k, wide=armdir(wide) if lower else wide, **q)
    m.group('arm', .10)
    tube('arm', [(1.35, .150, 1.985, .03, .012), (1.45, .195, 1.88, .066, .028), (1.56, .238, 1.72, .115, .058), (1.575, .282, 1.560, .135, .078), (1.49, .322, 1.44, .122, .084), (1.385, .345, 1.345, .096, .078), (1.335, .352, 1.295, .076, .066)], 0, wide=F, n=30)
    tube('arm', [(1.62, .02, 1.49, .05, .03), (1.640, .12, 1.50, .085, .036), (1.61, .21, 1.49, .095, .046), (1.53, .290, 1.44, .060, .040)], .09, wide=(0, 0, 1))
    tube('arm', [(1.46, .255, 1.67, .06, .05), (1.40, .312, 1.52, .066, .056), (1.335, .348, 1.38, .045, .045), (1.300, .352, 1.30, .03, .034)], .04, wide=F)
    tube('arm', [(1.62, .30, 1.53, .04, .04), (1.55, .330, 1.41, .050, .045), (1.43, .352, 1.30, .030, .03)], .03, wide=F)
    tube('arm', [(1.335, .352, 1.315, .076, .068), (1.372, .356, 1.225, .096, .080), (1.425, .346, 1.120, .074, .061), (1.468, .336, 1.030, .057, .045)], .03, wide=F, lower=True)
    tube('arm', [(1.40, .368, 1.29, .025, .025), (1.435, .372, 1.205, .036, .030), (1.470, .352, 1.09, .024, .022)], .025, wide=F, lower=True)
    fw = np.array([.94, 0, .34])
    tube('arm', [(1.466, .336, 1.035, .057, .045), (1.497, .332, .975, .075, .045), (1.522, .328, .905, .068, .041)], .025, wide=tuple(fw), lower=True)
    fingers = (
        ('fin1', [(1.520, .330, .985, .040, .036), (1.572, .322, .915, .042, .038), (1.606, .312, .850, .035, .033), (1.622, .304, .800, .034, .032)], .270, .036, .021, (.42, -.14, -.86), (-.50, -.22, -.78)),
        ('fin2', [(1.528, .328, .930, .033, .031), (1.550, .322, .845, .034, .031), (1.553, .310, .770, .028, .027), (1.535, .296, .705, .031, .029), (1.522, .290, .675, .027, .025)], .215, .031, .018, (-.15, -.18, -.95), (-.80, -.25, -.50)),
        ('fin3', [(1.487, .330, .930, .028, .026), (1.494, .325, .855, .028, .026), (1.485, .314, .792, .023, .022), (1.462, .302, .742, .025, .023), (1.452, .298, .722, .022, .021)], .170, .025, .014, (-.25, -.18, -.93), (-.85, -.25, -.42)))
    for nm, P, L, rh, rw, d0, d1 in fingers:
        m.group(nm, .016)
        tube(nm, P, 0, wide=tuple(fw), lower=True)
        d0, d1 = armdir(d0), armdir(d1); t = arm(tuck(P)[-1][:3], True); d = np.array(d0) / np.linalg.norm(d0)
        m.claws.append((t - d * .022, d0, d1, L, rh, rw, 'hand'))


def claws(m):
    from head import join
    V, F = join([claw(*c) for c in m.claws])
    return join([(V, F), (V * [1, -1, 1], F[:, ::-1])])
