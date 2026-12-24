"""Rhamphorhynchus muensteri, a grown adult gliding level with its wings spread. A long-tailed pterosaur: a flying reptile, not a dinosaur and not a bird. World: x forward (0 = just behind the shoulders), y left, z up; the body is 1 m up, clear of the pipeline's floor.
BUILT AT THREE TIMES LIFE SIZE, which makes it as wide as the Pteranodon, so cells, fuzz and cameras work as they do there; rig.py shrinks it once, by LIFE. Life size: 1.8 m of wing bone, the largest known (Hone and McDavid 2025).
Wing and leg bones keep the shares of TMP 2008.41.001 (Hone and others 2015); body, neck and tail follow McDavid's skeletal of the largest specimen; the wing's depth is measured on YPM 1778 (docs/valley-refs/rhamphorhynchus)."""
import numpy as np
from quad import spine, BODY
from skin import smoothstep as S

LIFE = 1 / 3
n_ = lambda *v: np.array(v, float) / np.linalg.norm(v)
SP = np.array([(.36, 1.120, .975, .062), (.30, 1.140, .925, .086), (.20, 1.150, .885, .107), (.08, 1.146, .872, .113), (-.06, 1.130, .890, .104), (-.18, 1.106, .920, .088), (-.30, 1.080, .945, .070), (-.42, 1.050, .972, .045), (-.56, 1.028, .990, .024), (-.72, 1.010, 1.002, .004)])
SEC = {-.36: [(.40, .96), (.76, .82), (1.0, .56), (.86, .26), (.42, .05)], .05: [(.44, .965), (.80, .84), (1.0, .60), (.84, .27), (.34, .045)], .55: [(.42, .96), (.76, .82), (1.0, .54), (.80, .22), (.38, .04)]}
# wing bones: shoulder, elbow, wrist, knuckle, then the four long bones of the wing finger, which is over two thirds of the wing
SHO = np.array([.185, .105, 1.075]); _b = [(.180, (-.25, .965, .05)), (.338, (.44, .895, .03)), (.104, (.18, .98, .0)), (.524, (-.06, .995, .01)), (.535, (-.22, .972, .02)), (.507, (-.40, .915, .035)), (.513, (-.56, .83, .05))]
ARM = [SHO]
for L, d in _b: ARM.append(ARM[-1] + L * n_(*d))
ARM = np.array(ARM); ELB, WRI, KNU = ARM[1:4]
HIP = np.array([-.30, .050, 1.000]); KNEE = HIP + .141 * n_(-.65, .75, .10); ANK = KNEE + .207 * n_(-.93, .36, -.08); TOE = ANK + .215 * n_(-.97, .20, -.06)
RAD = [.016, .015, .014, .0195, .0150, .0108, .0070, .0026]      # radius of the bone at each point of ARM, inside the sheet
BACK = np.array([ELB + [-.560, .115, .0], WRI + [-.574, .045, .0], KNU + [-.545, .055, 0], ARM[4] + [-.424, .020, .0], ARM[5] + [-.255, .015, 0], ARM[6] + [-.115, .015, 0]])      # the sheet's back edge, level with each joint; it ends on the shin, just above the ankle
NECKF, PTER = np.array([.330, .060, 1.075]), WRI + [.045, -.165, .006]      # the small front sheet runs from the neck to the pteroid, a rod of bone at the wrist
TAIL = [(-.42, 1.012), (-.62, 1.008), (-.86, 1.003), (-1.12, .997), (-1.40, .990), (-1.70, .982)]; TIP = (-2.03, .974)      # joints down the tail, which stiff rods of bone held straight


def _poly(P, k): i = int(min(max(np.floor(k), 0), len(P) - 2)); f = k - i; return P[i] * (1 - f) + P[i + 1] * f


def _bow(P, k):
    """The same points joined by a smooth curve."""
    from scipy.interpolate import PchipInterpolator, CubicSpline
    return CubicSpline(np.arange(len(P)), P)(k)


def _edge(P, k):
    """The same, spaced by true distance, so that uneven joints leave no corner in the back edge."""
    from scipy.interpolate import PchipInterpolator, CubicSpline
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; return CubicSpline(s, P)(PchipInterpolator(np.arange(len(P)), s)(k))


COLS = np.r_[np.linspace(-1, 0, 11)[:-1], np.linspace(0, 1, 9)[:-1], np.linspace(1, 2, 10)[:-1], np.linspace(2, 3, 10)[:-1], np.linspace(3, 4, 9)[:-1], np.linspace(4, 5, 7)[:-1], np.linspace(5, 6, 6)]      # -1 flank and leg, 0 elbow, 1 wrist, 2 knuckle, 3.. finger joints, 6 the tip
ROWS = np.array([0, .10, .3, .6, .9, 1.])


from scipy.interpolate import PchipInterpolator
CAM = PchipInterpolator([.105, .28, .60, 1.0, 1.5, 2.0, 2.4, 2.62], [.004, .017, .025, .024, .019, .011, .004, 0])      # how far the skin bows up between its edges, along the wing


def _side():
    """Edge along the flank and down the leg, hidden just inside both."""
    P = np.array([SHO + [-.045, -.03, -.02], [.02, .088, 1.045], [-.14, .072, 1.030], HIP + [.03, .01, .005], KNEE + [.004, -.004, 0], ANK + [.045, -.012, .002]]); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; return P, s / s[-1]


def wing(fine=1):
    """One wing as a closed thin leaf, bone and skin together (left side). Returns points, faces, (place along, place across, which face) and, for each point, its joint shares by name."""
    cols = np.interp(np.arange(0, len(COLS) - 1 + 1e-9, 1 / fine), np.arange(len(COLS)), COLS); nt = 13 * fine; t0 = np.linspace(0, 1, nt); E, es = _side(); V, U, W = [], [], []
    names = ['arm', 'fore', 'hand', 'wing1', 'wing2', 'wing3', 'wing4']; soft = [.24, .42, .40, .07, .08, .12]      # the palm bone is so short that wrist and knuckle share it
    for face in (1, -1):
        for c in cols:
            if c <= 0: lead = SHO * -c + ELB * (1 + c)
            else: lead = _poly(ARM[1:], c)
            if c > 2: lead = _bow(ARM[3:], c - 2)
            trail = _edge(np.vstack([E[-1], BACK, ARM[7:]]), c + 1); chord = np.linalg.norm(trail - lead) + 1e-6; r = np.interp(c, [-1, 0, 1, 2, 2.06, 3, 4, 5, 6], [.008, *RAD[1:3], .012, *RAD[3:]]) if c < 6 else .0012; cam = CAM(lead[1])
            ld = {names[0]: 1.}; k = 1 + c if c <= 0 else c
            for i, sf in enumerate(soft):      # share of each bone along the front edge
                f = float(S(i - sf, i + sf, c)); 
                if f > 0: ld = {a: b * (1 - f) for a, b in ld.items()}; ld[names[i + 1]] = f
            pair = lambda i: {('back1b' if i == 0 else 'back2b' if i == 1 else 'back3b' if i == 2 else f'back{i + 1}'): float(np.clip(1 - (c - i), 0, 1)), (f'back{i + 2}' if i < 5 else 'wing4'): float(np.clip(c - i, 0, 1))}      # back edge beside bone i (0 forearm)
            near = min(max(int(round(c)), 0), 2); bk = {'back1': 1.} if c < 0 else pair(min(int(c), 5))
            if abs(c - near) < soft[near]:      # across a joint, from one bone's pair to the next
                f = float(S(near - soft[near], near + soft[near], c)); A_, B_ = ({'back1': 1.} if near == 0 else pair(near - 1)), pair(near); bk = {k: A_.get(k, 0) * (1 - f) + B_.get(k, 0) * f for k in {**A_, **B_}}
            for t in t0:
                tt = t ** (1 + .5 * float(S(-.9, 0, c)))
                P = lead * (1 - tt) + trail * tt; s = tt * chord - r; hh = r * (np.sqrt(max(0, 1 - (s / r) ** 2)) if s < r * .5 else .866 * float(S(3.6, .5, s / r))); hh = max(hh, .0016 * (1 - tt) + .0009); hh = 0 if t in (0, 1) else hh; w = {n: v * (1 - tt) for n, v in ld.items()}
                for n, v in bk.items(): w[n] = w.get(n, 0) + v * tt
                if c < 0:      # the inner panel is stretched between the arm, the flank and the leg
                    e = np.array([np.interp(tt, es, E[:, j]) for j in range(3)]); g = -c; g = g ** 1.3; top = SHO + (E[0] - SHO); P0 = lead + (e - (E[0] * (1 - tt) + E[-1] * tt)) * g + ((E[0] - SHO) * (1 - tt)) * g; tr = trail; P = P0 + (tr - lead) * tt
                    th, sh = float(S(es[3] - .05, es[3] + .10, tt)), float(S(es[4] - .06, es[4] + .06, tt)); sd = {'pelvis': 1 - th, 'thigh': th * (1 - sh), 'shin': th * sh}; w = {n: v * (1 - g) for n, v in w.items()}
                    for n, v in sd.items(): w[n] = w.get(n, 0) + v * g
                P = P + [0, 0, cam * np.sin(np.pi * min(1, tt ** .7))]; V.append(P + [0, 0, face * hh]); U.append((c, tt, face)); W.append(w)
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


VANE = [(0, .010), (.12, .020), (.30, .046), (.50, .079), (.70, .108), (.84, .121), (.93, .118), (.985, .100), (1.0, .072)]      # the sail on the tail's end: share of its length, half its height


def vane(fine=1):
    """An upright thin leaf on the tail's last tenth: triangular with rounded corners, as in the largest animals (diamond-shaped in younger ones). Points, faces, (-9 - place along, place across from -1 to 1, which face)."""
    ns, nt = 16 * fine + 1, 12 * fine + 1; V, U = [], []; x0, x1 = -1.825, TIP[0] - .012; K = np.array(VANE); from_ = np.interp
    for face in (1, -1):
        for s in np.linspace(0, 1, ns):
            x = x0 + (x1 - x0) * s; zc = from_(-x, [-TAIL[-1][0], -TIP[0]], [TAIL[-1][1], TIP[1]]); h = from_(s, K[:, 0], K[:, 1])
            for t in np.linspace(-1, 1, nt): e = abs(t); edge = e == 1 or s in (0, 1); V.append((x - .022 * np.sin(np.pi * e) * S(.8, 1, s) * 0 - .030 * (1 - e) ** 2 * S(.80, 1, s), 0 if edge else face * (.0011 + .0035 * (1 - e) ** 2), zc + h * t)); U.append((-9 - s, t, face))
    i = np.arange((ns - 1) * nt).reshape(ns - 1, nt)[:, :-1].ravel(); Q = np.stack([i, i + 1, i + nt, i + nt + 1], 1); F = np.vstack([Q[:, [0, 2, 1]], Q[:, [1, 2, 3]]]); V = np.array(V); n = np.cross(V[F[0, 1]] - V[F[0, 0]], V[F[0, 2]] - V[F[0, 0]])
    if n[1] < 0: F = F[:, ::-1]
    return V, np.vstack([F, F[:, ::-1] + ns * nt]), np.array(U, float)


# joint name, what it hangs from, where: shared by the skeleton and the wing
NECK = [(.300, 1.045), (.395, 1.066), (.480, 1.098), (.555, 1.138)]; HD = (.622, 1.172)


def bones(eye=(.77, .06, 1.17), jaw=(.72, 0, 1.06)):
    J = [('pelvis', None, (HIP[0], 0, HIP[2]))]; add = lambda n, p, q: J.append((n, p, tuple(float(v) for v in q))); p = 'pelvis'
    for i, (x, z) in enumerate(NECK): add(f'neck{i + 1}', p, (x, 0, z)); p = f'neck{i + 1}'
    add('head', p, (HD[0], 0, HD[1])); add('jaw', 'head', jaw); p = 'pelvis'
    for i, (x, z) in enumerate(TAIL): add(f'tail{i + 1}', p, (x, 0, z)); p = f'tail{i + 1}'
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
    m.tube('body', [(.27, .022, .99, .066, .034), (.14, .040, .955, .108, .054), (.0, .034, .958, .102, .046), (-.16, .014, .990, .06, .020)], .11, wide=(1, 0, 0)); m.tube('body', [(.30, .028, 1.070, .044, .018), (.18, .048, 1.088, .054, .030), (.04, .047, 1.092, .052, .028), (-.12, .034, 1.082, .042, .018), (-.28, .018, 1.060, .026, .008)], .13, wide=(1, 0, 0))      # breast and shoulder muscle: they power the wing
    m.tube('body', [(-.08, .020, 1.02, .040, .020), (-.20, .036, 1.016, .058, .038), (-.32, .044, 1.008, .053, .038), (-.43, .024, 1.009, .040, .024)], .12, wide=(1, 0, 0))      # hips
    m.group('neck', .07); N = [(.20, 1.02, .090, .072), *[(x, z + .004, h, w) for (x, z), h, w in zip(NECK, (.092, .078, .072, .070), (.070, .058, .053, .052))], (.625, 1.168, .066, .052), (.675, 1.180, .040, .036)]; m.tube('neck', [(x, 0, z, h, w) for x, z, h, w in N], 0, wide=U, n=160)
    m.group('tail', .07); T = [(-.34, 1.012, .060, .046), (-.46, 1.011, .046, .038), (-.60, 1.009, .0350, .0310), (-.78, 1.0045, .0265, .0240), (-1.0, 1.000, .0205, .0185), (-1.4, .990, .0165, .0150), (-1.75, .9808, .0130, .0112), (-1.92, .9767, .0100, .0085), (TIP[0] + .015, TIP[1] + .0005, .0055, .0050)]; m.tube('tail', [(x, 0, z, h, w) for x, z, h, w in T], 0, wide=U, n=400)


def add_arm(m):
    """Short stout upper arm, two-boned forearm, very short palm bone, three small clawed fingers. The wing finger itself belongs to the sheet."""
    f = (1, 0, 0); a = lambda t, i: ARM[i] * (1 - t) + ARM[i + 1] * t
    m.group('arm', .045); m.tube('arm', [(*(SHO + [.0, -.055, .005]), .062, .044), (*a(.10, 0), .060, .040), (*a(.45, 0), .046, .036), (*a(.8, 0), .036, .031), (*a(1, 0), .034, .028), (*a(.18, 1), .036, .026), (*a(.45, 1), .030, .022), (*a(.8, 1), .0235, .0185), (*a(1, 1), .0265, .0195), (*a(.35, 2), .0235, .0185), (*a(.75, 2), .0235, .0190), (*a(1, 2), .0245, .0200), (*(a(1, 2) + (ARM[4] - ARM[3]) * .035), .013, .011)], 0, wide=f, n=360)
    m.tube('arm', [(*(a(.05, 0) + [.034, 0, .004]), .034, .018), (*(a(.40, 0) + [.040, 0, .002]), .026, .014), (*(a(.62, 0) + [.026, 0, 0]), .009, .007)], .03, wide=f)      # the hatchet-shaped crest on the arm bone that the flight muscle pulls
    m.tube('arm', [(*(WRI + [.014, 0, .003]), .0085, .0075), (*((WRI + PTER) / 2 + [.0085, 0, .0015]), .0070, .0060), (*(PTER + [.003, 0, 0]), .0040, .0035)], .012, wide=f)      # pteroid: the rod that holds the front sheet
    for i, (d, L, off) in enumerate((((.96, .30, -.10), .074, (.010, -.030, -.004)), ((.88, .46, .02), .088, (.014, -.012, .002)), ((.72, .68, .12), .096, (.014, .007, .006)))):
        n, d = f'fin{i + 1}', n_(*d); r = KNU + off; m.group(n, .010); P = [r - d * .015, r + d * L * .35 + [0, .002, .006], r + d * L * .7 + [0, .003, .005], r + d * L]; m.tube(n, [(*p, w, w * .92) for p, w in zip(P, (.0095, .0078, .0080, .0066))], 0, wide=f)
        m.claws.append((P[-1] - d * .006, d + [0, .15, -.1], d * .35 + [0, .9, -.35], .036, .0070, .0046, 'claw'))


def add_leg(m):
    f = (0, 0, 1); m.group('leg', .04); L = lambda p, q, t: p * (1 - t) + q * t
    m.tube('leg', [(*L(HIP, KNEE, -.15), .042, .042), (*L(HIP, KNEE, .2), .042, .040), (*L(HIP, KNEE, .65), .031, .031), (*KNEE, .023, .024), (*L(KNEE, ANK, .20), .025, .024), (*L(KNEE, ANK, .45), .019, .018), (*L(KNEE, ANK, .82), .0125, .0125), (*ANK, .0145, .0150), (*L(ANK, TOE, .15), .0125, .0165), (*L(ANK, TOE, .45), .0095, .0190), (*L(ANK, TOE, .60), .0070, .0195)], 0, wide=f, n=300)
    d = n_(*(TOE - ANK)); o = np.array([-d[1], d[0], 0])
    for i, (a, ln) in enumerate(((-.22, .092), (-.07, .106), (.08, .104), (.24, .088))):
        r = L(ANK, TOE, .52) + o * (a * .07); q = n_(*(d + o * a)); n = f'toe{i + 1}'; m.group(n, .012); m.tube(n, [(*r, .0070, .0074), (*(r + q * ln * .5), .0058, .0058), (*(r + q * ln * .98), .0047, .0045)], 0, wide=f); m.claws.append((r + q * ln * .95, q, q + [0, 0, .45], .019, .0042, .0035, 'claw'))
    m.group('web', .008); m.tube('web', [(*L(ANK, TOE, .5), .0030, .0185), (*L(ANK, TOE, .78), .0024, .0265), (*L(ANK, TOE, .92), .0018, .0265)], 0, wide=f)      # webbed: broad feet that may have paddled


if __name__ == '__main__':
    print('half span', ARM[-1, 1].round(3), 'chords', np.linalg.norm(BACK - ARM[1:7], axis=1).round(2)); V, F, U, W = wing(); a = np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1).sum() / 4; print('wing area, both', round(a * 2, 2), 'm2; aspect', round((2 * ARM[-1, 1]) ** 2 / (a * 2 + .1), 1), 'triangles, both', len(F) * 2, 'vane', len(vane()[1]))
