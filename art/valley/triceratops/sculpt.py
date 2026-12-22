"""Folds, wrinkles, scales and horn surfaces for the Triceratops. Coordinates are world x, z seen from the side.
Skin follows the 'Lane' fossil: packed many-sided scales 5-9 cm across on the flank, with scattered larger ones that rise to a blunt middle."""
import numpy as np
from skin import *
from sdf import normals
from bits import fold_lines, axis_s
from head import *
from body import SP
from build import GAPE

S = smoothstep
NECK = np.array([[3.35, 1.98], [3.1, 2.08], [2.8, 2.09], [2.5, 2.06], [2.2, 2.0], [1.9, 1.95], [1.5, 1.95]])
_T, _Q = np.meshgrid(np.linspace(0, 11, 300), np.linspace(0, 1, 120), indexing='ij')
_FR = cKDTree(frill_pt(_T, _Q).reshape(-1, 3))

_e = frill_pt(np.array([5., 5.1, 5.]), np.array([.7, .7, .71])); SIDE = np.sign(np.cross(_e[1] - _e[0], _e[2] - _e[0]) @ [-1, 0, .3])   # which way the plate's normal faces the show side


def fold_y(V, N=None):
    A = V * [1, 0, 1] + np.abs(V) * [0, 1, 0]
    return A if N is None else (A, N * np.where(V[:, 1:2] < 0, [1, -1, 1], [1, 1, 1]))


def zones(A, NA, G):
    """Which material each point is: horny sheath of horns, nose and beak, frill (with place on the plate: t along the edge, q out from the skull, front or back)."""
    u, v = skull_uv(A); y = A[:, 1] * 1e3; z = {}
    H = np.array(HORN, float); k = np.r_[0, np.cumsum(np.linalg.norm(np.diff(H[:, :3], axis=0), axis=1))]; kk = np.linspace(0, k[-1], 400)
    L = np.stack([np.interp(kk, k, H[:, i]) for i in range(3)], 1); d, i = cKDTree(L).query(np.c_[u, y, v]); R = np.interp(kk, k, H[:, 3])[i]
    z['ha'] = kk[i] / k[-1]                                                            # 0 at the skull, 1 at the tip
    wob = 14 * noise(A, .05, 91, 2)
    z['horn'] = S(1.55, 1.25, d / (R + 14)) * S(225, 262, kk[i] + wob) * S(.05, .0, G['horn'])
    z['nose'] = S(.05, .02, G['nose']) * S(500, 530, v + .25 * (u - 230) + wob)
    jaw = G['jaw'] < G['skull']
    s_, h_ = jaw_rot(GAPE) @ np.vstack([u * 1e-3, v * 1e-3, np.ones(len(u))]) * 1e3
    z['jaw'] = jaw * S(1450, 1250, u)
    bu = S(12, -12, u - np.interp(v, [-240, -110, 0, 200, 330, 420], [285, 262, 128, 92, 80, 60]) + wob) * ~jaw
    bl = S(-12, 12, s_ - np.interp(h_, [-285, -160, -20], [905, 935, 925]) + wob) * jaw
    z['beak'] = np.maximum(bu, bl) * (np.minimum(G['skull'], G['jaw']) < .08)
    p = np.c_[u, y, v] * 1e-3; d, i = _FR.query(p); t, q = _T.ravel()[i], _Q.ravel()[i]
    z['t'], z['q'] = t, q; near = np.minimum(G['frill'], G['bones'])
    z['frill'] = S(.03, .008, near) * S(.12, .30, q) * (d < .16)
    e = 1e-2; du = frill_pt(np.clip(t + e, 0, 11), q) - frill_pt(np.clip(t - e, 0, 11), q); dv = frill_pt(t, np.clip(q + e, 0, 1.05)) - frill_pt(t, np.clip(q - e, 0, 1.05))
    n = np.cross(du, dv); n /= np.linalg.norm(n, axis=1)[:, None] + 1e-12; n *= SIDE
    m = np.stack([NA[:, 0] * SK[0, 0] + NA[:, 2] * SK[0, 1], NA[:, 1], NA[:, 0] * SK[1, 0] + NA[:, 2] * SK[1, 1]], 1)
    z['front'] = S(-.15, .15, (m * n).sum(1))                                           # 1 on the show side
    z['bone'] = S(.012, -.004, G['bones'] - np.maximum(G['frill'], 0) * .6) * S(.90, .97, q) * z['frill']
    z['edge'] = S(.90, 1.0, q) * z['frill']
    return z


def strokes(b):
    r = np.random.default_rng(2); K = b.stroke
    for i in range(7):                                                                  # ribs, faint, only high on the side
        x = 1.42 - i * .155 + r.uniform(-.02, .02); L = .75 + r.uniform(-.08, .08); top = 2.42 + r.uniform(-.05, .05)
        K([(x, top), (x - .05, top - L * .45), (x - .06, top - L * .8), (x - .03, top - L)], .055, -.0065 * r.uniform(.4, 1.1), taper=(.45, .5), shape='ridge')
    # flank fold hanging in front of the thigh, and the crease between thigh and belly
    K([(.70, 2.22), (.80, 1.92), (.84, 1.62), (.80, 1.34)], .060, .013, .4, (.5, .35)); K([(.82, 2.10), (.95, 1.82), (.99, 1.55), (.94, 1.30)], .045, .008, .4, (.5, .4)); K([(.98, 1.90), (1.09, 1.66), (1.11, 1.45), (1.06, 1.25)], .040, .005, .4, (.5, .5))
    # thigh and tail
    K([(-.62, 2.16), (-.58, 1.92), (-.52, 1.70), (-.42, 1.52)], .050, .016, .4, (.55, .3)); K([(.20, 2.25), (.33, 1.95), (.44, 1.66), (.50, 1.42)], .055, .011, .4, (.45, .3)); K([(-.22, 2.10), (-.12, 1.82), (.05, 1.54), (.20, 1.30)], .055, .012, .4, (.45, .3))
    K([(-.55, 2.02), (-.95, 1.78), (-1.35, 1.50), (-1.8, 1.23)], .045, .008, .3, (.3, .5))
    # shoulder: blade edge, back of the upper arm, chest
    K([(1.50, 2.50), (1.58, 2.22), (1.60, 1.95), (1.52, 1.68)], .050, .012, .4, (.45, .25)); K([(1.36, 2.02), (1.40, 1.75), (1.42, 1.50), (1.47, 1.28)], .040, .013, .6, (.5, .25)); K([(1.22, 1.92), (1.25, 1.68), (1.29, 1.45), (1.36, 1.24)], .034, .008, .6, (.5, .3))
    K([(2.02, 2.36), (2.10, 2.08), (2.02, 1.78), (1.90, 1.52)], .050, .009, .4, (.45, .35)); K([(2.32, 2.10), (2.42, 1.86), (2.42, 1.62), (2.32, 1.42)], .045, .008, .4, (.45, .4)); K([(2.52, 2.06), (2.62, 1.84), (2.62, 1.66), (2.52, 1.52)], .040, .005, .4, (.45, .4))
    # forearm and calf muscle divisions
    K([(1.98, 1.20), (1.88, .98), (1.84, .74), (1.86, .52)], .035, .006, .2, (.4, .45), rag=.2); K([(.40, 1.06), (.28, .88), (.16, .68), (.06, .52)], .040, .007, .2, (.4, .45), rag=.2)


def face(b):
    W = lambda *p: [tuple(sk2w(np.array((u, 0, v), float) * 1e-3)[0][[0, 2]]) for u, v in p]; J = lambda *p: [tuple(jw2w(np.array((s_, 0, h_), float) * 1e-3, GAPE)[0][[0, 2]]) for s_, h_ in p]
    K = b.stroke
    # corner of the mouth, cheek and jaw line
    K(W((395, -92), (470, -72), (560, -62), (660, -40)), .014, .0060, .6, (.05, .6)); K(W((470, -100), (560, -98), (660, -84), (760, -60)), .016, .0045, .6, (.4, .5)); K(W((420, -36), (520, -14), (640, 4), (780, 26)), .020, .0035, .5, (.4, .5))
    K(J((640, -110), (500, -120), (350, -128), (200, -120)), .022, .0050, .5, (.4, .5)); K(J((560, -190), (420, -196), (290, -196), (170, -190)), .022, .0050, .5, (.4, .5))
    # under the cheek bone, and from eye to nostril
    K(W((890, 220), (980, 120), (1060, 10), (1090, -90)), .024, .0080, .5, (.4, .4)); K(W((860, 360), (740, 300), (600, 235), (470, 180)), .022, .0050, .4, (.4, .5)); K(W((1220, 330), (1240, 220), (1230, 90), (1200, -40)), .034, .0080, .4, (.45, .4))


def fields(P, N, G, Z):
    """Slack skin over the whole animal."""
    A, NA = fold_y(P, N); x, y, z = A.T; h = np.zeros(len(P)); u, v = skull_uv(A)
    face_ = np.minimum.reduce([G[k] for k in ('skull', 'jaw', 'cheek', 'horn', 'nose')]); plate = np.minimum(G['frill'], G['bones'])
    off = S(.0, .07, face_) * S(.01, .06, plate)
    hard = np.maximum.reduce([Z[k] for k in ('horn', 'nose', 'beak', 'frill')])
    fl = lambda s, w, sd, **k: fold_lines(A, s, w, sd, **k)
    limb = S(.0, .09, np.minimum(G['hind'], G['fore']) + .03)
    # neck: loose collars behind the jaw and under the throat, softer high up
    s, up = axis_s(A, NECK); m = S(2.15, 2.45, x) * off
    h += .016 * m * S(.42, -.20, up) * fl(s + .30 * up, .130, 21, warp=.7, rough=.7) + .007 * m * S(.50, .0, up) * fl(s - .15 * up, .060, 22, warp=.9, rough=.8)
    # chest and armpit
    m = S(1.95, 2.2, x) * S(2.75, 2.45, x) * S(1.9, 1.5, z) * off * limb; h += .0065 * m * fl(z + .5 * x, .100, 23)
    m = S(1.62, 1.45, x) * S(.95, 1.25, x) * S(2.15, 1.8, z) * limb; h += .0095 * m * fl(x - .30 * z, .115, 24, rough=.6)
    # flank before the thigh; belly sides
    m = S(1.35, .95, x) * S(.45, .70, x) * S(2.45, 2.0, z) * S(1.02, 1.2, z) * limb; h += .0095 * m * fl(x + .16 * z, .150, 25, rough=.8, sharp=.8)
    m = S(1.7, 1.45, z) * S(.3, .6, x) * S(1.9, 1.6, x) * limb; h += .006 * m * fl(z * 1.0 + .12 * x, .085, 26, rough=.8)
    # rump and tail root
    m = S(-.40, -.62, x) * S(-1.9, -.95, x); h += .012 * m * S(.40, -.1, (z - np.interp(x, SP[::-1, 0], SP[::-1, 2])) / .9) * fl(x - .35 * z, .105, 27, rough=.6)
    # muscle unevenness everywhere on the soft body, and broad sagging folds on thigh and shoulder
    h += .009 * noise(A, .30, 28, 2) * off * S(.4, .9, z) * S(-2.2, -1.2, x)
    m = S(.03, -.02, G['hind']) * S(1.15, 1.45, z) * S(2.3, 1.9, z); h += .0085 * m * fl(x * .92 + z * .32, .130, 29, rough=.75)
    m = S(.03, -.02, G['fore']) * S(1.15, 1.35, z) * S(2.3, 1.95, z); h += .0085 * m * fl(x * .85 - z * .45, .115, 30, rough=.75)

    def joint(c, axis, bend, reach, wave, amp, seed, part):
        c, axis, bend = (np.array(q, float) for q in (c, axis, bend)); axis /= np.linalg.norm(axis); bend /= np.linalg.norm(bend)
        q = A[:, [0, 2]] - c; s = q @ axis; b = q @ bend
        return amp * np.exp(-(s / reach) ** 2) * (.35 + .65 * S(-.06, .10, b)) * S(.02, .0, part) * fl(s + .55 * b * np.sign(s) * S(0, reach, np.abs(s)), wave, seed, warp=.4)
    toe = np.minimum.reduce([G[k] for k in G if k[:4] == 'htoe']); fin = np.minimum.reduce([G[k] for k in G if k[:3] == 'fin']); hl, fr = np.minimum(G['hind'], toe), np.minimum(G['fore'], fin)
    h += joint((.32, 1.20), (.35, -.94), (1, .2), .17, .052, .0110, 51, hl) + joint((.08, .40), (.05, -1), (1, .2), .13, .036, .0095, 52, hl) + joint((.12, .80), (.3, -.95), (-1, 0), .20, .060, .0050, 58, hl)
    h += joint((1.80, 1.02), (.1, -1), (1, .3), .15, .044, .0100, 53, fr) + joint((1.88, .34), (0, -1), (1, 0), .11, .030, .0080, 54, fr) + joint((1.82, .68), (.1, -1), (1, 0), .16, .050, .0045, 59, fr)
    h += .0045 * S(.02, -.004, np.minimum(toe, fin)) * S(-.2, .5, N[:, 2]) * fl(x, .034, 55, warp=.3, rough=.7)
    # face: rings round the eye, wrinkles over cheek and jaw muscle, muzzle, and behind the nostril
    n_ = S(.04, .0, face_) * (1 - hard) * S(1500, 1350, u); r = np.hypot((u - EYE[0]) / 1.15, v - EYE[1]) * 1e-3 / ER
    h += .0030 * n_ * S(1.05, 1.3, r) * S(3.4, 1.7, r) * (y > .1) * fl(r * ER + .006 * noise(A, .05, 33), .0165, 31, warp=.25, rough=.75)
    a, q = u - 420, v + 85; rr = np.hypot(a, q) + 1e-6; an = np.arctan2(q, a)
    h += .0052 * n_ * S(50, 110, rr) * S(720, 380, rr) * S(-1.2, -.7, an) * S(1.1, .6, an) * fl(rr * 1e-3 + .05 * an, .042, 32, warp=.45, rough=.65)
    h += .0030 * n_ * S(330, 460, u) * S(900, 760, u) * S(100, 200, v) * fl((u * .45 + v) * 1e-3, .032, 34, warp=.8) + .0060 * n_ * S(1120, 1220, u) * fl((u - .25 * v) * 1e-3, .058, 35, warp=.6, rough=.6)
    r = np.hypot((u - NOS[0]) / 1.5, v - NOS[1]); h += .0022 * n_ * S(44, 60, r) * S(170, 90, r) * fl(r * 1e-3, .016, 36, warp=.3, rough=.8)
    h *= 1 - hard; r = np.hypot((u - EYE[0]) / 1.15, v - EYE[1]) * 1e-3 / ER; h *= 1 - S(1.45, 1.15, r) * (y > .1)
    # frill skin: tight over the bone, shallow vessel tracks fanning out to the edge
    t, q_ = Z['t'], Z['q']; f = Z['frill'] * (1 - Z['bone'])
    tr = np.abs(np.sin(np.pi * (t * 1.35 + .55 * noise(A, .22, 37, 2) + .5 * noise(A, .5, 38))))
    h += f * (-.0045 * S(.34, .04, tr) * S(.15, .4, q_) * S(1.0, .85, q_) + .0050 * noise(A, .16, 39, 2))
    return h


def scale_size(A, NA, G, Z):
    """Wanted scale width in metres."""
    x, y, z = A.T; u, v = skull_uv(A)
    top, bot = (np.interp(x, SP[::-1, 0], SP[::-1, k]) for k in (1, 2)); t = np.clip((z - bot) / (top - bot + 1e-6), 0, 1)
    s = np.interp(t, [0, .2, .5, .85, 1], [.036, .040, .058, .066, .060]) * np.interp(x, [-2.8, -1.8, -.8, 0, 1.8, 2.6, 3.2], [.40, .60, .85, 1, 1, .78, .62])
    toe = np.minimum.reduce([G[k] for k in G if k[:4] == 'htoe' or k[:3] == 'fin']); leg = S(.05, -.01, np.minimum.reduce([G['hind'], G['fore'], toe])) * S(1.75, 1.0, z)
    s = s * (1 - leg) + leg * np.interp(z, [0, .15, .4, 1.0], [.017, .024, .032, .042])
    fc = np.minimum.reduce([G[k] for k in ('skull', 'jaw', 'cheek', 'horn', 'nose')]); hd = S(.10, .0, fc) * S(1700, 1400, u)
    r = np.hypot(u - EYE[0], v - EYE[1])
    f = np.interp(u, [150, 500, 1000, 1500], [.015, .019, .027, .038]) * np.interp(r, [40, 100, 220], [.48, .62, 1])
    s = s * (1 - hd) + hd * f
    fr = Z['frill']; return s * (1 - fr) + fr * np.interp(Z['q'], [.1, .5, .9, 1], [.036, .056, .050, .032])


def scale_layer(V, N, G, Z, amp=1.0):
    A, NA = fold_y(V, N); size = scale_size(A, NA, G, Z); x, y, z = A.T; u, v = skull_uv(A)
    hard = np.maximum.reduce([Z['horn'], Z['nose'], Z['beak']])
    line = mouth_lining(A, NA, GAPE); rng = np.random.default_rng(4)
    want = size * .86 * rng.uniform(.84, 1.18, len(size)); half = np.where(V[:, 1] >= 0)[0]
    pick = half if len(half) < 1.4e6 else rng.choice(half, 1400000, replace=False)
    fc = np.minimum.reduce([G[k] for k in ('skull', 'jaw', 'cheek', 'horn', 'nose', 'frill')])
    body = S(.05, .15, fc[pick]) * S(1.15, 1.6, z[pick]) * S(-1.7, -1.0, x[pick])       # large scales on neck, trunk and thigh, none on belly or legs
    f = scale_seeds(A[pick], np.where(body > .5, .22 + .24 * rng.random(len(pick)) ** 1.5, 9.), 9, cap=.6); f = f[body[f] > .5]
    big = np.zeros(len(size), bool); big[pick[f]] = True; want[big] *= rng.uniform(1.45, 2.3, big.sum())
    sd = pick[scale_seeds(A[pick], want[pick], first=big[pick])]
    C0 = A[sd]; mid = C0[:, 1] < .36 * want[sd]; C0[mid, 1] = 0                       # scales near the midline sit on it, so no seam runs down the back
    own = np.r_[np.arange(len(sd)), np.where(~mid)[0]]; P = np.vstack([C0, C0[~mid] * [1, -1, 1]]); dd, i = cKDTree(P).query(A, k=5, workers=-1); b = np.full(len(A), 9.)
    for q in range(1, 5): b = np.minimum(b, (dd[:, q] ** 2 - dd[:, 0] ** 2) / (2 * np.linalg.norm(P[i[:, q]] - P[i[:, 0]], axis=1) + 1e-9))
    cell = own[i[:, 0]]; isb = big[sd][cell]; c = np.where(big, want * .98, size * .9)[sd][cell]; rnd = rng.random(len(sd))[cell]
    dome = 1 - np.exp(-(b / (.13 * c)) ** 1.3)
    h = .062 * c * (dome - .75) * (.75 + .5 * rnd) * np.where(isb, 1.05, 1)
    h += isb * .080 * c * np.clip(1 - (dd[:, 0] / (.56 * c)) ** 1.3, 0, 1) ** 1.2                 # blunt middle of the large scales
    h *= 1 - .45 * Z['frill']
    # horn: rings near the base, long streaks towards the tip; beak: growth lines
    a = Z['ha']; ring = fold_lines(A, a * 1.30 + .012 * noise(A, .08, 44), .034, 45, warp=.25, rough=.5); st = noise(np.c_[a * 1.2, A[:, 1] * 0, 0 * a] + (A - (A @ np.array([.96, .0, .26]))[:, None] * np.array([.96, 0, .26])), .014, 46, 2)
    hn = Z['horn'] * (.0030 * ring * S(.62, .22, a) + .0014 * st * S(.15, .4, a) - .0045 * S(.030, .0, np.abs(a - .155 - .006 * noise(A, .06, 47))))
    hn += Z['nose'] * (.0018 * fold_lines(A, v * 1e-3, .024, 48, warp=.4) + .0010 * noise(A * [1, 1, .3], .014, 49, 2))
    hn += Z['beak'] * (.0016 * fold_lines(A, np.hypot(u - 330, v + 60) * 1e-3, .026, 50, warp=.35, rough=.6) + .0010 * noise(A, .020, 56, 2))
    lin = line * .0013 * np.sin(u / 3.2 + 1.2 * y / .03) * S(-.2, -.8, NA[:, 2])
    r = np.hypot((u - EYE[0]) / 1.15, v - EYE[1]) * 1e-3 / ER; lid = 1 - S(1.45, 1.05, r) * (y > .1)
    # criss-cross creases so the skin reads before the scales do
    soft = (1 - hard) * (1 - Z['frill']) * (1 - line) * S(.10, .35, z) * S(.0, .06, fc)
    fine = soft * (.0034 * fold_lines(A, x * .95 + z * .25, .052, 41, warp=.7, rough=.6) + .0026 * fold_lines(A, x * .75 - z * .62, .044, 42, warp=.7, rough=.8) + .0016 * fold_lines(A, z + .2 * x, .050, 43, warp=.8, rough=.9))
    h = h * (1 - .30 * soft * S(0, -.002, fine)) * (1 - hard) * (1 - line) * lid
    return amp * h + hn + lin + fine * lid, cell, np.where(hard > .5, 1, np.clip(b / (.30 * c), 0, 1)), rnd, line


def sculpt(V, F, m, out, amp):
    f0 = V.copy(); b = Brush(V, F); strokes(b); face(b)
    groups = lambda P: dict(zip(m.gn, m.groups_at(P).T)); G = groups(V); A, NA = fold_y(V, b.N); Z = zones(A, NA, G)
    stiff = np.maximum.reduce([Z[k] for k in ('horn', 'nose', 'beak', 'frill')]); b.h *= 1 - stiff; V = b.apply()
    N = normals(V, F); V = V + N * fields(V, N, G, Z)[:, None]
    if amp:
        N = normals(V, F); h, cell, bd, rnd, line = scale_layer(V, N, G, Z, amp)
        f = lambda q: np.asarray(q, 'f4')
        np.savez(f'{out}/cells.npz', cell=cell.astype('i4'), bd=f(bd), rnd=f(rnd), line=f(line), base=f(f0), N=f(N), h=f(h), **{'z_' + k: f(q) for k, q in Z.items()})
        V = V + N * h[:, None]
    return V
