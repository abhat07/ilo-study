"""Polacanthus neck, trunk, tail and legs. World: x forward (0 = hip joint), y left, z up. Tables are in metres at life size; everything is sculpted K times larger, so the shared mesh and scale sizes suit it, and LIFE brings the finished file back down.
Scale from the holotype NHMUK PV R175: thigh bone 0.555 m, hip shield 1.08 m across and 0.90 m long, about 5 m in all. Outline from the skeletal drawings by Nopcsa (1905) and Eotyrannu5, widths and the front half from mounted Gastonia skeletons, as the neck, front legs and head are missing from the holotype."""
import numpy as np
from quad import spine, leg_loft, add_toes, claws, BODY, LEGROT
from sdf import smooth_section
from bits import _interp

K = 1.4
LIFE = 1 / K

# world x, top, bottom, half-width
SP = np.array([
 [2.20, .680, .545, .070], [2.10, .728, .520, .108], [1.98, .782, .496, .146], [1.86, .838, .476, .186], [1.74, .898, .455, .238], [1.62, .960, .428, .305], [1.50, 1.008, .402, .375], [1.36, 1.050, .380, .440], [1.20, 1.085, .364, .495],
 [1.02, 1.115, .354, .540], [.82, 1.142, .348, .574], [.62, 1.160, .350, .594], [.42, 1.170, .362, .600], [.22, 1.168, .390, .590], [.02, 1.150, .435, .560], [-.16, 1.112, .488, .505], [-.32, 1.052, .535, .420],
 [-.48, .980, .568, .325], [-.64, .915, .586, .252], [-.82, .858, .590, .203], [-1.0, .812, .584, .170], [-1.2, .770, .572, .143], [-1.4, .732, .558, .120], [-1.6, .698, .545, .101], [-1.8, .666, .532, .084],
 [-2.0, .637, .520, .068], [-2.2, .609, .508, .052], [-2.38, .586, .502, .036], [-2.50, .568, .503, .022], [-2.56, .555, .510, .010]])
SEC = {   # by distance back from the front of the neck
 -2.20: [(.42, .95), (.80, .80), (1.0, .52), (.90, .24), (.52, .05)],
 -1.80: [(.42, .955), (.80, .80), (1.0, .52), (.93, .25), (.54, .045)],
 -1.30: [(.38, .955), (.72, .81), (.98, .53), (.94, .27), (.55, .04)],
 -.60: [(.39, .958), (.73, .825), (.99, .55), (.95, .29), (.57, .04)],
 .10: [(.40, .958), (.75, .825), (1.0, .56), (.92, .29), (.52, .045)],
 .60: [(.42, .960), (.82, .82), (1.0, .55), (.84, .25), (.42, .05)],
 1.40: [(.42, .950), (.80, .79), (1.0, .50), (.84, .22), (.40, .05)],
 2.56: [(.45, .92), (.86, .74), (1.0, .50), (.86, .26), (.45, .08)]}

_X = np.linspace(-2.56, 2.20, 239)
_O = np.stack([smooth_section([(0, t)] + [(a * w, b + q * (t - b)) for a, q in _interp(SEC, -x)] + [(0, b)], 200) for x, t, b, w in np.c_[_X, [np.interp(_X, SP[::-1, 0], SP[::-1, k]) for k in (1, 2, 3)][0], np.interp(_X, SP[::-1, 0], SP[::-1, 2]), np.interp(_X, SP[::-1, 0], SP[::-1, 3])]])
_S = np.concatenate([np.zeros((len(_X), 1)), np.cumsum(np.hypot(*np.moveaxis(np.diff(_O, axis=1), 2, 0)), 1)], 1)


def skin_at(x, s):
    """Point (y, z) and outward direction on the trunk, s metres round the side from the middle of the back."""
    i = int(np.clip(np.round((x - _X[0]) / (_X[1] - _X[0])), 0, len(_X) - 1)); f = lambda q: np.array([np.interp(q, _S[i], _O[i, :, k]) for k in (0, 1)]); p, d = f(s), f(s + .004) - f(max(s - .004, 0)); d /= np.hypot(*d); return p, np.array([-d[1], d[0]]) * (1 if -d[1] >= 0 or s < .01 else -1)


def around(x, y, z):
    """Metres round the side from the middle of the back, for points on or near the skin (life size)."""
    i = np.clip(np.round((x - _X[0]) / (_X[1] - _X[0])).astype(int), 0, len(_X) - 1); out = np.empty(len(x))
    for a in range(0, len(x), 50000):
        j = i[a:a + 50000]; d = (_O[j, :, 0] - y[a:a + 50000, None]) ** 2 + (_O[j, :, 1] - z[a:a + 50000, None]) ** 2; out[a:a + 50000] = np.take_along_axis(_S[j], d.argmin(1)[:, None], 1)[:, 0]
    return out


# ---------- armour. Every piece: x, metres round the side, height, half-length, half-thickness, degrees it leans out from upright (None: straight out of the skin), degrees it leans back
SPINES = [(2.03, .072, .090, .040, .020, 26, 12), (1.86, .098, .165, .058, .027, 27, 16), (1.66, .140, .225, .074, .033, 29, 10), (1.445, .185, .350, .100, .044, 29, 13), (1.19, .222, .385, .108, .047, 30, 9), (.945, .238, .290, .094, .042, 28, 17), (.745, .242, .185, .072, .034, 27, 13)]
SIDE = [(1.77, .295, .075, .062, .026, None, 24), (1.585, .415, .130, .084, .030, None, 26), (1.385, .515, .150, .092, .032, None, 28), (1.165, .590, .120, .080, .030, None, 30), (.965, .635, .105, .076, .028, None, 26), (.77, .660, .080, .064, .026, None, 30)]
LOW = [(1.60, .272, .034, .060, .034, None, 20), (1.415, .350, .042, .070, .040, None, 24), (1.20, .400, .036, .062, .042, None, 16), (1.03, .425, .042, .070, .038, None, 26), (.85, .450, .030, .056, .040, None, 14)]
_t = np.linspace(0, 1, 22); _r = np.random.default_rng(5); _j, _q, _l = _r.uniform(.84, 1.14, 22), _r.uniform(-.018, .018, 22), _r.uniform(-9, 9, 22)
_x = -.43 - 1.97 * _t ** .88 + _q * (1 - _t)
TAIL = [(x, np.interp(x, SP[::-1, 0], SP[::-1, 3]) * (.66 - .12 * t), (.190 * (1 - t) ** 1.15 + .014) * j, .084 * (1 - t) ** .9 + .013, .024 * (1 - t) + .007, 42, 26 + l) for x, t, j, l in zip(_x, _t, _j, _l)]        # 22 pairs, as Nopcsa counted
PIECES = [np.array([(*p[:5], -1 if p[5] is None else p[5], p[6]) for p in g], float) for g in (SPINES, SIDE, LOW, TAIL)]
ALL = np.vstack(PIECES); KIND = np.repeat([0, 1, 2, 3], [len(p) for p in PIECES])


def _axis(p):
    x, s, h, a, b, out, back = p; (y, z), n = skin_at(x, s); n = n if out < 0 else np.array([np.sin(np.radians(out)), np.cos(np.radians(out))]); c = np.radians(back); return np.array([x, y, z]), np.array([-np.sin(c), n[0] * np.cos(c), n[1] * np.cos(c)])


AX = [_axis(p) for p in ALL]; ROOT, DIR = (np.array([a[k] for a in AX]) for k in (0, 1))         # life size, left side


def on_piece(A):
    """Which piece of armour each point belongs to, how far up it lies (0 root .. 1 tip) and its distance from the piece's axis as a share of the half-length there. A: life size, folded to +y."""
    best, who, up = np.full(len(A), 9.), np.zeros(len(A), int), np.zeros(len(A))
    for i, (o, d, p) in enumerate(zip(ROOT, DIR, ALL)):
        k = np.where(np.linalg.norm(A - o, axis=1) < p[2] * 1.2 + p[3] * 1.6)[0]; q = (A[k] - o) @ d; r = np.linalg.norm(A[k] - o - np.clip(q, 0, p[2])[:, None] * d, axis=1) / (p[3] * _taper(np.clip(q / p[2], 0, 1), KIND[i]) + .004); j = r < best[k]; best[k[j]] = r[j]; who[k[j]] = i; up[k[j]] = q[j] / p[2]
    return who, up, best


def _taper(t, kind): return (1 - .97 * t ** 1.6) ** .75 * (1 - .30 * np.sin(np.pi * np.clip(t, 0, 1)) * (kind in (0, 3)))


def shield(A):
    """Metres inside the edge of the hip shield (+ inside), life size. Rounded at every corner and bowed in front; as wide and as long as the fossil."""
    x, y, z = A.T; s = around(x, y, z); r = .27; a, b = s - .54, np.maximum(x - .59 + .08 * (s / .54) ** 2, -.31 - x); q = np.hypot(np.maximum(a + r, 0), np.maximum(b + r, 0)) + np.minimum(np.maximum(a + r, b + r), 0) - r; return -q


def bosses():
    """Centres (x, metres round the side) of the low keeled lumps on the shield: four rows a side."""
    return [(x0 + .165 * i, s) for s, x0, n in ((.085, -.20, 5), (.215, -.235, 5), (.345, -.20, 5), (.455, -.13, 4)) for i in range(n)]


def add_armour(m):
    m.group('spike', .030 * K)
    for o, d, p, k in zip(ROOT, DIR, ALL, KIND):
        t = np.linspace(0, 1, 10); f = _taper(t, k); P = np.c_[o + d * (t * p[2])[:, None], p[3] * f, p[4] * f ** (.8 if k != 2 else 1)]; P = np.vstack([np.r_[o - d * .035, p[3] * .96, p[4] * .96], P]); m.tube('spike', P * K, 0, wide=(1, 0, .0), n=50)


def add_trunk(m, h=.008):
    m.group('body', .055 * K); m.vol('body', spine(SP * K, {k * K: v for k, v in SEC.items()}, h), rot=BODY); U, O = (0, 0, 1), (0, 1, 0)
    T = lambda pts, k, w, n=60: m.tube('body', np.array(pts) * K, k * K, wide=w, n=n)
    # neck: upper strap, side strap, throat, dying away inside the loft
    T([[2.14, .040, .660, .040, .026], [2.00, .070, .702, .060, .040], [1.84, .110, .745, .072, .050], [1.64, .180, .790, .080, .052], [1.44, .260, .840, .050, .035]], .07, U); T([[2.14, .045, .600, .040, .026], [1.98, .075, .580, .052, .036], [1.80, .120, .565, .064, .042], [1.60, .200, .555, .050, .030]], .06, U)
    # breastbone and chest between the arms
    T([[1.72, 0, .530, .055, .03], [1.58, .07, .480, .11, .045], [1.40, .11, .432, .13, .045], [1.18, .11, .400, .09, .03]], .09, O)
    # hip bone standing out over the thigh, then tail muscle
    T([[.62, .45, .960, .06, .025], [.38, .490, .950, .09, .034], [.10, .472, .930, .10, .036], [-.14, .392, .895, .08, .032], [-.34, .29, .85, .04, .025]], .14, U); T([[-.12, .27, .80, .11, .075], [-.40, .195, .775, .115, .070], [-.75, .130, .725, .080, .050], [-1.15, .080, .675, .050, .030], [-1.6, .035, .620, .025, .015]], .08, U)
    # the back's own ridge, very low
    T([[1.8, 0, .840, .05, .03], [1.2, 0, 1.040, .08, .04], [.6, 0, 1.112, .09, .035], [0, 0, 1.100, .09, .035], [-.6, 0, .880, .06, .03], [-1.4, 0, .700, .03, .02]], .10, O)


HIND = np.array([
 [1.00, -.10, .14, .00, .36], [.88, -.17, .23, .00, .47], [.76, -.205, .280, .00, .545], [.65, -.195, .302, .06, .588], [.55, -.150, .305, .125, .602], [.46, -.095, .290, .180, .592], [.39, -.055, .258, .212, .565],
 [.32, -.040, .212, .240, .528], [.26, -.043, .168, .256, .500], [.20, -.056, .140, .262, .488], [.155, -.068, .134, .256, .492], [.11, -.076, .146, .238, .507], [.07, -.078, .160, .232, .511], [.045, -.070, .166, .236, .507]])
FORE = np.array([
 [.92, 1.08, 1.34, .00, .38], [.80, 1.05, 1.44, .00, .480], [.69, 1.045, 1.500, .05, .545], [.59, 1.038, 1.500, .13, .578], [.50, 1.032, 1.462, .195, .592], [.42, 1.034, 1.400, .238, .590], [.34, 1.055, 1.350, .260, .565],
 [.27, 1.090, 1.326, .270, .536], [.21, 1.114, 1.316, .272, .514], [.155, 1.126, 1.318, .268, .503], [.11, 1.130, 1.332, .262, .505], [.07, 1.138, 1.346, .260, .503], [.045, 1.146, 1.350, .264, .498]])
HTOES = (('htoe1', .080, .300, -24, .092, .036, .060, .050), ('htoe2', .100, .347, -7, .112, .040, .064, .058), ('htoe3', .100, .400, 8, .112, .040, .064, .058), ('htoe4', .078, .446, 26, .092, .036, .060, .050))
FTOES = (('fin1', 1.262, .326, -30, .072, .030, .052, .042), ('fin2', 1.282, .361, -10, .085, .033, .056, .046), ('fin3', 1.282, .403, 8, .083, .033, .056, .046), ('fin4', 1.262, .441, 30, .068, .029, .050, .036), ('fin5', 1.232, .458, 62, .044, .025, .044, 0))
_big = lambda T: [(n, x * K, y * K, a, *(v * K for v in r)) for n, x, y, a, *r in T]


def add_hind(m):
    F, O = (1, 0, 0), (0, 1, 0); m.group('hind', .060 * K); m.vol('hind', leg_loft(HIND * K, .008, .52), rot=LEGROT); T = lambda pts, k, w: m.tube('hind', np.array(pts) * K, k * K, wide=w)
    T([(.10, .36, .96, .06, .03), (.19, .46, .82, .085, .05), (.225, .485, .68, .080, .055), (.225, .465, .56, .055, .045), (.205, .43, .47, .03, .03)], .045, F)                  # front of thigh
    T([(.00, .40, .95, .08, .03), (.02, .500, .80, .120, .050), (.06, .520, .66, .110, .055), (.12, .505, .54, .065, .045), (.15, .475, .45, .03, .025)], .05, F)                   # outer sheet
    T([(-.19, .30, .86, .05, .04), (-.16, .39, .74, .080, .055), (-.10, .43, .62, .078, .055), (-.02, .43, .50, .055, .045), (.03, .41, .42, .03, .03)], .045, F)                   # hamstring
    T([(.00, .30, .70, .07, .05), (-.16, .285, .74, .10, .06), (-.36, .215, .74, .085, .055), (-.62, .135, .71, .05, .035), (-.9, .07, .67, .025, .018)], .06, (0, 0, 1))           # thigh to tail
    T([(.045, .425, .42, .036, .036), (.010, .425, .345, .056, .052), (-.008, .405, .275, .040, .038), (-.030, .385, .20, .022, .022)], .03, F); T([(.200, .425, .40, .032, .032), (.160, .425, .33, .036, .032), (.105, .405, .25, .026, .024), (.060, .390, .185, .016, .016)], .026, F)      # calf, outer shin
    T([(.262, .400, .485, .036, .042), (.275, .400, .435, .034, .038), (.250, .400, .385, .022, .028)], .03, O); T([(.030, .272, .165, .032, .024), (.030, .472, .165, .032, .024)], .05, F)                                                                                        # knee cap, ankle knobs
    T([(-.035, .372, .058, .055, .042), (.015, .372, .045, .095, .040), (.070, .372, .042, .100, .037), (.110, .372, .042, .080, .036)], .03, O); add_toes(m, _big(HTOES), .022 * K)                                                                                                  # heel pad and sole


def add_fore(m):
    F, O = (1, 0, 0), (0, 1, 0); m.group('fore', .065 * K); m.vol('fore', leg_loft(FORE * K, .008, .50), rot=LEGROT); T = lambda pts, k, w: m.tube('fore', np.array(pts) * K, k * K, wide=w)
    T([(1.06, .38, .94, .055, .022), (1.16, .45, .84, .08, .032), (1.28, .490, .74, .085, .038), (1.37, .505, .65, .065, .035), (1.40, .495, .57, .035, .025)], .06, F)           # shoulder blade under muscle
    T([(1.43, .42, .68, .050, .038), (1.425, .49, .59, .078, .052), (1.38, .515, .50, .066, .046), (1.31, .505, .42, .040, .034), (1.27, .48, .36, .025, .022)], .055, F)         # deltoid and biceps
    T([(1.10, .42, .70, .060, .036), (1.105, .50, .60, .088, .054), (1.105, .520, .50, .076, .050), (1.095, .500, .41, .050, .040), (1.085, .46, .35, .030, .030)], .04, F)       # triceps to the elbow
    T([(1.070, .455, .385, .030, .030), (1.075, .450, .345, .029, .029), (1.105, .435, .29, .018, .020)], .025, O); T([(1.310, .475, .360, .035, .035), (1.295, .465, .300, .038, .032), (1.275, .430, .22, .026, .022)], .025, F)                          # elbow point, forearm front
    T([(1.110, .465, .32, .028, .028), (1.130, .450, .26, .031, .026), (1.145, .420, .19, .020, .018)], .025, F); T([(1.225, .292, .140, .029, .020), (1.225, .478, .140, .029, .020)], .05, F)                                                                 # forearm back, wrist knobs
    T([(1.175, .384, .050, .048, .036), (1.215, .384, .040, .078, .033), (1.265, .384, .039, .074, .032)], .03, O); add_toes(m, _big(FTOES), .020 * K)                                                                                                          # palm pad
