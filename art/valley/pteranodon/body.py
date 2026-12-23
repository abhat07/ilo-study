"""Pteranodon longiceps, an adult male, life size, gliding level with its wings spread. A pterosaur: a flying reptile, not a dinosaur and not a bird. World: x forward (0 = just behind the shoulders), y left, z up, metres; the body is 1 m up, clear of the pipeline's floor.
Bone lengths keep the shares of the 1902 skeletal (docs/valley-refs/pteranodon), scaled to a 5.6 m span, the average for grown males (Bennett 1992)."""
import numpy as np
from quad import spine, BODY
from skin import smoothstep as S

n_ = lambda *v: np.array(v, float) / np.linalg.norm(v)
SP = np.array([(.36, 1.095, .985, .045), (.30, 1.125, .940, .070), (.21, 1.142, .895, .096), (.09, 1.142, .880, .104), (-.05, 1.128, .900, .094), (-.18, 1.108, .925, .080), (-.30, 1.088, .935, .072), (-.40, 1.066, .962, .048), (-.48, 1.046, .988, .026), (-.55, 1.030, 1.006, .009)])
SEC = {-.36: [(.40, .96), (.76, .82), (1.0, .56), (.86, .26), (.42, .05)], .05: [(.44, .965), (.80, .84), (1.0, .60), (.84, .27), (.34, .045)], .55: [(.42, .96), (.76, .82), (1.0, .54), (.80, .22), (.38, .04)]}
# wing bones: shoulder, elbow, wrist, knuckle, then the four long bones of the wing finger
SHO = np.array([.185, .105, 1.075]); _b = [(.295, (-.26, .965, .05)), (.38, (.42, .905, .03)), (.53, (.20, .98, .0)), (.57, (-.10, .995, .01)), (.475, (-.25, .968, .02)), (.34, (-.40, .916, .04)), (.21, (-.54, .84, .06))]
ARM = [SHO]
for L, d in _b: ARM.append(ARM[-1] + L * n_(*d))
ARM = np.array(ARM); ELB, WRI, KNU = ARM[1:4]
HIP, KNEE, ANK, TOE = np.array([-.30, .055, 1.005]), np.array([-.445, .225, 1.020]), np.array([-.790, .315, 1.000]), np.array([-.985, .345, .985])
RAD = [.013, .012, .012, .0175, .0130, .0090, .0058, .0022]      # radius of the bone at each point of ARM, inside the sheet
BACK = np.array([ELB + [-.62, .06, .0], WRI + [-.60, .02, .0], KNU + [-.545, .0, 0], ARM[4] + [-.375, .0, .0], ARM[5] + [-.225, .015, 0], ARM[6] + [-.095, .015, 0]])      # the sheet's back edge, level with each joint; it ends on the shin, just above the ankle
NECKF, PTER = np.array([.325, .055, 1.075]), WRI + [.055, -.21, .006]      # the small front sheet runs from the neck to the pteroid, a rod of bone at the wrist


def _poly(P, k): i = int(min(max(np.floor(k), 0), len(P) - 2)); f = k - i; return P[i] * (1 - f) + P[i + 1] * f


def _bow(P, k):
    """The same points joined by a smooth curve."""
    from scipy.interpolate import PchipInterpolator, CubicSpline
    return CubicSpline(np.arange(len(P)), P)(k)


COLS = np.r_[np.linspace(-1, 0, 11)[:-1], np.linspace(0, 1, 9)[:-1], np.linspace(1, 2, 10)[:-1], np.linspace(2, 3, 10)[:-1], np.linspace(3, 4, 9)[:-1], np.linspace(4, 5, 7)[:-1], np.linspace(5, 6, 6)]      # -1 flank and leg, 0 elbow, 1 wrist, 2 knuckle, 3.. finger joints, 6 the tip
ROWS = np.array([0, .10, .3, .6, .9, 1.])


def _side():
    """Edge along the flank and down the leg, hidden just inside both."""
    P = np.array([SHO + [-.045, -.03, -.02], [.02, .085, 1.045], [-.14, .070, 1.030], HIP + [.03, .01, .005], KNEE + [.004, -.004, 0], ANK + [.05, -.012, .002]]); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; return P, s / s[-1]


def wing(fine=1):
    """One wing as a closed thin leaf, bone and skin together (left side). Returns points, faces, (place along, place across, which face) and, for each point, its joint shares by name."""
    cols = np.interp(np.arange(0, len(COLS) - 1 + 1e-9, 1 / fine), np.arange(len(COLS)), COLS); nt = 13 * fine; t0 = np.linspace(0, 1, nt); E, es = _side(); V, U, W = [], [], []
    names = ['arm', 'fore', 'hand', 'wing1', 'wing2', 'wing3', 'wing4']; soft = [.16, .12, .06, .06, .08, .12]
    for face in (1, -1):
        for c in cols:
            if c <= 0: lead = SHO * -c + ELB * (1 + c)
            else: lead = _poly(ARM[1:], c)
            if c > 2: lead = _bow(ARM[3:], c - 2)
            trail = _bow(np.vstack([E[-1], BACK, ARM[7:]]), c + 1); chord = np.linalg.norm(trail - lead) + 1e-6; r = np.interp(c, [-1, 0, 1, 2, 2.06, 3, 4, 5, 6], [.008, *RAD[1:3], .012, *RAD[3:]]) if c < 6 else .0012; cam = .05 * np.interp(c, [-1, 0, 2, 5, 6], [.3, 1, 1, .7, 0])
            ld = {names[0]: 1.}; k = 1 + c if c <= 0 else c
            for i, sf in enumerate(soft):      # share of each bone along the front edge
                f = float(S(i - sf, i + sf, c)); 
                if f > 0: ld = {a: b * (1 - f) for a, b in ld.items()}; ld[names[i + 1]] = f
            pair = lambda i: {('back1b' if i == 0 else 'back2b' if i == 1 else 'back3b' if i == 2 else f'back{i + 1}'): float(np.clip(1 - (c - i), 0, 1)), (f'back{i + 2}' if i < 5 else 'wing4'): float(np.clip(c - i, 0, 1))}      # back edge beside bone i (0 forearm)
            near = min(max(int(round(c)), 0), 2); bk = {'back1': 1.} if c < 0 else pair(min(int(c), 5))
            if abs(c - near) < soft[near]:      # across a joint, from one bone's pair to the next
                f = float(S(near - soft[near], near + soft[near], c)); A_, B_ = ({'back1': 1.} if near == 0 else pair(near - 1)), pair(near); bk = {k: A_.get(k, 0) * (1 - f) + B_.get(k, 0) * f for k in {**A_, **B_}}
            for t in t0:
                q = t ** 1.5 if c > 0 else t; tt = q
                P = lead * (1 - tt) + trail * tt; s = tt * chord - r; hh = r * (np.sqrt(max(0, 1 - (s / r) ** 2)) if s < r * .5 else .866 * float(S(3.6, .5, s / r))); hh = max(hh, .0016 * (1 - tt) + .0009); hh = 0 if t in (0, 1) else hh; w = {n: v * (1 - tt) for n, v in ld.items()}
                for n, v in bk.items(): w[n] = w.get(n, 0) + v * tt
                if c < 0:      # the inner panel is stretched between the arm, the flank and the leg
                    e = np.array([np.interp(tt, es, E[:, j]) for j in range(3)]); g = -c; g = g ** 1.3; top = SHO + (E[0] - SHO); P0 = lead + (e - (E[0] * (1 - tt) + E[-1] * tt)) * g + ((E[0] - SHO) * (1 - tt)) * g; tr = trail; P = P0 + (tr - lead) * tt
                    th, sh = float(S(es[3] - .05, es[3] + .10, tt)), float(S(es[4] - .06, es[4] + .06, tt)); sd = {'pelvis': 1 - th, 'thigh': th * (1 - sh), 'shin': th * sh}; w = {n: v * (1 - g) for n, v in w.items()}
                    for n, v in sd.items(): w[n] = w.get(n, 0) + v * g
                P = P + [0, 0, cam * chord * np.sin(np.pi * min(1, tt ** .7)) * (1 if c > 0 else 1 + c * .8) * (chord > .02)]; V.append(P + [0, 0, face * hh]); U.append((c, tt, face)); W.append(w)
    n = len(cols); i = np.arange((n - 1) * nt).reshape(n - 1, nt)[:, :-1].ravel(); Q = np.stack([i, i + 1, i + nt, i + nt + 1], 1); F = np.vstack([Q[:, [0, 2, 1]], Q[:, [1, 2, 3]]]); m = n * nt; F = np.vstack([F, F[:, ::-1] + m])
    # a second small leaf in front of the elbow
    o = 2 * m; ns, na = 12 * fine + 1, 6 * fine + 1
    for face in (1, -1):
        for a in np.linspace(0, 1, ns):
            bone = SHO * (1 - a * 2) + ELB * a * 2 if a < .5 else ELB * (2 - 2 * a) + WRI * (2 * a - 1); fr = NECKF * (1 - a / .75) + PTER * a / .75 if a < .75 else PTER * (1 - (a - .75) / .25) + (WRI + [.012, 0, .003]) * (a - .75) / .25; fr = fr - [.050 * np.sin(np.pi * min(1, a / .75)), 0, 0]
            el = float(S(.32, .68, a)); f1 = float(S(.05, .60, a))
            for b in np.linspace(0, 1, na):
                P = fr * (1 - b) + bone * b; hh = (.0045 * (1 - b) ** 3 + .0014) * (0 if b in (0, 1) else 1); V.append(P + [0, 0, face * hh + .012 * np.sin(np.pi * b) * np.sin(np.pi * a)]); U.append((-2 - a, b, face)); en = float(S(.78, 1, a)); w = {'arm': (1 - el) * b, 'fore': el * b + f1 * en * (1 - b), 'front2': f1 * (1 - en) * (1 - b), 'front1': (1 - f1) * (1 - b)}; W.append(w)
    i = np.arange((ns - 1) * na).reshape(ns - 1, na)[:, :-1].ravel(); Q = np.stack([i, i + 1, i + na, i + na + 1], 1); f2 = np.vstack([Q[:, [0, 2, 1]], Q[:, [1, 2, 3]]]); f2 = np.vstack([f2, f2[:, ::-1] + ns * na]) + o
    V, F = np.array(V), np.vstack([F, f2]); nn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); top = nn[:len(Q)].sum(0)[2]
    up = np.array([U[k][2] for k in F[:, 1]]); flip = nn[:, 2] * up < 0; F[flip] = F[flip][:, ::-1]; return V, F, np.array(U), W


# joint name, what it hangs from, where: shared by the skeleton and the wing
NECK = [(.300, 1.050), (.430, 1.085), (.560, 1.145), (.680, 1.215)]; HD = (.790, 1.275)


def bones(eye=(.86, .05, 1.32), jaw=(.83, 0, 1.23)):
    J = [('pelvis', None, (HIP[0], 0, HIP[2]))]; add = lambda n, p, q: J.append((n, p, tuple(float(v) for v in q))); p = 'pelvis'
    for i, (x, z) in enumerate(NECK): add(f'neck{i + 1}', p, (x, 0, z)); p = f'neck{i + 1}'
    add('head', p, (HD[0], 0, HD[1])); add('jaw', 'head', jaw)
    for s, sg in (('L', 1), ('R', -1)):
        a = lambda n, par, q: add(n + s, par if par in ('pelvis', 'head') else par + s, (q[0], q[1] * sg, q[2])); a('eye', 'head', eye); a('lid', 'head', eye)
        par = 'pelvis'
        for i, n in enumerate(('arm', 'fore', 'hand', 'wing1', 'wing2', 'wing3', 'wing4')): a(n, par, ARM[i]); par = n
        a('claws', 'hand', KNU); a('front1', 'pelvis', NECKF); a('front2', 'fore', (NECKF + 4 * PTER) / 5); a('rod', 'fore', WRI)      # the front sheet's edge: at the neck, and by the forearm
        for n, b, i in (('arm', 'back1', 0), ('fore', 'back1b', 0), ('fore', 'back2', 1), ('hand', 'back2b', 1), ('hand', 'back3', 2), ('wing1', 'back3b', 2), ('wing1', 'back4', 3), ('wing2', 'back5', 4), ('wing3', 'back6', 5)): a(b, n, BACK[i])
        a('thigh', 'pelvis', HIP); a('shin', 'thigh', KNEE); a('foot', 'shin', ANK)
    return J


def add_trunk(m):
    U = (0, 0, 1); m.group('body', .05); m.vol('body', spine(SP, SEC, .008), rot=BODY)
    m.tube('body', [(.26, .020, 1.00, .06, .030), (.13, .036, .965, .100, .050), (.0, .030, .968, .095, .042), (-.16, .012, .995, .06, .020)], .11, wide=(1, 0, 0)); m.tube('body', [(.30, .025, 1.070, .040, .016), (.18, .045, 1.088, .050, .028), (.04, .045, 1.092, .050, .026), (-.16, .025, 1.070, .035, .012)], .10, wide=(1, 0, 0))      # breast and shoulder muscle: they power the wing
    m.tube('body', [(-.24, .045, 1.02, .060, .050), (-.32, .050, 1.012, .055, .042), (-.38, .040, 1.012, .040, .030)], .06, wide=(1, 0, 0))      # hips
    m.group('neck', .07); N = [(.20, 1.02, .070, .060), *[(x, z + .004, h, w) for (x, z), h, w in zip(NECK, (.072, .055, .048, .047), (.060, .044, .040, .041))], (.780, 1.264, .046, .042), (.835, 1.292, .030, .028)]; m.tube('neck', [(x, 0, z, h, w) for x, z, h, w in N], 0, wide=U, n=160)


def add_arm(m):
    """Stout upper arm, two-boned forearm, long palm bone, three small clawed fingers. The wing finger itself belongs to the sheet."""
    f = (1, 0, 0); a = lambda t, i: ARM[i] * (1 - t) + ARM[i + 1] * t
    m.group('arm', .045); m.tube('arm', [(*(SHO + [.0, -.055, .005]), .060, .042), (*a(.08, 0), .058, .038), (*a(.35, 0), .043, .034), (*a(.7, 0), .032, .028), (*a(1, 0), .031, .025), (*a(.18, 1), .034, .024), (*a(.45, 1), .028, .021), (*a(.8, 1), .022, .017), (*a(1, 1), .026, .018), (*a(.06, 2), .025, .017), (*a(.25, 2), .019, .0145), (*a(.7, 2), .0175, .0140), (*a(.93, 2), .021, .017), (*a(1, 2), .023, .0185), (*(a(1, 2) + (ARM[4] - ARM[3]) * .025), .012, .010)], 0, wide=f, n=360)
    m.tube('arm', [(*(a(.02, 0) + [.030, 0, .004]), .030, .018), (*(a(.28, 0) + [.034, 0, .002]), .020, .013), (*(a(.42, 0) + [.024, 0, 0]), .008, .006)], .03, wide=f)      # the crest on the arm bone that the flight muscle pulls
    m.tube('arm', [(*(WRI + [.013, 0, .003]), .008, .007), (*((WRI + PTER) / 2 + [.0085, 0, .0015]), .0065, .0055), (*(PTER + [.003, 0, 0]), .0035, .003)], .012, wide=f)      # pteroid: the rod that holds the front sheet
    for i, (d, L, off) in enumerate((((.96, .30, -.10), .082, (.008, -.030, -.004)), ((.88, .46, .02), .092, (.012, -.012, .002)), ((.72, .68, .12), .086, (.012, .006, .006)))):
        n, d = f'fin{i + 1}', n_(*d); r = KNU + off; m.group(n, .010); P = [r - d * .015, r + d * L * .35 + [0, .002, .006], r + d * L * .7 + [0, .003, .005], r + d * L]; m.tube(n, [(*p, w, w * .92) for p, w in zip(P, (.0090, .0074, .0076, .0062))], 0, wide=f)
        m.claws.append((P[-1] - d * .006, d + [0, .15, -.1], d * .35 + [0, .9, -.35], .030, .0062, .0042, 'claw'))


def add_leg(m):
    f = (0, 0, 1); m.group('leg', .04); L = lambda p, q, t: p * (1 - t) + q * t
    m.tube('leg', [(*L(HIP, KNEE, -.12), .044, .044), (*L(HIP, KNEE, .2), .043, .040), (*L(HIP, KNEE, .6), .030, .030), (*KNEE, .023, .024), (*L(KNEE, ANK, .18), .026, .025), (*L(KNEE, ANK, .4), .020, .019), (*L(KNEE, ANK, .8), .0125, .0125), (*ANK, .0150, .0150), (*L(ANK, TOE, .15), .0125, .0165), (*L(ANK, TOE, .45), .0095, .0185), (*L(ANK, TOE, .68), .0070, .0190)], 0, wide=f, n=300)
    d = n_(*(TOE - ANK)); o = np.array([-d[1], d[0], 0])
    for i, (a, ln) in enumerate(((-.20, .082), (-.065, .092), (.07, .090), (.20, .078))):
        r = L(ANK, TOE, .56) + o * (a * .07); q = n_(*(d + o * a)); n = f'toe{i + 1}'; m.group(n, .012); m.tube(n, [(*r, .0070, .0072), (*(r + q * ln * .5), .0056, .0056), (*(r + q * ln * .98), .0046, .0044)], 0, wide=f); m.claws.append((r + q * ln * .95, q, q + [0, 0, .45], .016, .0040, .0034, 'claw'))
    m.group('web', .008); m.tube('web', [(*L(ANK, TOE, .5), .0030, .0180), (*L(ANK, TOE, .78), .0024, .0235), (*L(ANK, TOE, .90), .0018, .0230)], 0, wide=f)      # webbed, as pterosaur footprints show


if __name__ == '__main__':
    P = np.vstack([ARM, ARM[-1:]]); print('half span', ARM[-1, 1].round(3), 'chords', np.linalg.norm(BACK - ARM[1:7], axis=1).round(2)); V, F, U, W = wing(); a = np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1).sum() / 4; print('wing area, both', round(a * 2, 2), 'm2; aspect', round((2 * ARM[-1, 1]) ** 2 / (a * 2 + .1), 1), 'triangles, both', len(F) * 2)
