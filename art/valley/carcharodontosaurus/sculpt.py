"""Folds, muscle edges and wrinkles for the Carcharodontosaurus (secondary forms). Coordinates are world x, z seen from the side unless three numbers are given."""
import numpy as np
from skin import *
from bits import fold_lines, axis_s
from head import sk2w, jw2w, HIP, SK, LIFT
from body import X, SP, leg, arm, unleg, unarm

LP = lambda P: [tuple(float(v) for v in leg(*p)) for p in P]                                            # strokes laid out on the Baryonyx's leg
AP = lambda P, lower: [tuple(arm((p[0], 0, p[1]), lower)[[0, 2]]) for p in P]


def ribs(b):
    r = np.random.default_rng(2)
    for i in range(8):
        d = 2.34 + i * .150 + r.uniform(-.02, .02)
        L = .58 + r.uniform(-.06, .06); top = np.interp(d, SP[:, 0], SP[:, 1]) - .34 + r.uniform(-.03, .03)
        b.stroke([(X(d), top), (X(d + .09), top - L * .45), (X(d + .15), top - L * .8), (X(d + .15), top - L)], .045, -.0042 * r.uniform(.5, 1.15), taper=(.45, .5), shape='ridge')


NECK = np.array([[X(d), z + LIFT] for d, z in ((.74, 2.09), (.90, 2.14), (1.06, 2.17), (1.22, 2.17), (1.38, 2.135), (1.54, 2.07), (1.70, 2.00), (1.88, 1.925), (2.08, 1.865), (2.4, 1.84), (2.8, 1.87))])


def fields(P, N, G):
    """Slack skin over the whole animal. G: distance to each body part, by name."""
    A = np.abs(P) * [0, 1, 0] + P * [1, 0, 1]
    x, y, z = A.T
    d = HIP - x; xb, zb = unleg(x, z); xa, za = unarm(x, z); zt = z - LIFT
    h = np.zeros(len(P))
    hd_ = np.minimum(G['skull'], G['jaw'])
    trunk = smoothstep(.0, .05, np.minimum(G['leg'], G['arm']) + .02)
    offhead = smoothstep(-.015, .05, np.minimum(np.minimum(G['skull'], G['jaw']), G['cheek']))
    offhead = np.maximum(offhead, smoothstep(1050, 1140, skull_uv(A)[0]))
    # neck rings: strongest on the throat side, softer on the flank of the neck, none on the nape
    s, up = axis_s(A, NECK)
    m = smoothstep(.86, 1.02, d) * smoothstep(2.25, 1.80, d) * offhead * trunk
    h += .0085 * m * smoothstep(.12, -.14, up) * np.interp(d, [1.0, 1.35, 1.6], [.45, .7, 1]) * fold_lines(A, s + .35 * up, .066, 21, warp=.8, rough=.7)
    h += .0040 * m * smoothstep(.24, .02, up) * fold_lines(A, s - .2 * up, .034, 22, warp=.9, rough=.8)
    # flank between ribcage and thigh, hanging a little forward
    m = smoothstep(2.55, 3.1, d) * smoothstep(3.95, 3.5, d) * smoothstep(2.00, 1.62, zt) * smoothstep(1.14, 1.28, zt) * trunk
    h += .0075 * m * fold_lines(A, x - .25 * z, .085, 23)
    # behind the armpit
    m = smoothstep(2.20, 2.38, d) * smoothstep(2.95, 2.62, d) * smoothstep(1.85, 1.60, zt) * smoothstep(1.22, 1.36, zt) * trunk
    h += .0060 * m * fold_lines(A, x - .45 * z, .060, 24)
    # tail root, fading backwards
    m = smoothstep(4.3, 4.65, d) * smoothstep(6.4, 5.2, d) * smoothstep(.02, -.12, zt - np.interp(d, [4.3, 4.9, 5.5, 6.5], [2.00, 2.05, 2.06, 2.05])) * trunk
    h += .0070 * m * fold_lines(A, x + .15 * z, .075, 25)
    # very soft muscle unevenness everywhere on the body
    h += .0045 * noise(A, .16, 26, 2) * offhead * smoothstep(6.1, 4.8, d) * smoothstep(.3, .7, z)
    # upper arm and thigh fronts
    m = smoothstep(.02, -.01, G['arm']) * smoothstep(1.22, 1.4, za)
    h += .0032 * m * fold_lines(A, x * .35 + z * .9, .045, 27)
    m = smoothstep(.03, -.01, G['leg']) * smoothstep(1.15, 1.5, zb) * smoothstep(2.0, 1.7, zb)
    h += .0040 * m * fold_lines(A, x * .9 + z * .35, .080, 28)
    # gums swell a little round every tooth
    from head import GUMS
    if GUMS:
        g = np.array(GUMS); k = np.where(hd_ < .03)[0]
        dd, i = cKDTree(g[:, :3]).query(A[k])
        h[k] += .0016 * np.exp(-(dd / (g[i, 3] * 1.15)) ** 2)
    # joints: rings that run round the limb, strongest on the inside of the bend
    def joint(c, axis, bend, reach, wave, amp, seed, part):
        c, axis, bend = (np.array(q, float) for q in (c, axis, bend))
        axis /= np.linalg.norm(axis); bend /= np.linalg.norm(bend)
        q = A[:, [0, 2]] - c; s = q @ axis; b = q @ bend
        m = np.exp(-(s / reach) ** 2) * (.35 + .65 * smoothstep(-.04, .08, b)) * smoothstep(.02, .0, part)
        return amp * m * fold_lines(A, s + .55 * b * np.sign(s) * smoothstep(0, reach, np.abs(s)), wave, seed, warp=.4)
    h += joint(leg(.33, 1.12), (.45, -.9), (-1, -.3), .090, .026, .0075, 51, G['leg'])
    h += joint(leg(-.01, .52), (.1, -1), (1, .4), .070, .0150, .0036, 52, G['leg'])
    h += joint(arm((1.35, 0, 1.31), True)[[0, 2]], (.55, -.83), (1, .5), .065, .017, .0065, 53, G['arm'])
    h += joint(arm((1.47, 0, 1.03), True)[[0, 2]], (.55, -.83), (-1, 0), .046, .012, .0045, 54, G['arm'])
    fin = np.minimum.reduce([G[n] for n in ('fin1', 'fin2', 'fin3')]); toe = np.minimum.reduce([G[n] for n in ('toe2', 'toe3', 'toe4')])
    h += .0022 * smoothstep(.012, -.002, fin) * fold_lines(A, z - .25 * x, .0125, 55, warp=.3, rough=.7)
    h += .0030 * smoothstep(.012, -.002, toe) * smoothstep(-.1, .5, N[:, 2]) * fold_lines(A, x, .024, 56, warp=.3, rough=.7)
    # face: work in the level skull frame (millimetres)
    u = (SK[0, 0] * x + SK[0, 1] * z + SK[0, 2]) * 1e3; v = (SK[1, 0] * x + SK[1, 1] * z + SK[1, 2]) * 1e3; w = y * 1e3
    near = smoothstep(1.42, 1.18, d)
    # rings of loose skin round the eye, flatter towards the front
    from head import EYE, ER
    a, q = (u - EYE[0]) / (ER * 1e3), (v - EYE[1]) / (ER * 1e3)
    r = np.hypot(a / 1.18, q / 1.0)
    m = near * smoothstep(1.02, 1.30, r) * smoothstep(3.0, 1.5, r) * smoothstep(74, 92, w)
    h += .0016 * m * fold_lines(A, r * ER + .004 * noise(A, .03, 33), .0098, 31, warp=.22, rough=.75)
    # creases fanning back from the corner of the mouth across the jaw muscle
    a, q = u - 880, v + 150
    r = np.hypot(a, q) + 1e-6; ang = np.arctan2(q, a)
    m = near * smoothstep(38, 68, r) * smoothstep(190, 100, r) * smoothstep(-1.9, -1.3, ang) * smoothstep(1.5, .9, ang)
    h += .0030 * m * fold_lines(A, r * 1e-3, .0165, 32, warp=.30, rough=.6)
    # the side of the snout is grooved from top to bottom, as the bone under it is; softer wrinkles further back
    m = near * smoothstep(70, 130, u) * smoothstep(560, 330, u) * smoothstep(-142, -112, v) * smoothstep(150, 40, v - .30 * (u - 100)) * smoothstep(24, 46, w)
    h += .0034 * m * fold_lines(A, (u + .30 * v) * 1e-3, .023, 34, warp=.55, rough=.7)
    m = near * smoothstep(380, 520, u) * smoothstep(800, 700, u) * smoothstep(-125, -90, v) * smoothstep(200, 150, v) * smoothstep(40, 60, w)
    h += .0013 * m * fold_lines(A, (u * .45 + v) * 1e-3, .017, 36, warp=.8)
    # nerve pits scattered along the jaws, as in crocodiles, thickest round the snout tip
    from head import UP, LO
    rg = np.random.default_rng(12); pu = 520 * (np.arange(34) + rg.random(34)) / 34 + 14; pv = np.interp(pu, UP[:, 0], UP[:, 2]) + rg.uniform(14, 52, 34) * np.interp(pu, [0, 150, 640], [1.3, 1, .6])
    k = np.where((near > 0) & (G['skull'] < .01) & (w > 12))[0]
    dd, i = cKDTree(np.c_[pu, pv]).query(np.c_[u[k], v[k]]); rr = rg.uniform(2.4, 3.8, 34)[i]
    h[k] -= .0015 * near[k] * np.exp(-(dd / rr) ** 2)
    # rough horn along the snout's upper rim and over the eye: uneven knobs and short cross ridges, not a neat row
    from head import RIM
    rv, ry = np.interp(u, RIM[:, 0], RIM[:, 2]), np.interp(u, RIM[:, 0], RIM[:, 1]); rh = np.interp(u, RIM[:, 0], RIM[:, 3])
    m = near * smoothstep(95, 170, u) * smoothstep(925, 860, u) * smoothstep(2.3, .9, np.hypot((v - rv - .4 * rh) / rh, (w - ry) / 26))
    kn = noise(A, .034, 37, 2); h += m * (.0085 * np.clip(kn + .12, -.25, .9) + .0036 * fold_lines(A, (u - .5 * v) * 1e-3, .017, 38, warp=.7, rough=.9) + .0022 * noise(A, .011, 39, 2))
    m = near * smoothstep(120, 220, u) * smoothstep(760, 640, u) * smoothstep(.2, .7, N[:, 2]) * smoothstep(46, 24, w)
    h += m * .0030 * noise(A, .026, 40, 2)
    r = np.hypot((u - EYE[0]) / 1.15, v - EYE[1]) / (ER * 1e3)
    return h * (1 - near * smoothstep(1.12, .95, r) * smoothstep(70, 88, w))


def folds(b, R):
    r = np.random.default_rng(5)
    S = lambda *a, **k: b.stroke(*a, **k)
    # flank fold in front of the thigh, groin, thigh-tail crease
    S(LP([(.36, 1.93), (.455, 1.70), (.50, 1.45), (.515, 1.25)]), .030, .0065, .5, (.55, .3))
    S(LP([(.45, 1.86), (.55, 1.62), (.59, 1.40), (.58, 1.22)]), .022, .0036, .6, (.55, .4))
    S(LP([(.56, 1.72), (.66, 1.50), (.68, 1.32), (.66, 1.18)]), .016, .0035, .6, (.5, .4))
    S(LP([(-.62, 1.80), (-.50, 1.60), (-.36, 1.42), (-.22, 1.28)]), .026, .007, .4, (.6, .3))
    # thigh muscle divisions
    S(LP([(.18, 1.92), (.27, 1.66), (.355, 1.42), (.42, 1.20)]), .032, .0042, .4, (.55, .4))
    S(LP([(-.20, 1.80), (-.09, 1.56), (.06, 1.34), (.20, 1.16)]), .028, .006, .4, (.4, .3))
    # calf and shin divisions
    S(LP([(.27, 1.02), (.205, .86), (.10, .68), (.01, .56)]), .028, .0036, .2, (.45, .45), rag=.2)
    S(LP([(.40, 1.00), (.32, .84), (.185, .66), (.06, .54)]), .024, .0028, .2, (.45, .45), rag=.2)
    # shoulder: blade edge, arm-chest crease, armpit folds
    S(AP([(1.40, 1.98), (1.47, 1.80), (1.45, 1.60), (1.37, 1.44)], False), .030, .005, .4, (.45, .2))
    S(AP([(1.62, 1.98), (1.70, 1.80), (1.73, 1.62), (1.69, 1.48)], False), .026, .007, .5, (.5, .3))
    # upper arm: front and back muscle split, elbow folds
    up = lambda P: [(a, z + LIFT) for a, z in P]
    # neck: long muscle divisions, then slack rings that follow the bend
    S(up([(X(1.10), 2.23), (X(1.30), 2.24), (X(1.55), 2.12), (X(1.82), 1.97), (X(2.10), 1.82)]), .040, .0035, .2, (.2, .3))
    S(up([(X(1.12), 2.04), (X(1.32), 2.02), (X(1.54), 1.90), (X(1.78), 1.72), (X(2.02), 1.52)]), .036, .0035, .2, (.2, .3))
    # tail: groove between upper and lower muscle, slack folds at the root
    S(up([(-.35, 2.13), (-.9, 2.07), (-1.5, 2.03), (-2.3, 2.03), (-3.1, 2.03)]), .045, .0028, .3, (.3, .5))


def face(b, gape):
    W = lambda *p: [tuple(sk2w(np.array(q, float) * 1e-3)[0][[0, 2]]) for q in p]
    J = lambda *p: [tuple(jw2w(np.array([q[0], 0, q[1]], float) * 1e-3, gape)[0][[0, 2]]) for q in p]
    W2 = lambda *p: W(*[(u, 0, v) for u, v in p])
    S = b.stroke
    # lip edge: a soft roll above the tooth row, with short vertical wrinkles
    from head import UP
    lip = lambda u, up: (u, float(np.interp(u, UP[:, 0], UP[:, 2])) + up)
    S(W2(*[lip(u, 15) for u in (70, 160, 260, 360, 480, 600, 720, 840, 930)]), .0085, .0022, .5, (.1, .2))
    S(J((985, 16), (860, 6), (720, -6), (580, 0), (450, 10), (330, 14)), .0085, .0018, .5, (.1, .2))
    S(J((960, -52), (820, -58), (680, -64), (540, -70), (420, -84)), .013, .0022, .3, (.2, .4))
    S(W2((330, 176), (450, 194), (560, 210), (650, 214)), .016, .0022, .4, (.3, .3))
    S(W2((540, -72), (660, -66), (780, -74), (880, -92)), .016, .0018, .4, (.3, .3))
    # throat pouch lines along the jaw
    for i in range(4):
        S(J((460 - i * 10, -116 + i * 1), (310, -146 + i * 14), (170, -156 + i * 22), (50, -138 + i * 28)), .008, .003, .7, (.4, .3))


def wrinkle_field(P, dirs, wave, warp, seed):
    """Broken parallel wrinkles whose lines run across `dirs` (per-point unit vectors)."""
    s = (P * dirs).sum(1) / wave
    s = s + warp * noise(P, wave * 5, seed, 2)
    f = 1 - np.abs(np.sin(np.pi * s)) ** .6         # thin sharp grooves
    return f * smoothstep(-.25, .35, noise(P, wave * 4, seed + 1, 2))


def skull_uv(P):
    x, z = P[:, 0], P[:, 2]
    return (SK[0, 0] * x + SK[0, 1] * z + SK[0, 2]) * 1e3, (SK[1, 0] * x + SK[1, 1] * z + SK[1, 2]) * 1e3


def scale_size(A, N, G, k=1.0):
    """Wanted scale width (metres) for each point: fine on the face and throat, bigger on flank, back, shins and toe tops."""
    from head import EYE
    x, y, z = A.T; d = HIP - x; zb, za = unleg(x, z)[1], unarm(x, z)[1]
    u, v = skull_uv(A)
    top = np.interp(d, SP[:, 0], SP[:, 1]); bot = np.interp(d, SP[:, 0], SP[:, 2])
    t = np.clip((z - bot) / (top - bot + 1e-6), 0, 1)
    s = np.interp(t, [0, .25, .55, .85, 1], [.020, .0165, .0190, .0220, .0230])
    s = s * np.interp(d, [.9, 1.3, 2.1, 2.9, 4.5, 5.6, 7.4, 8.5], [.52, .62, .82, 1, 1, .85, .62, .45])
    leg = smoothstep(.04, -.01, G['leg']) * smoothstep(1.25, .85, zb)
    s = s * (1 - leg) + leg * (.0125 + .008 * smoothstep(.1, .8, N[:, 0]) * smoothstep(.62, .5, zb))      # broad scutes down the front of the foot
    arm = smoothstep(.03, -.01, G['arm']) * smoothstep(1.55, 1.3, za)
    s = s * (1 - arm) + arm * .0115
    toe = smoothstep(.02, -.005, np.minimum.reduce([G[n] for n in ('toe1', 'toe2', 'toe3', 'toe4')]))
    s = s * (1 - toe) + toe * (.0105 + .008 * smoothstep(.2, .8, N[:, 2]) - .003 * smoothstep(-.3, -.9, N[:, 2]))
    fin = smoothstep(.015, -.005, np.minimum.reduce([G[n] for n in ('fin1', 'fin2', 'fin3')]))
    s = s * (1 - fin) + fin * (.0075 + .003 * smoothstep(.1, .8, N[:, 0]))
    hd = np.minimum(np.minimum(G['skull'], G['jaw']), G['cheek'])
    head = smoothstep(.05, .0, hd) * smoothstep(1.28, 1.06, d) * smoothstep(1180, 1040, u)
    f = .0072 + .0030 * smoothstep(170, 250, v) + .0026 * smoothstep(480, 160, u) + .0022 * smoothstep(870, 1000, u)
    r = np.hypot(u - EYE[0], v - EYE[1])
    f = f * np.interp(r, [20, 60, 110], [.62, .75, 1])
    s = s * (1 - head) + head * f
    return s * k


GAPE = 11.0


def scale_layer(V, N, G, amp=1.0, k=1.0):
    """Packed pebbly scales, larger feature scales scattered through them, and a low row of scutes along the midline."""
    A = V * [1, 0, 1] + np.abs(V) * [0, 1, 0]
    NA = N * np.where(V[:, 1:2] < 0, [1, -1, 1], [1, 1, 1])
    size = scale_size(A, NA, G, k * .74)
    d = HIP - A[:, 0]
    offhead = smoothstep(.0, .08, np.minimum(np.minimum(G['skull'], G['jaw']), G['cheek']))
    half = np.where(V[:, 1] >= 0)[0]
    rng = np.random.default_rng(4)
    want = size * rng.uniform(.82, 1.22, len(size))
    pick = half if len(half) < 1.2e6 else rng.choice(half, 1200000, replace=False)
    # scattered feature scales, laid down first so the small ones pack round them
    body = offhead[pick] * smoothstep(.75, 1.0, A[pick, 2])
    f = scale_seeds(A[pick], np.where(body > .5, .105 + .08 * rng.random(len(pick)), 9.), 9); f = f[body[f] > .5]
    big = np.zeros(len(size), bool); big[pick[f]] = True; want[big] *= 2.1
    sd = pick[scale_seeds(A[pick], want[pick], first=big[pick])]
    # mirrored neighbours close the pattern over the midline
    P = np.vstack([A[sd], A[sd] * [1, -1, 1]])
    dd, i = cKDTree(P).query(A, k=4, workers=-1)
    b = np.full(len(A), 9.)
    for q in (1, 2, 3):
        s = (dd[:, q] ** 2 - dd[:, 0] ** 2) / (2 * np.linalg.norm(P[i[:, q]] - P[i[:, 0]], axis=1) + 1e-9)
        b = np.minimum(b, s)
    cell = i[:, 0] % len(sd)
    c = (size * np.where(big, 1.7, 1))[sd][cell]
    rnd = rng.random(len(sd))[cell]
    dome = 1 - np.exp(-(b / (.17 * c)) ** 1.25)
    h = .076 * c * (dome - .75) * (.75 + .5 * rnd) * np.where(big[sd][cell], 1.5, 1)
    # raised, keeled midline scutes: small, blunt, evenly spaced
    x = A[:, 0]
    pitch = np.interp(d, [1, 3, 6, 8.7], [.034, .064, .050, .024])
    ph = np.cumsum(np.interp(np.arange(0, 9, .001), np.arange(0, 9, .001), 1 / np.interp(np.arange(0, 9, .001), [1, 3, 6, 8.7], [.034, .064, .050, .024]))) * .001
    f = np.interp(d, np.arange(0, 9, .001), ph) % 1
    ridge = smoothstep(1.0, 1.9, d) * smoothstep(8.5, 8.0, d) * smoothstep(.3, .7, N[:, 2]) * offhead
    q = np.hypot((f - .5) * 1.75, (A[:, 1] + .10 * pitch * noise(A, .05, 81)) / (pitch * .52))
    jit = .65 + 1.1 * noise(np.c_[np.floor(np.interp(d, np.arange(0, 9, .001), ph)) * 7.3, 0 * d, 0 * d], 3.1, 8) 
    h += ridge * pitch * .12 * np.clip(jit, .15, 1.3) * np.clip(1 - q ** 1.8, 0, 1)
    from head import mouth_lining
    line = mouth_lining(A, NA, GAPE) * smoothstep(1.32, 1.12, d); inner = 1 - line
    u, _ = skull_uv(A)
    h = h * inner + line * .0011 * np.sin(u / 2.6 + 1.2 * np.abs(A[:, 1]) / .03) * smoothstep(-.2, -.8, N[:, 2]); inner = 1
    # fine criss-cross wrinkling, strongest on the flank and tail root, so skin reads before scales do
    zz = smoothstep(.50, .95, A[:, 2]) * offhead; soft = zz * (.45 + .55 * smoothstep(8.0, 5.0, d)); up = smoothstep(.75, .2, NA[:, 2])
    fine = soft * (.35 + .65 * up) * (.0019 * fold_lines(A, A[:, 0] * .95 + A[:, 2] * .30, .027, 41, warp=.7, rough=.6) + .0014 * fold_lines(A, A[:, 0] * .80 - A[:, 2] * .60, .021, 42, warp=.7, rough=.8)
                                         + .0008 * fold_lines(A, A[:, 2] + .2 * A[:, 0], .024, 43, warp=.8, rough=.9))
    h = h * (1 - .35 * soft * up * smoothstep(0, -.0012, fine))
    from head import EYE, ER
    uu, vv = skull_uv(A); r = np.hypot((uu - EYE[0]) / 1.15, vv - EYE[1]) / (ER * 1e3)
    h *= 1 - .8 * smoothstep(1.15, .95, r) * smoothstep(1.2, 1.0, d) * (A[:, 1] > .04)
    return amp * h * inner + fine, cell, np.clip(b / (.35 * c), 0, 1), rnd, line
