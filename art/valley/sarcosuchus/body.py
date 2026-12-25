"""Sarcosuchus imperator neck, trunk, tail and half-upright legs. World: x forward (0 = hip joint), y left, z up. Tables are in metres as in the skeletal drawing by LiterallyMiguel (CC0, scaled to MNHN GDF 662), which comes to 9.7 m; everything is sculpted K times that size, and LIFE brings the finished file to 9.45 m (O'Brien and others 2019: about 9 m, 9.5 at most).
The legs are held half upright, as living crocodiles walk on land; the drawing's swimming pose is not used."""
import numpy as np
from sdf import smooth_section
from quad import spine, add_toes, BODY
from bits import _interp

K = .73
LIFE = 9.45 / (9.69 * K)
X = lambda px: (965 - np.asarray(px, float)) / 190
_sag = lambda a: 3 * a ** 2 - 2 * a ** 3
SINK = lambda x: -.40 * _sag(np.clip((-.45 - np.asarray(x, float)) / 4.5, 0, 1) ** .75)          # the tail sags from the hips, then runs level a hand's width off the ground
Z = lambda px, x: 1.20 - (np.asarray(px, float) - 412) / 190 + SINK(x)
# drawing: along, top of the back, underside, half-width
_D = np.array([(338, 432, 500, 62), (372, 422, 512, 80), (405, 419, 522, 85), (440, 418, 533, 85), (470, 417, 542, 86), (500, 416, 551, 88), (540, 414, 562, 94), (580, 412, 572, 98), (620, 412, 578, 102), (700, 412, 579, 106), (780, 414, 573, 104), (860, 416, 561, 95), (920, 418, 549, 85), (965, 419, 541, 77),
               (1030, 422, 537, 69), (1100, 425, 537, 67), (1200, 430, 539, 63), (1265, 435, 540, 55), (1330, 440, 541, 46), (1400, 446, 542, 37), (1500, 454, 542, 29), (1600, 465, 541, 22), (1700, 480, 538, 16), (1800, 500, 533, 10.5), (1860, 512, 531, 6.5), (1895, 520, 529, 3.4), (1906, 523, 528, 1.6)])
SP = np.c_[X(_D[:, 0]), Z(_D[:, 1], X(_D[:, 0])), Z(_D[:, 2], X(_D[:, 0])), _D[:, 3] / 190]
SEC = {-3.4: [(.50, .96), (.86, .80), (1., .50), (.88, .20), (.50, .03)], -2.4: [(.52, .97), (.84, .84), (1., .52), (.90, .19), (.52, .025)], -1.2: [(.52, .97), (.86, .82), (1., .48), (.90, .17), (.54, .02)], 0.: [(.52, .97), (.84, .83), (1., .52), (.86, .20), (.46, .03)],
       1.4: [(.50, .97), (.82, .84), (1., .56), (.84, .24), (.42, .04)], 2.6: [(.50, .955), (.80, .80), (1., .52), (.86, .24), (.44, .05)], 5.: [(.50, .93), (.86, .75), (1., .50), (.86, .25), (.48, .07)]}
# armour: half-width of the band, measured round the side
_A = np.array([(362, 12), (380, 23), (440, 37), (500, 53), (560, 68), (620, 80), (700, 86), (780, 79), (860, 67), (935, 56), (1030, 47), (1130, 40), (1200, 33), (1262, 25), (1285, 12)])
ROWS = np.r_[366, 382, 398, 415, 433, np.linspace(456, 945, 20), np.linspace(971, 1268, 12)]     # the gaps between the rows of plates: 4 small neck rows, then one pair for every joint of the back


def band(x): return np.interp(965 - 190 * np.asarray(x), _A[:, 0], _A[:, 1]) / 190


def row(x):
    """Which row of plates (whole number at each gap, counted from the head)."""
    p = 965 - 190 * np.asarray(x); i = np.interp(p, ROWS, np.arange(len(ROWS))); return np.where(p < ROWS[0], (p - ROWS[0]) / 16, np.where(p > ROWS[-1], len(ROWS) - 1 + (p - ROWS[-1]) / 27, i))


_X = np.linspace(SP[-1, 0], SP[0, 0], 480)
_T = [np.interp(_X, SP[::-1, 0], SP[::-1, k]) for k in (1, 2, 3)]
_O = np.stack([smooth_section([(0, t)] + [(a * w, b + q * (t - b)) for a, q in _interp(SEC, -x)] + [(0, b)], 160) for x, t, b, w in np.c_[_X, _T[0], _T[1], _T[2]]])
_S = np.concatenate([np.zeros((len(_X), 1)), np.cumsum(np.hypot(*np.moveaxis(np.diff(_O, axis=1), 2, 0)), 1)], 1)


def around(x, y, z):
    """Metres round the side from the middle of the back, for points on or near the skin (drawing size)."""
    i = np.clip(np.round((x - _X[0]) / (_X[1] - _X[0])).astype(int), 0, len(_X) - 1); out = np.empty(len(x))
    for a in range(0, len(x), 50000):
        j = i[a:a + 50000]; d = (_O[j, :, 0] - y[a:a + 50000, None]) ** 2 + (_O[j, :, 1] - z[a:a + 50000, None]) ** 2; out[a:a + 50000] = np.take_along_axis(_S[j], d.argmin(1)[:, None], 1)[:, 0]
    return out


def skin_at(x, s):
    i = int(np.clip(np.round((x - _X[0]) / (_X[1] - _X[0])), 0, len(_X) - 1)); return np.array([np.interp(s, _S[i], _O[i, :, k]) for k in (0, 1)])


def along(L):
    """For points at drawing size: height across the body, 0 belly .. 1 back."""
    t, b = (np.interp(L[:, 0], SP[::-1, 0], SP[::-1, k]) for k in (1, 2)); return np.clip((L[:, 2] - b) / (t - b + 1e-6), -.1, 1.1)


def add_trunk(m, h=.008):
    m.group('body', .07 * K); m.vol('body', spine(SP * K, {k * K: v for k, v in SEC.items()}, h), rot=BODY); U, O = (0, 0, 1), (0, 1, 0)
    T = lambda pts, k, w, n=60: m.tube('body', np.array(pts) * K, k * K, wide=w, n=n)
    T([[2.60, .30, .74, .17, .07], [2.30, .36, .73, .20, .08], [1.9, .40, .70, .20, .08], [1.4, .42, .70, .20, .08], [.9, .39, .74, .16, .07], [.5, .33, .80, .10, .05]], .16, U)               # ribs
    T([[3.10, .26, .84, .14, .08], [2.90, .30, .80, .17, .10], [2.65, .33, .78, .17, .09], [2.42, .33, .78, .13, .06]], .14, U)                                                              # thick neck running into the shoulder
    T([[.34, .22, .92, .10, .06], [.05, .26, .90, .15, .08], [-.35, .22, .84, .18, .10], [-.90, .19, .78, .17, .10], [-1.6, .14, .65, .13, .08], [-2.4, .08, .50, .08, .04]], .12, U)        # muscle from the thigh along the side of the tail


# crest: pairs of upright scutes that close up into one row. x, out from the middle, height, half-length, half-thickness at the foot, lean back (degrees)
def _crest():
    P = []; px = 1284.
    while px < 1470: t = (px - 1284) / 190; P.append((px, .118 - .080 * t, .060 + .062 * min(1, t * 1.3), .078, .023)); px += 24.5
    while px < 1888: t = (px - 1470) / 418; P.append((px, 0, .130 * (1 - t) ** .8 + .018, .076 * (1 - t) ** .7 + .012, .023 - .013 * t)); px += 24 - 13 * t
    return P
CREST = _crest()


def add_crest(m):
    m.group('crest', .022 * K)
    for px, y, h, a, b in CREST:
        x = float(X(px)); z = skin_at(x, y)[1] if y else np.interp(x, SP[::-1, 0], SP[::-1, 1]); t = np.array([-.45, 0, .22, .45, .68, .86, 1.])
        m.tube('crest', [(x * K - K * (h * .62 * max(q, 0) ** 1.5), y * K * (1 + .10 * q), K * (z + h * q), K * a * (1 - .90 * max(q, 0) ** 1.35), K * max(b * (1 - .62 * max(q, 0)), .0085)) for q in t], 0, wide=(1, 0, 0), n=40)


HIP, KNEE, ANK = np.array([0, .25, .86]), np.array([.35, .71, .62]), np.array([.10, .75, .135])
SHO, ELB, WRI = np.array([2.42, .36, .74]), np.array([2.12, .74, .53]), np.array([2.31, .77, .125])
HTOES = (('htoe1', .325, .728, -4, .165, .036, .078, -.080), ('htoe2', .365, .778, 6, .230, .037, .082, -.086), ('htoe3', .365, .832, 17, .250, .037, .082, -.080), ('htoe4', .325, .880, 31, .230, .032, .076, 0))
FTOES = (('fin1', 2.435, .722, -14, .110, .029, .064, -.058), ('fin2', 2.462, .760, -2, .150, .030, .066, -.062), ('fin3', 2.466, .802, 11, .165, .030, .066, -.058), ('fin4', 2.448, .843, 27, .150, .026, .062, 0), ('fin5', 2.405, .868, 50, .115, .024, .056, 0))
_big = lambda T: [(n, x * K, y * K, a, *(v * K for v in r)) for n, x, y, a, *r in T]


def limb(m, g, a, b, rows, k, w, q=1.):
    """A fleshy tube along one bone: share of the way from a to b, sideways shift, and its two radii (both times q)."""
    m.tube(g, [(*((a + (b - a) * t + np.array(d) * q) * K), r * q * K, s * q * K) for t, d, r, s in rows], k * K, wide=w, n=50)


def foot(m, g, a, ang, L, w, h, T):
    """Heel, sole, the bones of the foot, and the webs between the toes."""
    f = np.array([np.cos(np.radians(ang)), np.sin(np.radians(ang)), 0]); s = np.array([-f[1], f[0], 0]); z = a[2]; t = lambda P, k, wd=s: m.tube(g, np.array(P) * K, k * K, wide=wd)
    t([(*(a - f * .22 * L + [0, 0, .046 - z]), w * .62, .044), (*(a + f * .12 * L + [0, 0, .062 - z]), w * .80, h), (*(a + f * .60 * L + [0, 0, .054 - z]), w, h * .82), (*(a + f * L + [0, 0, .040 - z]), w * 1.04, .037)], .035)
    for i in (-1.5, -.5, .5, 1.5): t([(*(a + f * .12 * L + s * i * w * .32 + [0, 0, -.020]), .016, .018), (*(a + f * .60 * L + s * i * w * .46 + [0, 0, .078 - z]), .016, .019), (*(a + f * L + s * i * w * .56 + [0, 0, .052 - z]), .018, .021)], .020)
    for p, q in zip(T[:-1], T[1:]):
        e = lambda r, k: np.array([r[1] + np.cos(np.radians(r[3])) * r[4] * k, r[2] + np.sin(np.radians(r[3])) * r[4] * k, .030]); P = [(*((e(p, k) + e(q, k)) / 2 + [0, 0, .010 * (1 - k)]), np.linalg.norm(e(p, k) - e(q, k)) * .55, .016 - .006 * k) for k in (-.1, .15, .36)]; d = e(q, .2) - e(p, .2); t(P, .010, tuple(d / np.linalg.norm(d)))


def add_hind(m):
    F = (1, 0, 0); m.group('hind', .07 * K); L = lambda a, b, r, k, w, q=.79: limb(m, 'hind', a, b, r, k, w, q)
    L(HIP, KNEE, [(-.10, (0, 0, .02), .29, .235), (.18, (-.01, 0, .01), .285, .225), (.48, (-.01, 0, .01), .245, .200), (.78, (0, 0, .01), .180, .162), (1.0, (0, 0, 0), .136, .134)], 0, F)          # thigh
    L(HIP, KNEE, [(-.05, (-.24, 0, -.04), .15, .13), (.35, (-.17, 0, -.07), .135, .120), (.80, (-.10, .01, -.07), .070, .07)], .07, F)                                                     # muscle from the tail to the back of the thigh
    L(KNEE, ANK, [(-.02, (0, 0, 0), .110, .108), (.14, (-.025, 0, 0), .140, .130), (.36, (-.045, .005, 0), .138, .126), (.64, (-.025, 0, 0), .102, .098), (.88, (0, 0, 0), .084, .088), (1.05, (0, 0, 0), .086, .096)], .07, F)
    L(KNEE, ANK, [(-.02, (.085, .02, .02), .046, .056), (.10, (.080, .01, 0), .042, .048), (.24, (.055, 0, 0), .028, .034)], .03, F)
    foot(m, 'hind', ANK, 12, .270, .098, .058, HTOES); add_toes(m, _big(HTOES), .016 * K)


def add_fore(m):
    F = (1, 0, 0); m.group('fore', .07 * K); L = lambda a, b, r, k, w, q=.75: limb(m, 'fore', a, b, r, k, w, q)
    m.tube('fore', np.array([(2.22, .30, 1.02, .08, .03), (2.30, .37, .94, .11, .045), (2.40, .405, .84, .135, .060), (2.45, .39, .72, .135, .070), (2.45, .34, .60, .11, .060)]) * K, .08 * K, wide=F)        # shoulder blade under its muscle
    L(SHO, ELB, [(-.14, (0, 0, .02), .225, .190), (.14, (0, 0, .01), .222, .188), (.45, (.01, 0, 0), .186, .166), (.76, (.01, 0, 0), .146, .138), (1.0, (0, 0, 0), .128, .122)], 0, F)
    L(SHO, ELB, [(.05, (.12, 0, -.05), .10, .09), (.45, (.11, 0, -.04), .085, .075), (.85, (.06, 0, -.02), .045, .05)], .05, F)
    L(ELB, WRI, [(-.10, (-.045, 0, .02), .062, .072), (.02, (-.01, 0, 0), .122, .118), (.20, (0, 0, 0), .132, .120), (.50, (0, 0, 0), .108, .100), (.80, (0, 0, 0), .084, .086), (1.05, (0, 0, 0), .080, .090)], .03, F)
    foot(m, 'fore', WRI, 8, .155, .082, .048, FTOES); add_toes(m, _big(FTOES), .013 * K)


def limb_side(A, bones):
    """For points (left side): share of the way along each of two bones, and which side of the bend a point is on (+ outside, - inside)."""
    a, b, c = bones; f = np.cross(b - a, c - b); f /= np.linalg.norm(f); out = []
    for p, q in ((a, b), (b, c)):
        d = q - p; L = np.linalg.norm(d); w = np.cross(d / L, f); t = (A - p) @ d / L ** 2; o = A - p - np.clip(t, 0, 1)[:, None] * d; out.append((t, np.linalg.norm(o, axis=1), o @ w))
    (t1, d1, s1), (t2, d2, s2) = out; d = (b - a) / np.linalg.norm(b - a); return t1, t2, np.where(d1 < d2, s1, s2) * np.sign(np.cross(d, f) @ (b - (a + c) / 2))
