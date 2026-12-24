"""Psittacosaurus: neck, trunk, tail, limbs and tail bristles. World: x forward (0 = hip joint), y left, z up.
BUILT AT FOUR TIMES LIFE SIZE (hip 1.92, total about 6.9) so folds, scales, baking and cameras work as for the big animals; rig.py shrinks everything once, by LIFE.
Outline measured from the skeletal in Vinther and others 2016 (CC BY 4.0), scaled to a grown animal by its thigh bone: 179 px there, 20.3 cm here, so 1 px = .004536. That fossil was not full grown: its skull is 1.37 thigh bones long,
where grown skulls are about .93, so the head here is smaller than drawn. The drawing is mid-stride, so the hip height is set from the bones: thigh .812, shin .916, foot .43."""
import numpy as np
from quad import spine, leg_loft, BODY, LEGROT

LIFE = .25
# world x, top, bottom, half-width: chest, trunk and tail
SP = np.array([
 [2.02, 1.700, 1.400, .06], [1.96, 1.830, 1.270, .17], [1.86, 1.940, 1.175, .27], [1.72, 2.020, 1.100, .37], [1.56, 2.085, 1.050, .445], [1.36, 2.150, 1.010, .505], [1.12, 2.210, .955, .555], [.88, 2.250, .918, .570], [.62, 2.272, .895, .560], [.36, 2.274, .900, .505],
 [.12, 2.262, .915, .435], [-.12, 2.240, 1.000, .375], [-.38, 2.200, 1.110, .330], [-.64, 2.158, 1.195, .295], [-.92, 2.105, 1.270, .262], [-1.28, 2.030, 1.355, .208], [-1.65, 1.960, 1.395, .166], [-2.05, 1.890, 1.430, .130], [-2.45, 1.835, 1.470, .100],
 [-2.85, 1.795, 1.522, .074], [-3.20, 1.775, 1.580, .053], [-3.50, 1.770, 1.640, .035], [-3.74, 1.772, 1.700, .020], [-3.85, 1.768, 1.728, .010]])
SEC = {
 -2.02: [(.42, .955), (.82, .80), (1.0, .50), (.86, .20), (.46, .05)],
 -1.50: [(.34, .960), (.72, .82), (.98, .52), (.88, .22), (.48, .045)],
 -.70: [(.32, .962), (.70, .83), (.98, .53), (.94, .24), (.56, .045)],
 .20: [(.30, .962), (.66, .84), (.97, .56), (.92, .27), (.52, .05)],
 1.00: [(.32, .960), (.70, .82), (1.0, .54), (.88, .24), (.46, .05)],
 3.85: [(.42, .92), (.84, .74), (1.0, .48), (.88, .24), (.46, .08)]}
# the neck as a bent tube: x, z, half-depth, half-width
NECK = np.array([(1.30, 1.66, .50, .42), (1.62, 1.72, .40, .36), (1.88, 1.83, .325, .295), (2.10, 1.96, .280, .250), (2.28, 2.08, .250, .222), (2.42, 2.16, .200, .185)])
NECKLINE = NECK[1:, :2]


def add_trunk(m):
    m.group('body', .10); m.vol('body', spine(SP, SEC, .010), rot=BODY); U, O = (0, 0, 1), (0, 1, 0); T = lambda pts, k, w, n=60: m.tube('body', np.array(pts, float), k, wide=w, n=n)
    m.tube('body', np.array([(x, 0, z, b, a) for x, z, a, b in NECK]), .14, wide=O, n=160)
    T([[1.60, .27, 1.66, .16, .06], [1.28, .40, 1.62, .32, .09], [.92, .47, 1.58, .36, .09], [.58, .46, 1.56, .28, .08], [.34, .41, 1.56, .16, .05]], .20, U)      # rib cage
    T([[1.80, 0, 1.30, .16, .09], [1.50, 0, 1.16, .22, .10], [1.15, 0, 1.06, .20, .08], [.80, 0, 1.00, .14, .06]], .16, O)                                      # breast
    T([[.55, .22, 1.98, .16, .06], [.18, .29, 1.93, .25, .08], [-.20, .27, 1.90, .25, .08], [-.60, .19, 1.84, .15, .05]], .22, U)                               # long hip bones
    T([[-.10, .26, 1.62, .26, .13], [-.50, .235, 1.60, .28, .13], [-.95, .17, 1.62, .22, .10], [-1.50, .10, 1.65, .14, .06], [-2.1, .05, 1.65, .08, .035]], .16, U)      # thigh-to-tail muscle
    T([[-.22, .04, 1.16, .10, .06], [-.48, .04, 1.17, .12, .07], [-.76, .03, 1.27, .10, .06]], .20, O)                                                           # sitting pad, behind the hips
    T([[2.34, .07, 2.20, .08, .06], [2.08, .12, 2.10, .12, .08], [1.80, .20, 1.96, .16, .08], [1.52, .28, 1.90, .16, .06]], .12, U)                               # neck muscle onto the shoulder


# height, back x, front x, inner y, outer y. Hip (0, 1.92), knee (.477, 1.263), ankle (.047, .454), ball of the foot (.294, .10)
HIND = np.array([
 [2.10, -.24, .22, .00, .20], [1.95, -.36, .38, .02, .37], [1.78, -.42, .50, .05, .485], [1.60, -.40, .575, .08, .545], [1.44, -.30, .620, .11, .560], [1.30, -.15, .625, .14, .550], [1.17, -.035, .585, .165, .530],
 [1.04, -.020, .500, .185, .505], [.90, -.045, .388, .200, .475], [.76, -.085, .280, .213, .448], [.64, -.110, .195, .222, .428], [.53, -.120, .138, .226, .418], [.44, -.098, .130, .225, .418], [.34, -.030, .168, .220, .424], [.24, .045, .228, .213, .432], [.16, .105, .285, .205, .442], [.10, .135, .300, .205, .445]])
FY = .325      # middle line of a foot
O_ = .270      # where the toes start
TOES = {2: (.262, -15, .270, .058), 3: (.325, 3, .345, .062), 4: (.390, 20, .295, .054)}       # side offset, angle, length, radius: the three toes that carry the weight


def add_hind(m):
    F, O, U = (1, 0, 0), (0, 1, 0), (0, 0, 1); m.group('hind', .09); m.vol('hind', leg_loft(HIND, .008, .54), rot=LEGROT); T = lambda pts, k, w, n=40: m.tube('hind', pts, k, wide=w, n=n)
    T([(.22, .22, 1.94, .11, .05), (.38, .37, 1.74, .15, .08), (.48, .44, 1.54, .13, .085), (.51, .43, 1.36, .09, .07), (.49, .40, 1.23, .05, .05)], .08, F)              # front of the thigh
    T([(-.05, .28, 1.94, .16, .05), (.02, .45, 1.72, .20, .07), (.14, .49, 1.50, .17, .07), (.30, .47, 1.32, .09, .06)], .09, F)
    T([(-.28, .23, 1.76, .12, .07), (-.24, .36, 1.58, .15, .08), (-.08, .42, 1.40, .13, .08), (.12, .41, 1.22, .08, .06)], .09, F)                                       # hamstrings
    T([(.24, .37, 1.24, .10, .085), (.15, .39, 1.08, .140, .100), (.07, .37, .90, .100, .082), (.00, .33, .70, .042, .044), (-.05, .322, .56, .028, .030)], .06, F)       # calf
    T([(.45, .345, 1.18, .055, .055), (.36, .35, 1.00, .050, .048), (.24, .335, .80, .042, .042), (.12, .322, .60, .036, .036)], .05, F)                                 # shin
    for y in (.242, .402): T([(.050, y, .545, .042, .018), (.022, y, .455, .062, .024), (.045, y, .375, .042, .018)], .05, F)                                            # ankle
    T([(-.080, FY, .50, .026, .034), (-.040, FY, .38, .026, .034), (.040, FY, .25, .032, .040), (.110, FY, .16, .048, .056), (.150, FY, .095, .050, .062)], .045, O)      # heel cord
    for y0, y1 in ((.268, .258), (.324, .326), (.376, .394)): T([(.095, y0, .43, .014, .022), (.170, (y0 + y1) / 2, .30, .020, .028), (.265, y1, .165, .030, .034)], .018, O)       # long foot bones
    T([(.190, FY, .070, .050, .040), (.265, FY + .002, .072, .095, .056), (.330, FY + .004, .058, .085, .044)], .045, O)                                                 # ball of the foot
    for k, (y0, ang, L, r) in TOES.items():
        nm = f'toe{k}'; m.group(nm, .024); a = np.radians(ang); d = np.array([np.cos(a), np.sin(a), 0]); o = np.array([O_, y0, 0]); nj = {2: 2, 3: 3, 4: 4}[k]; P = []
        for t in np.linspace(0, 1, 6 * nj + 1): c = np.cos(t * nj * 2 * np.pi); rr = r * (1 - .24 * t) * (1 - .08 * c); P.append((*(o + d * L * t)[:2], .080 * (1 - t) ** 2.2 + r * .82 + .010 * np.sin(t * np.pi), rr, rr * (1.0 - .12 * t)))
        m.tube(nm, P, 0, wide=(-d[1], d[0], 0), n=60); e = np.array(P[-1][:3]); m.claws.append((e - d * r * .75 + [0, 0, .004], d + [0, 0, .06], d + [0, 0, -.45], .165, r * .60, r * .56, 'claw'))
    # first toe: short, set high on the inner side, its claw just clear of the ground
    m.group('toe1', .032); m.tube('toe1', [(.185, .246, .290, .030, .030), (.158, .212, .215, .036, .035), (.140, .192, .145, .029, .028)], 0, wide=O); m.claws.append(((.142, .193, .156), (.0, -.12, -1), (.75, -.10, -.55), .120, .023, .019, 'claw'))


SHO, ELB, WRI = np.array([1.66, .420, 1.470]), np.array([1.300, .560, .900]), np.array([1.790, .500, .800])      # upper arm .69, forearm .50: arm about .6 of the leg
_d, _p = np.array([.55, -.02, -.835]), np.array([.835, 0, .55])                                                    # which way the hand points, and towards its thumb side. The palms face each other: this wrist could not turn them down
_f = lambda off, a, L, s=.135: [WRI + _d * s + _p * off + (_d * np.cos(np.radians(a)) + _p * np.sin(np.radians(a))) * L * q + [0, y, 0] for q, y in ((0, 0), (.52, .006), (1, 0))]
FIN = {1: _f(.050, 26, .130, .110), 2: _f(.020, 8, .200), 3: _f(-.022, -6, .185), 4: _f(-.056, -20, .070, .115)}
CLAW = {1: (.095, .021, .017), 2: (.105, .022, .018), 3: (.090, .020, .016)}                                       # blunt; the tiny fourth finger has none


def add_arm(m):
    F, U = (1, 0, 0), (0, 0, 1); m.group('arm', .11); T = lambda pts, k, w=F, n=40: m.tube('arm', [tuple(p) for p in pts], k, wide=w, n=n)
    T([(1.02, .36, 1.98, .06, .03), (1.28, .43, 1.84, .10, .04), (1.52, .42, 1.66, .13, .06), (1.63, .425, 1.48, .135, .085), (1.55, .475, 1.30, .125, .090), (1.42, .525, 1.09, .098, .078), (*(ELB + [.012, -.006, .010]), .070, .066)], 0)      # shoulder blade, shoulder, upper arm
    T([(1.86, .10, 1.42, .14, .05), (1.76, .27, 1.40, .15, .06), (1.60, .40, 1.36, .10, .06)], .22, U)                                                             # breast muscle
    fo = lambda t: ELB * (1 - t) + WRI * t; T([(*fo(0.), .068, .066), (*fo(.28), .080, .068), (*fo(.62), .062, .056), (*fo(.96), .050, .048)], .05, U)                      # forearm
    T([(*(WRI - _d * .02), .050, .046), (*(WRI + _d * .06), .070, .040), (*(WRI + _d * .135), .070, .034)], .035, _p)                                              # palm
    for k, r in ((1, .031), (2, .032), (3, .029), (4, .021)):
        nm = f'fin{k}'; m.group(nm, .016); P = [WRI + (FIN[k][0] - WRI) * .55] + FIN[k]; R = [r * 1.05, r * 1.10, r * 1.0, r * .98]; Q = []
        for t in np.linspace(0, 3, 19): i = min(int(t), 2); f = t - i; Q.append((*(P[i] * (1 - f) + P[i + 1] * f), (R[i] * (1 - f) + R[i + 1] * f) * (1 - .10 * np.sin(np.pi * f)), (R[i] * (1 - f) + R[i + 1] * f) * (.94 - .08 * np.sin(np.pi * f))))
        m.tube(nm, Q, 0, wide=_p)
        if k in CLAW: d0 = P[-1] - P[-2]; d0 /= np.linalg.norm(d0); L, rh, rw = CLAW[k]; m.claws.append((P[-1] - d0 * .018, d0, d0 - _p * .42, L, rh, rw, 'hand'))


def vanes():
    """The tail bristles: stiff, round in life, standing in uneven bundles of three to six in one row along the top of the tail, from behind the hips to about its middle (Mayr and others 2002, 2016). None anywhere else.
    Longest about 25 cm here, the same share of the body as in the fossil: the fossil's were about 16 cm on an animal two thirds the size. shortcut: drawn several times too thick (3 mm), or they would vanish on screen."""
    Q = []; r = np.random.default_rng(31); x = -1.30; top = lambda x: np.interp(x, SP[::-1, 0], SP[::-1, 1]); n = 0
    while x > -2.72:
        t = (x + 1.30) / -1.42; big = np.interp(t, [0, .12, .45, .8, 1], [.46, .82, .98, .80, .50]) * r.uniform(.84, 1.06); lean = r.normal(0, .17)
        for i in range(r.integers(3, 7)):
            p = np.array([x + r.normal(0, .010), r.normal(0, .010), top(x) - .045]); d = np.array([-.42 - .16 * t + r.normal(0, .07), lean + r.normal(0, .085), .90]); d /= np.linalg.norm(d); a = r.uniform(-1.0, 1.0)
            f = np.cross((0, 1., 0), d); f /= np.linalg.norm(f); u = np.cos(a) * np.cross(d, f) + np.sin(a) * f; s = np.cross(u, d); bend = r.uniform(44, 74) * np.array([-.9, 0, -.42])       # each blade faces its own way, but all of them curve back
            Q.append(dict(root=p, dir=d, up=u, L=big * r.uniform(.72, 1.05), w=.0068, droop=-(bend @ u), sweep=bend @ s, lead=.5, kind=2, joint='tail', order=n / 19, lock=True))
        x -= r.uniform(.050, .092); n += 1
    return Q
