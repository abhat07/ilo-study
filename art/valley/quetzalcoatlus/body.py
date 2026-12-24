"""Quetzalcoatlus northropi, life size, standing on its feet and knuckles with both wings folded. A pterosaur: a flying reptile, not a dinosaur and not a bird. World: x forward (0 = hip joint), y left, z up, metres."""
import numpy as np

# ---- skeleton (x, z). Bone lengths: Q. lawsoni's (Andres and Langston 2021) times 2.17, the size of the giant's upper arm bone against the smaller one's
HINDJ = dict(top=(0, 1.98), mid=(.24, 1.26), low=(-.03, .10), out=1)
FOREJ = dict(top=(.93, 2.22), mid=(.70, 1.75), low=(1.04, 1.12), out=-1)
HIP = (0, 1.98); HB, FB = (.20, .045), (1.10, .10)
HY, FY = (.13, .21, .21, .21), (.20, .38, .415, .41)      # how far out: hip, knee, ankle, ball; shoulder, elbow, wrist, knuckle
SPX, BLADE = [(.28, 2.14), (.55, 2.24), (.80, 2.32)], (.80, .20, 2.36)
NKX, SKULL = [(1.14, 2.46), (1.50, 2.70), (1.84, 3.01), (2.14, 3.39), (2.40, 3.80), (2.60, 4.16)], (2.74, 4.44)
TLX, END = [(-.12, 2.05), (-.26, 1.94)], (-.42, 1.82)
WING = np.array([(1.06, .50, .16), (.71, .585, 2.72)])      # the folded wing finger: knuckle to tip, up the outside of the arm

# ---- shape
from quad import add_toes, spine, BODY      # noqa: E402
SP = np.array([(1.22, 2.66, 2.32, .13), (1.10, 2.66, 2.20, .185), (.95, 2.61, 2.06, .225), (.78, 2.56, 1.98, .235), (.55, 2.47, 1.92, .215), (.30, 2.35, 1.86, .185), (.08, 2.23, 1.83, .165), (-.10, 2.12, 1.84, .135), (-.22, 2.04, 1.86, .090), (-.32, 1.95, 1.84, .050), (-.42, 1.85, 1.80, .020)])
SEC = {-1.22: [(.60, .92), (.94, .72), (1.0, .46), (.62, .12)], -.78: [(.50, .95), (.90, .78), (1.0, .50), (.55, .08)], 0: [(.52, .95), (.92, .76), (1.0, .48), (.62, .10)], .42: [(.60, .92), (.94, .72), (1.0, .46), (.62, .12)]}
NECK = [(.95, 2.36, .23, .17), *[(x, z, h, w) for (x, z), h, w in zip(NKX, (.205, .178, .152, .138, .126, .118), (.150, .128, .112, .104, .098, .094))], (2.72, 4.42, .115, .09)]
A3 = lambda T, Y: [np.array([T[k][0], y, T[k][1]]) for k, y in zip(('top', 'mid', 'low'), Y)]
(HIP3, KNEE, ANK), (SHO, ELB, WRI) = A3(HINDJ, HY), A3(FOREJ, FY); KNU = np.array([FB[0], FY[3], FB[1]])
L = lambda p, q, t: p * (1 - t) + q * t


def add_trunk(m):
    U = (0, 0, 1); m.group('body', .10); m.vol('body', spine(SP, SEC, .012), rot=BODY)
    m.tube('body', [(1.10, .06, 2.30, .13, .09), (.92, .09, 2.17, .17, .11), (.72, .08, 2.08, .14, .09), (.50, .04, 2.03, .08, .05)], .14, wide=(0, 0, 1)); m.tube('body', [(1.06, .12, 2.52, .09, .07), (.86, .14, 2.45, .12, .08), (.60, .12, 2.38, .08, .06)], .14, wide=(1, 0, 0))      # breast and shoulder muscle: they power the wing
    m.group('neck', .20); m.tube('neck', [(x, 0, z, h, w) for x, z, h, w in NECK], 0, wide=U, n=260)


def add_hind(m):
    f = (1, 0, 0); m.group('hind', .10)
    m.tube('hind', [(*L(HIP3, KNEE, -.12), .15, .075), (*L(HIP3, KNEE, .12), .170, .085), (*L(HIP3, KNEE, .45), .135, .078), (*L(HIP3, KNEE, .8), .092, .062), (*KNEE, .078, .058), (*L(KNEE, ANK, .16), .078, .056), (*L(KNEE, ANK, .32), .068, .050), (*L(KNEE, ANK, .6), .044, .037), (*L(KNEE, ANK, .88), .034, .032), (*(ANK + [0, 0, .01]), .044, .038)], 0, wide=f, n=360)
    m.tube('hind', [(-.02, HY[2], .060, .042, .046), (.09, HY[2], .062, .040, .056), (HB[0], HY[3], .042, .030, .066)], .05, wide=(0, 1, 0)); m.tube('hind', [(-.06, HY[2], .050, .036, .040), (.02, HY[2], .050, .036, .042)], .05)      # it walks on the whole foot: heel, narrow instep
    add_toes(m, [('htoe1', .17, HY[3] - .042, -13, .155, .0200, .042, -.036), ('htoe2', .19, HY[3] - .014, -4, .185, .0205, .044, -.038), ('htoe3', .19, HY[3] + .015, 5, .180, .0205, .044, -.038), ('htoe4', .17, HY[3] + .042, 15, .145, .0195, .042, -.034)], .020)


def add_fore(m):
    f = (1, 0, 0); m.group('fore', .09)
    m.tube('fore', [(*(SHO + [.02, -.10, .02]), .13, .10), (*(SHO + [0, .01, -.02]), .125, .095), (*L(SHO, ELB, .45), .110, .080), (*L(SHO, ELB, .85), .088, .068), (*ELB, .080, .062), (*L(ELB, WRI, .18), .086, .064), (*L(ELB, WRI, .45), .070, .054), (*L(ELB, WRI, .8), .054, .046), (*(WRI + [0, 0, .05]), .066, .052), (*(WRI - [0, 0, .05]), .062, .052), (*L(WRI, KNU, .18), .050, .044), (*L(WRI, KNU, .7), .044, .040), (*L(WRI, KNU, .94), .054, .048), (*KNU, .056, .050)], 0, wide=f, n=420)
    m.tube('fore', [(*(KNU + [0, .0, -.03]), .056, .046), (*(KNU + [0, .0, -.062]), .046, .040)], .04); m.tube('fore', [(*KNU, .045, .040), (*(WING[0] + [0, -.012, .01]), .048, .038)], .06, wide=f)      # the pad it walks on, and the great knuckle of the wing finger
    add_toes(m, [('fin1', KNU[0] + .030, KNU[1] + .012, 38, .135, .0190, .055, -.060), ('fin2', KNU[0] + .010, KNU[1] + .030, 78, .165, .0195, .055, -.064), ('fin3', KNU[0] - .020, KNU[1] + .026, 122, .185, .0190, .055, -.062)], .022)      # three small clawed fingers, splayed to the side as in the footprints


# ---- thin parts, each a closed leaf of its own, tucked into the skin along its fixed edges
def _spl(P, t):
    from scipy.interpolate import PchipInterpolator
    P = np.array(P, float); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; return PchipInterpolator(s / s[-1], P)(t)


# four edges of each sheet: top (along the body), free edge, front (down the arm), back (down the leg); front and back run from top to free edge
SHEETS = dict(
    inner=dict(top=[(.86, .16, 2.12), (.62, .185, 2.04), (.34, .165, 1.98), (.10, .12, 1.96)], free=[(.790, .386, 1.52), (.69, .360, 1.60), (.55, .310, 1.64), (.42, .270, 1.58), (.31, .225, 1.48), (.225, .195, 1.31)], front=[(.86, .16, 2.12), (.78, .29, 1.94), (.710, .374, 1.76), (.790, .386, 1.52)], back=[(.10, .12, 1.96), (.16, .155, 1.62), (.215, .185, 1.45), (.225, .195, 1.31)], sag=.030),
    front=dict(top=[(1.10, .12, 2.34), (1.00, .20, 2.28), (.90, .22, 2.22)], free=[(1.055, .396, 1.13), (1.050, .396, 1.12), (1.040, .396, 1.11)], front=[(1.10, .12, 2.34), (1.050, .215, 2.06), (1.030, .310, 1.70), (1.075, .380, 1.32), (1.055, .396, 1.13)], back=[(.90, .22, 2.22), (.735, .368, 1.80), (.830, .390, 1.52), (.960, .390, 1.27), (1.040, .396, 1.11)], sag=.0))


def patch(E, nu, nv, thick=.006):
    """A closed sheet across four edges (a Coons patch). Returns points, faces, (along 0 arm..1 leg, down 0..1, which face)."""
    u, v = np.linspace(0, 1, nu), np.linspace(0, 1, nv); T, B, A, C = _spl(E['top'], u), _spl(E['free'], u), _spl(E['front'], v), _spl(E['back'], v); uu, vv = u[:, None, None], v[None, :, None]
    P = T[:, None] * (1 - vv) + B[:, None] * vv + A[None] * (1 - uu) + C[None] * uu - ((1 - uu) * (1 - vv) * T[0] + uu * (1 - vv) * T[-1] + (1 - uu) * vv * B[0] + uu * vv * B[-1])
    e = np.sin(np.pi * uu[..., 0]) * np.sin(np.pi * vv[..., 0]); P[..., 1] -= E['sag'] * e; n = np.cross(np.gradient(P, axis=0), np.gradient(P, axis=1)); n /= np.linalg.norm(n, axis=2)[..., None] + 1e-12; n *= np.sign(n[..., 1:2].mean()); rim = np.ones((nu, nv)); rim[:, -1] = rim[0] = rim[-1] = rim[:, 0] = 0
    h = thick * (1 + 1.2 * np.exp(-((1 - vv[..., 0]) / .05) ** 2)) * rim; i = np.arange((nu - 1) * nv).reshape(nu - 1, nv)[:, :-1].ravel(); Q = np.vstack([np.c_[i, i + 1, i + nv], np.c_[i + 1, i + nv + 1, i + nv]]); V, F, U = [], [], []
    for k, sg in enumerate((1, -1)):
        q = P + n * (sg * h)[..., None]; f = Q; nn = np.cross(q.reshape(-1, 3)[f[:, 1]] - q.reshape(-1, 3)[f[:, 0]], q.reshape(-1, 3)[f[:, 2]] - q.reshape(-1, 3)[f[:, 0]]); f = f if (nn * n.reshape(-1, 3)[f[:, 0]]).sum() * sg > 0 else f[:, ::-1]
        V.append(q.reshape(-1, 3)); F.append(f + k * nu * nv); U.append(np.c_[np.broadcast_to(uu[..., 0], (nu, nv)).ravel(), np.broadcast_to(vv[..., 0], (nu, nv)).ravel(), np.full(nu * nv, sg)])
    return np.vstack(V), np.vstack(F), np.vstack(U)


def finger(nt, na):
    """The folded wing finger: four long bones with the rest of the wing skin furled behind them in pleats. Returns points, faces, (0 knuckle..1 tip, round 0..1, 0)."""
    from scipy.interpolate import PchipInterpolator
    t = np.linspace(0, 1, nt) ** .92; ax = WING[1] - WING[0]; Ln = np.linalg.norm(ax); ax = ax / Ln; bk = np.array([-1., 0, 0]); bk -= ax * (bk @ ax); bk /= np.linalg.norm(bk); out = np.cross(ax, bk); out *= np.sign(out[1])
    r = np.interp(t, [0, .03, .08, .44, .48, .52, .74, .77, .80, .93, 1], [.030, .050, .044, .034, .040, .032, .022, .026, .020, .012, .003]); w = PchipInterpolator([0, .05, .16, .40, .65, .85, 1], [.02, .050, .115, .150, .118, .060, .004])(t); C = WING[0] + np.outer(t * Ln, ax) + np.outer(-.030 * np.sin(np.pi * t), bk)      # the bones bow a little forwards
    a = np.linspace(0, 2 * np.pi, na, endpoint=False); c, s = np.cos(a), np.sin(a); V = []
    for i in range(nt):      # bone at the front (c = -1), pleats thinning towards the back edge (c = 1)
        q = (c + 1) / 2; d = -r[i] + q ** 1.15 * (2 * r[i] + w[i]); k = np.clip((d - r[i] * .6) / (w[i] + r[i] * .4), 0, 1); th = np.where(d < r[i] * .6, np.sqrt(np.clip(r[i] ** 2 - np.minimum(d, 0) ** 2, 0, None)), r[i] * (1 - .72 * k ** .8)) * np.sign(s) * np.minimum(1, np.abs(s) * 2.2) ** .5
        V.append(C[i] + np.outer(d, bk) + np.outer(th * (1 + .16 * np.cos(k * 3 * 2 * np.pi) * (k > 0)), out))
    V = np.vstack(V); i = np.arange((nt - 1) * na); j = (i // na) * na + (i + 1) % na; F = np.vstack([np.c_[i, j, i + na], np.c_[j, j + na, i + na], [[0, q + 1, q] for q in range(1, na - 1)], [[(nt - 1) * na, (nt - 1) * na + q, (nt - 1) * na + q + 1] for q in range(1, na - 1)]])
    vol = np.einsum('ij,ij->', V[F[:, 0]] - V.mean(0), np.cross(V[F[:, 1]] - V.mean(0), V[F[:, 2]] - V.mean(0))); return V, F if vol > 0 else F[:, ::-1], np.c_[np.repeat(t, na), np.tile(np.arange(na) / na, nt), np.zeros(nt * na)]


def thin(k=1):
    """Every thin part of the left side. The first column of U says which: 0 finger, 1 inner sheet, 2 front sheet."""
    V, F, U, o = [], [], [], 0
    for i, (v, f, u) in enumerate((finger(24 * k + 1, 12 * k), patch(SHEETS['inner'], 14 * k + 1, 10 * k + 1), patch(SHEETS['front'], 5 * k + 1, 10 * k + 1))): V.append(v); F.append(f + o); U.append(np.c_[np.full(len(v), i), u]); o += len(v)
    return np.vstack(V), np.vstack(F), np.vstack(U)
