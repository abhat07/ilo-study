"""Velociraptor mongoliensis: neck, trunk, tail, limbs and long feathers. World: x forward (0 = hip joint), y left, z up.
BUILT AT FOUR TIMES LIFE SIZE (hip 1.95, total about 7.5) so folds, scales, baking and cameras work as for the big animals; rig.py shrinks everything once, by LIFE.
Side outline measured from the skeletal in Bindellini and others (CC BY 4.0; 482 px = 0.5 m): 1.91 m long, hip joint 0.49 m up. The neck is drawn up into the usual S and flesh and feathers are added on top."""
import numpy as np
from quad import spine, leg_loft, BODY, LEGROT
from feather import pair

LIFE = .25
NECKLINE = np.array([(1.00, 1.78), (1.24, 1.80), (1.48, 1.90), (1.72, 2.06), (1.94, 2.23), (2.14, 2.37)])
# world x, top, bottom, half-width
SP = np.array([
 [2.34, 2.480, 2.330, .040], [2.27, 2.545, 2.205, .082], [2.16, 2.555, 2.080, .108], [2.02, 2.500, 1.955, .124], [1.86, 2.392, 1.825, .138], [1.70, 2.275, 1.690, .158], [1.54, 2.195, 1.560, .192], [1.38, 2.160, 1.440, .236], [1.20, 2.160, 1.350, .280],
 [1.00, 2.182, 1.300, .300], [.75, 2.215, 1.270, .312], [.50, 2.245, 1.272, .305], [.25, 2.262, 1.290, .284], [.00, 2.262, 1.300, .258], [-.20, 2.245, 1.300, .226], [-.40, 2.215, 1.305, .186], [-.60, 2.178, 1.400, .160], [-.85, 2.142, 1.620, .144], [-1.10, 2.128, 1.735, .132],
 [-1.50, 2.140, 1.850, .108], [-2.00, 2.190, 1.985, .086], [-2.60, 2.262, 2.095, .066], [-3.20, 2.325, 2.195, .050], [-3.80, 2.362, 2.268, .036], [-4.20, 2.362, 2.300, .024], [-4.36, 2.350, 2.318, .012]])
SEC = {
 -2.34: [(.42, .955), (.82, .78), (1.0, .48), (.90, .20), (.48, .04)],
 -1.80: [(.42, .955), (.80, .80), (1.0, .50), (.90, .22), (.50, .04)],
 -1.20: [(.32, .960), (.68, .82), (.96, .54), (.96, .26), (.54, .045)],
 -.50: [(.30, .960), (.64, .84), (.96, .57), (.98, .30), (.56, .05)],
 .20: [(.32, .960), (.66, .84), (.98, .58), (.94, .30), (.50, .05)],
 .90: [(.36, .955), (.74, .80), (1.0, .50), (.84, .22), (.42, .05)],
 4.36: [(.42, .92), (.84, .74), (1.0, .48), (.88, .24), (.46, .08)]}
TAILZ = lambda x: np.interp(x, SP[::-1, 0], (SP[::-1, 1] * .55 + SP[::-1, 2] * .45))


def add_trunk(m, h=.008):
    m.group('body', .07); m.vol('body', spine(SP, SEC, h), rot=BODY); U, O = (0, 0, 1), (0, 1, 0); T = lambda pts, k, w, n=60: m.tube('body', np.array(pts), k, wide=w, n=n)
    T([[1.30, .15, 1.80, .07, .03], [1.02, .265, 1.74, .22, .045], [.70, .300, 1.68, .26, .045], [.42, .27, 1.68, .15, .03]], .14, U)                     # rib cage
    T([[2.16, .05, 2.36, .07, .04], [1.86, .08, 2.16, .08, .05], [1.52, .11, 1.97, .10, .06], [1.18, .16, 1.94, .10, .05], [.9, .19, 2.0, .06, .03]], .10, U)          # neck onto the shoulder
    T([[1.40, 0, 1.55, .08, .06], [1.24, 0, 1.42, .11, .07], [1.02, 0, 1.33, .12, .065], [.75, 0, 1.27, .08, .03]], .12, O)                              # breastbone
    T([[.30, .20, 1.98, .10, .04], [.0, .23, 1.98, .15, .05], [-.30, .19, 1.94, .12, .045], [-.62, .11, 1.88, .05, .03]], .14, U)                       # hip bone
    T([[-.10, .13, 1.76, .16, .08], [-.45, .125, 1.76, .15, .085], [-.85, .085, 1.84, .10, .065], [-1.35, .05, 1.97, .06, .035], [-1.9, .02, 2.08, .02, .015]], .10, U)      # thigh-to-tail muscle


# thigh and shin carry feathers down to the ankle; the long foot below is bare
HIND = np.array([
 [2.12, -.20, .16, .00, .13], [1.98, -.32, .33, .00, .235], [1.82, -.35, .45, .00, .305], [1.66, -.29, .525, .02, .345], [1.50, -.20, .575, .055, .368], [1.36, -.09, .565, .095, .366], [1.22, -.015, .515, .130, .354],
 [1.08, -.030, .425, .165, .332], [.94, -.065, .315, .188, .312], [.80, -.105, .205, .204, .298], [.68, -.118, .115, .208, .294], [.58, -.120, .048, .204, .298], [.48, -.092, .035, .206, .295], [.36, -.045, .062, .208, .293], [.24, .005, .112, .205, .297], [.15, .055, .165, .205, .300], [.10, .085, .165, .212, .294]])
FY = .250      # middle line of a foot
TOES = {3: (.262, 2, .440, .040), 4: (.292, 17, .390, .037)}       # side offset, angle, length, radius: the two toes that carry the weight


def add_hind(m):
    F, O = (1, 0, 0), (0, 1, 0); m.group('hind', .08); m.vol('hind', leg_loft(HIND, .006, .54), rot=LEGROT); T = lambda pts, k, w, n=40: m.tube('hind', pts, k, wide=w, n=n)
    T([(.16, .15, 1.96, .06, .03), (.32, .24, 1.76, .10, .06), (.42, .275, 1.58, .10, .065), (.455, .275, 1.42, .07, .055), (.44, .265, 1.30, .04, .04)], .05, F)      # front of thigh
    T([(-.05, .17, 1.98, .10, .04), (.02, .265, 1.75, .16, .06), (.12, .305, 1.54, .13, .06), (.24, .30, 1.36, .07, .045)], .06, F)
    T([(-.28, .13, 1.80, .08, .05), (-.24, .21, 1.62, .11, .07), (-.12, .25, 1.45, .10, .065), (.03, .255, 1.28, .06, .05)], .06, F)
    T([(.22, .25, 1.22, .06, .055), (.12, .255, 1.06, .085, .062), (.03, .25, .88, .055, .045), (-.05, .25, .70, .024, .026)], .04, F)                                  # calf
    T([(.42, .25, 1.24, .045, .045), (.31, .26, 1.05, .045, .04), (.16, .255, .82, .030, .030), (.03, .25, .62, .020, .022)], .035, F)                                  # shin
    T([(-.035, .212, .575, .036, .014), (-.035, .290, .575, .036, .014)], .03, F)                                                                                        # ankle
    T([(-.085, .25, .56, .016, .020), (-.065, .25, .42, .014, .018), (-.01, .25, .25, .020, .022)], .02, O)
    for y0, y1 in ((.224, .218), (.250, .254), (.276, .290)): T([(.025, y0, .52, .008, .014), (.045, (y0 + y1) / 2, .36, .014, .018), (.110, y1, .165, .019, .022)], .012, O)      # three long foot bones
    T([(.095, FY + .020, .064, .022, .022), (.130, FY + .026, .052, .044, .034), (.180, FY + .028, .048, .048, .030)], .035, O)                                            # sole pad under toes 3 and 4
    for k, (y0, ang, L, r) in TOES.items():
        nm = f'toe{k}'; m.group(nm, .018); a = np.radians(ang); d = np.array([np.cos(a), np.sin(a), 0]); o = np.array([.110, y0, 0]); nj = 3 if k == 3 else 4; P = []
        for t in np.linspace(0, 1, 6 * nj + 1): c = np.cos(t * nj * 2 * np.pi); rr = r * (1 - .24 * t) * (.88 + .12 * min(1, t / .2)) * (1 - .10 * c); P.append((*(o + d * L * t)[:2], .080 * (1 - t) ** 2.2 + .034 + .010 * np.sin(t * np.pi), rr, rr * (1.02 - .10 * t)))
        m.tube(nm, P, 0, wide=(-d[1], d[0], 0), n=60); e = np.array(P[-1][:3]); m.claws.append((e - d * .022 + [0, 0, .006], d + [0, 0, .10], d + [0, 0, -.75], .115, .030, .020, 'hand'))
    # the second toe: folded up off the ground, carrying the big claw (its sheath about 8.5 cm round the curve in life)
    m.group('toe2', .016); P = [(.095, .216, .130, .036, .038), (.150, .207, .165, .038, .038), (.186, .203, .208, .034, .035), (.190, .201, .246, .038, .038)]; m.tube('toe2', P, 0, wide=O, n=40)
    m.claws.append(((.172, .201, .238), (.78, 0, .62), (-.05, 0, -1), .325, .040, .023, 'hand'))
    m.group('toe1', .014); m.tube('toe1', [(.010, .215, .235, .017, .017), (-.012, .196, .190, .018, .017), (-.012, .188, .150, .014, .014)], 0, wide=O); m.claws.append((np.array([-.012, .188, .160]), (0, -.15, -1), (.7, -.1, -.6), .062, .015, .010, 'hand'))


SHO, ELB, WRI = np.array([1.13, .250, 1.70]), np.array([.690, .405, 1.440]), np.array([1.030, .435, 1.215])
FIN = {1: [(1.052, 0.418, 1.170), (1.097, 0.405, 1.090), (1.102, 0.398, 1.020)], 2: [(1.022, 0.438, 1.160), (1.007, 0.438, 1.020), (0.992, 0.428, 0.895), (0.952, 0.418, 0.800)], 3: [(0.992, 0.448, 1.165), (0.947, 0.452, 1.040), (0.917, 0.444, 0.935), (0.892, 0.434, 0.875)]}


def add_arm(m):
    F, O, U = (1, 0, 0), (0, 1, 0), (0, 0, 1); m.group('arm', .07); T = lambda pts, k, w=F, n=36: m.tube('arm', [tuple(p) for p in pts], k, wide=w, n=n)
    T([(.62, .16, 2.02, .05, .02), (.86, .225, 1.90, .07, .028), (1.06, .250, 1.72, .10, .045), (1.13, .275, 1.66, .100, .055), (1.00, .325, 1.575, .088, .055), (.83, .375, 1.500, .064, .050), (.700, .402, 1.446, .046, .044)], 0)     # shoulder blade, shoulder, upper arm
    T([(1.24, .10, 1.52, .07, .03), (1.18, .20, 1.56, .08, .035), (1.05, .27, 1.52, .05, .03)], .06, U)
    T([(.690, .405, 1.446, .046, .046), (.785, .420, 1.385, .056, .046), (.915, .430, 1.295, .040, .036), (1.025, .435, 1.218, .030, .034)], .03, U)                                                                              # forearm
    T([(1.020, .435, 1.222, .032, .034), (1.010, .440, 1.160, .044, .026), (.995, .444, 1.095, .038, .022)], .02)                                                                                                                 # palm, facing in
    for k, r, L, rh, rw, d1 in ((1, .024, .165, .030, .015, (-.85, -.10, -.55)), (2, .022, .175, .030, .015, (-1, -.10, -.25)), (3, .018, .130, .024, .012, (-1, -.08, -.30))):
        nm = f'fin{k}'; m.group(nm, .012); P = FIN[k]; m.tube(nm, [(*p, r * (1 - .06 * i) * (1.10 if i in (1, 2) else 1), r * (1 - .08 * i)) for i, p in enumerate(P)], 0, wide=F); e, q = np.array(P[-1]), np.array(P[-2]); d0 = (e - q) / np.linalg.norm(e - q); m.claws.append((e - d0 * .018, d0, d1, L, rh, rw, 'hand'))


def vanes():
    """Every long feather, left side first. kind: 0 arm, 1 its coverts, 2 tail, 3 tail coverts, 4 loose tufts. joint: what it moves with."""
    Q = []; mix = lambda a, b, t: np.array(a, float) * (1 - t) + np.array(b, float) * t; r = np.random.default_rng(8); j = lambda s=1: s * r.uniform(-1, 1)
    out = np.array([.16, 1, .12])                                                                                   # the wing's outer face
    for i in range(11):                                                                                             # secondaries: along the back edge of the forearm (quill knobs: Turner and others 2007)
        t = i / 10; p = mix(ELB + [.02, .012, -.035], WRI + [-.03, .012, -.032], t); d = mix((-.93, .10, -.36), (-.80, .06, -.60), t); Q.append(dict(root=p, dir=d + [j(.02), j(.015), j(.03)], up=out, L=.58 + .14 * np.sin(np.pi * (.25 + .5 * t)) + j(.015), w=.052, droop=8, sweep=-10 + j(3), lead=.36, kind=0, joint='fore', order=t))
    for i in range(9):                                                                                              # primaries: hand and second finger
        t = i / 8; p = mix(WRI + [-.03, .012, -.03], np.array(FIN[2][1]) + [-.025, .010, .02], t); d = mix((-.79, .06, -.61), (-.62, .03, -.79), t); Q.append(dict(root=p, dir=d + [j(.02), j(.015), 0], up=out, L=.72 - .28 * t + j(.015), w=.046 - .008 * t, droop=6, sweep=-14 + j(3), lead=.30, kind=0, joint='hand', order=1 + t))
    for i in range(12):                                                                                             # one row of coverts over their roots
        t = i / 11; p = mix(ELB + [.0, .034, .010], WRI + [-.01, .032, .0], min(1, t * 1.6)) if t < .625 else mix(WRI + [-.01, .032, 0], np.array(FIN[2][0]) + [-.015, .026, -.05], (t - .625) / .375); d = mix((-.92, .08, -.38), (-.64, .04, -.77), t); Q.append(dict(root=p, dir=d, up=out, L=.25 + j(.02), w=.044, droop=10, sweep=-6 + j(4), lead=.42, kind=1, joint='fore' if t < .625 else 'hand', order=t))
    for i in range(9):                                                                                              # small coverts over the outer face of the forearm
        t = i / 8; Q.append(dict(root=mix(ELB + [.05, .066, .030], WRI + [.005, .048, .020], t), dir=(-.80, .10, -.58 + j(.05)), up=out, L=.135 + j(.015), w=.034, droop=14, sweep=j(6), lead=.5, kind=1, joint='fore', order=t))
    for i in range(30):                                                                                             # tail: a stiff frond widening to the tip, as in Zhenyuanlong and Microraptor
        t = i / 29; x = -.95 - 3.35 * t ** .95; w = np.interp(x, SP[::-1, 0], SP[::-1, 3]); z = TAILZ(x); a = np.radians(np.interp(t, [0, .5, .85, 1], [20, 25, 18, 4])); Q.append(dict(root=(x, w * .72, z), dir=(-np.cos(a), np.sin(a), .02 + j(.02)), up=(0, .10, 1), L=np.interp(t, [0, .3, .7, 1], [.22, .46, .60, .64]) * min(1, .55 + .12 * i) + j(.015), w=.052 + .014 * t, droop=5, sweep=-8 + j(3), lead=.36, kind=2, joint='tail', order=t))
    for i in range(22):
        t = i / 21; x = -.95 - 3.15 * t; w = np.interp(x, SP[::-1, 0], SP[::-1, 3]); z = TAILZ(x); a = np.radians(24 - 12 * t); Q.append(dict(root=(x, w * .55, z + w * .55), dir=(-np.cos(a), np.sin(a), -.03), up=(0, .22, 1), L=.27 + .05 * t + j(.02), w=.044, droop=8, sweep=-5 + j(4), lead=.45, kind=3, joint='tail', order=t))
    def tuft(p, d, up, L, w, joint): Q.append(dict(root=np.array(p) + r.normal(0, .010, 3), dir=np.array(d) + r.normal(0, .10, 3), up=up, L=L * r.uniform(.8, 1.2), w=w, droop=r.uniform(4, 22), sweep=j(14), lead=.5, kind=4, joint=joint, order=r.random()))
    for i in range(7): t = i / 6; tuft(mix((.80, .385, 1.46), (.62, .400, 1.40), t), (-.86, .16, -.46), (.1, 1, .2), .20, .032, 'arm')                                                                      # elbow
    for q in Q:                                                                                                     # turned a little about its own length, so neighbours lap instead of sharing one plane
        if q['kind'] < 4: d = np.array(q['dir']) / np.linalg.norm(q['dir']); u = np.array(q['up'], float); q['up'] = u + np.cross(d, u) * np.tan(np.radians(-10 if q['kind'] > 1 else 10))
    return pair(Q)
