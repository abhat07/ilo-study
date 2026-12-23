"""Folds, muscle edges and wrinkles for the Spinosaurus (secondary forms). Coordinates are world x, z seen from the side unless three numbers are given."""
import numpy as np
from skin import *
from bits import fold_lines, axis_s
from head import sk2w, jw2w, HIP, SK
from body import X, SP, SAIL, leg, arm, unleg, unarm

LP = lambda P: [tuple(float(v) for v in leg(*p)) for p in P]                                            # strokes laid out on the Baryonyx's leg
AP = lambda P, lower: [tuple(arm((p[0], 0, p[1]), lower)[[0, 2]]) for p in P]


def ribs(b):
    r = np.random.default_rng(2)
    for i in range(8):
        d = 2.62 + i * .135 + r.uniform(-.02, .02)
        L = .42 + r.uniform(-.06, .06); top = np.interp(d, SP[:, 0], SP[:, 1]) - .20 + r.uniform(-.03, .03)
        b.stroke([(X(d), top), (X(d + .09), top - L * .45), (X(d + .15), top - L * .8), (X(d + .15), top - L)], .045, -.0042 * r.uniform(.5, 1.15), taper=(.45, .5), shape='ridge')


NECK = np.array([[X(d), z] for d, z in ((.70, 1.91), (.88, 1.96), (1.05, 2.02), (1.20, 2.055), (1.35, 2.055), (1.50, 2.01), (1.66, 1.92), (1.82, 1.79), (2.00, 1.64), (2.3, 1.47), (2.8, 1.33))])


# distance back at the foot of each long spine -> its number: 13 cm (life size 19) apart under the sail, closer down the tail
_q = np.arange(2.0, 8.6, .01); SPINES = _q, np.cumsum(.01 / np.interp(_q, [2.2, 3.0, 4.2, 4.6, 6.5, 8.4], [.120, .138, .128, .098, .082, .050]))


def fields(P, N, G):
    """Slack skin over the whole animal. G: distance to each body part, by name."""
    A = np.abs(P) * [0, 1, 0] + P * [1, 0, 1]
    x, y, z = A.T
    d = HIP - x; xb, zb = unleg(x, z); xa, za = unarm(x, z)
    onsail = smoothstep(.030, .0, G['sail']) * smoothstep(-.02, .05, z - np.interp(d, SP[:, 0], SP[:, 1]))
    h = np.zeros(len(P))
    hd_ = np.minimum(G['skull'], G['jaw'])
    trunk = smoothstep(.0, .05, np.minimum(G['leg'], G['arm']) + .02)
    offhead = smoothstep(-.015, .05, np.minimum(np.minimum(G['skull'], G['jaw']), G['cheek']))
    offhead = np.maximum(offhead, smoothstep(950, 1040, skull_uv(A)[0]))
    # neck rings: strongest on the throat side, softer on the flank of the neck, none on the nape
    s, up = axis_s(A, NECK)
    m = smoothstep(.76, .92, d) * smoothstep(2.25, 1.80, d) * offhead * trunk
    h += .0085 * m * smoothstep(.13, -.10, up) * np.interp(d, [1.0, 1.35, 1.6], [.45, .7, 1]) * fold_lines(A, s + .35 * up, .062, 21, warp=.8, rough=.7)
    h += .0040 * m * smoothstep(.24, .02, up) * fold_lines(A, s - .2 * up, .034, 22, warp=.9, rough=.8)
    # flank between ribcage and thigh, hanging a little forward
    m = smoothstep(2.65, 3.2, d) * smoothstep(3.95, 3.5, d) * smoothstep(1.50, 1.25, z) * smoothstep(.80, .92, z) * trunk
    h += .0075 * m * fold_lines(A, x - .25 * z, .085, 23)
    # behind the armpit
    m = smoothstep(2.40, 2.55, d) * smoothstep(3.05, 2.75, d) * smoothstep(1.52, 1.32, z) * smoothstep(.90, 1.02, z) * trunk
    h += .0060 * m * fold_lines(A, x - .45 * z, .060, 24)
    # tail root, fading backwards
    m = smoothstep(4.3, 4.65, d) * smoothstep(6.4, 5.2, d) * smoothstep(.02, -.12, z - np.interp(d, [4.3, 4.9, 5.5, 6.5], [1.24, 1.19, 1.15, 1.13])) * trunk
    h += .0070 * m * fold_lines(A, x + .15 * z, .075, 25)
    # very soft muscle unevenness everywhere on the body
    h += .0045 * noise(A, .16, 26, 2) * offhead * smoothstep(6.1, 4.8, d) * smoothstep(.3, .7, z) * (1 - onsail)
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
    # sail and tail fin: the long spines show faintly through the skin, fanned as in the skeleton; between them the skin sinks a little and wrinkles
    b0 = np.interp(d, SP[:, 0], SP[:, 1]); up = np.clip(z - b0, 0, 2); tall = np.interp(d, SAIL[:, 0], SAIL[:, 1]) - b0
    q = d - up * np.interp(d, [2.2, 2.9, 3.6, 4.0, 4.4, 8.4], [-.14, -.02, .10, .26, .55, .75]); n = np.interp(q, *SPINES)
    jag = .10 * noise(np.c_[q, 0 * q, z], .22, 91, 2); rib = np.cos(2 * np.pi * (n + jag)); top = smoothstep(0, .10, tall - up)
    amp = np.interp(d, [2.2, 2.6, 4.1, 4.5, 6, 7.8, 8.4], [.0015, .0052, .0052, .0040, .0030, .0014, 0])
    h += onsail * amp * (np.clip(rib, -.35, 1) ** 1 - .1) * (.45 + .55 * top) * (.7 + .5 * noise(np.c_[np.round(n), 0 * n, 0 * n] * 1.7, 1.1, 92))
    h += onsail * .0016 * fold_lines(A, z + .3 * np.sin(q * 9) * .05, .045, 93, warp=.9, rough=.8) * smoothstep(.3, -.4, rib) * top
    # face: work in the level skull frame (millimetres)
    u = (SK[0, 0] * x + SK[0, 1] * z + SK[0, 2]) * 1e3; v = (SK[1, 0] * x + SK[1, 1] * z + SK[1, 2]) * 1e3; w = y * 1e3
    near = smoothstep(1.35, 1.1, d)
    # rings of loose skin round the eye, flatter towards the front
    from head import EYE, ER
    a, q = (u - EYE[0]) / (ER * 1e3), (v - EYE[1]) / (ER * 1e3)
    r = np.hypot(a / 1.18, q / 1.0)
    m = near * smoothstep(1.02, 1.30, r) * smoothstep(3.0, 1.5, r) * smoothstep(45, 60, w)
    h += .0016 * m * fold_lines(A, r * ER + .004 * noise(A, .03, 33), .0098, 31, warp=.22, rough=.75)
    # creases fanning back from the corner of the mouth across the jaw muscle
    a, q = u - 800, v + 98
    r = np.hypot(a, q) + 1e-6; ang = np.arctan2(q, a)
    m = near * smoothstep(34, 60, r) * smoothstep(165, 90, r) * smoothstep(-1.9, -1.3, ang) * smoothstep(1.5, .9, ang)
    h += .0030 * m * fold_lines(A, r * 1e-3, .0165, 32, warp=.30, rough=.6)
    # faint wrinkling on the snout sides
    m = near * smoothstep(150, 260, u) * smoothstep(780, 600, u) * smoothstep(-70, -40, v) * smoothstep(20, 40, w)
    h += .0011 * m * fold_lines(A, (u * .55 + v) * 1e-3, .014, 34, warp=.8)
    # nerve pits scattered along the jaws, as in crocodiles, thickest round the snout tip
    from head import UP, LO
    rg = np.random.default_rng(12); pu = 520 * (np.arange(34) + rg.random(34)) / 34 + 14; pv = np.interp(pu, UP[:, 0], UP[:, 2]) + rg.uniform(14, 52, 34) * np.interp(pu, [0, 150, 640], [1.3, 1, .6])
    k = np.where((near > 0) & (G['skull'] < .01) & (w > 12))[0]
    dd, i = cKDTree(np.c_[pu, pv]).query(np.c_[u[k], v[k]]); rr = rg.uniform(2.4, 3.8, 34)[i]
    h[k] -= .0015 * near[k] * np.exp(-(dd / rr) ** 2)
    # flutes run up the crest
    m = near * smoothstep(16, 9, w) * smoothstep(605, 640, u) * smoothstep(850, 800, u) * smoothstep(0, 14, v - np.interp(u, UP[:, 0], UP[:, 1]))
    h += .0016 * m * np.cos(2 * np.pi * (u + .35 * v) / 21 + 1.2 * noise(A, .05, 35))
    r = np.hypot((u - EYE[0]) / 1.15, v - EYE[1]) / (ER * 1e3)
    return h * (1 - near * smoothstep(1.12, .95, r) * smoothstep(40, 55, w))


def folds(b, R):
    r = np.random.default_rng(5)
    S = lambda *a, **k: b.stroke(*a, **k)
    # flank fold in front of the thigh, groin, thigh-tail crease
    S(LP([(.36, 1.93), (.455, 1.70), (.50, 1.45), (.515, 1.25)]), .026, .009, .5, (.5, .2))
    S(LP([(.45, 1.86), (.55, 1.62), (.59, 1.40), (.58, 1.22)]), .018, .005, .6, (.5, .3))
    S(LP([(.56, 1.72), (.66, 1.50), (.68, 1.32), (.66, 1.18)]), .016, .0035, .6, (.5, .4))
    S(LP([(-.62, 1.80), (-.50, 1.60), (-.36, 1.42), (-.22, 1.28)]), .026, .007, .4, (.6, .3))
    # thigh muscle divisions
    S(LP([(.18, 1.92), (.27, 1.66), (.355, 1.42), (.42, 1.20)]), .025, .0055, .4, (.4, .3))
    S(LP([(-.20, 1.80), (-.09, 1.56), (.06, 1.34), (.20, 1.16)]), .028, .006, .4, (.4, .3))
    # calf and shin divisions
    S(LP([(.27, 1.02), (.205, .86), (.10, .68), (.01, .56)]), .028, .0036, .2, (.45, .45), rag=.2)
    S(LP([(.40, 1.00), (.32, .84), (.185, .66), (.06, .54)]), .024, .0028, .2, (.45, .45), rag=.2)
    # shoulder: blade edge, arm-chest crease, armpit folds
    S(AP([(1.40, 1.98), (1.47, 1.80), (1.45, 1.60), (1.37, 1.44)], False), .030, .005, .4, (.45, .2))
    S(AP([(1.62, 1.98), (1.70, 1.80), (1.73, 1.62), (1.69, 1.48)], False), .026, .007, .5, (.5, .3))
    # upper arm: front and back muscle split, elbow folds
    # neck: long muscle divisions, then slack rings that follow the bend
    S([(X(1.00), 2.05), (X(1.20), 2.11), (X(1.45), 2.06), (X(1.72), 1.90), (X(2.02), 1.68)], .036, .0035, .2, (.2, .3))
    S([(X(1.02), 1.89), (X(1.22), 1.94), (X(1.44), 1.90), (X(1.68), 1.73), (X(1.92), 1.51)], .032, .0035, .2, (.2, .3))
    # tail: groove between upper and lower muscle, slack folds at the root
    S([(-.35, 1.31), (-.9, 1.23), (-1.5, 1.17), (-2.3, 1.15), (-3.1, 1.16)], .045, .0028, .3, (.3, .5))


def face(b, gape):
    W = lambda *p: [tuple(sk2w(np.array(q, float) * 1e-3)[0][[0, 2]]) for q in p]
    J = lambda *p: [tuple(jw2w(np.array([q[0], 0, q[1]], float) * 1e-3, gape)[0][[0, 2]]) for q in p]
    W2 = lambda *p: W(*[(u, 0, v) for u, v in p])
    S = b.stroke
    # lip edge: a soft roll above the tooth row, with short vertical wrinkles
    S(W2((150, -22), (190, -46), (240, -60), (330, -54), (460, -40), (600, -42), (720, -58), (800, -74)), .0075, .0020, .5, (.1, .2))
    S(J((812, -34), (690, -20), (560, -6), (420, 10), (300, 26), (220, 32)), .0075, .0018, .5, (.1, .2))
    S(J((865, -72), (740, -72), (620, -58), (480, -52), (360, -58)), .012, .0022, .3, (.2, .4))
    S(W2((470, 34), (560, 42), (650, 60), (730, 74)), .018, .0006, .4, (.3, .3))
    S(W2((480, -8), (580, -4), (680, 6), (750, 26)), .015, .0014, .4, (.3, .3))
    # throat pouch lines along the jaw
    for i in range(4):
        S(J((420 - i * 10, -92 + i * 1), (280, -108 + i * 12), (150, -112 + i * 18), (40, -100 + i * 24)), .008, .003, .7, (.4, .3))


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
    s = s * (1 - .38 * smoothstep(.0, .12, z - top))                                                    # finer on the sail
    leg = smoothstep(.04, -.01, G['leg']) * smoothstep(1.25, .85, zb)
    s = s * (1 - leg) + leg * (.0125 + .008 * smoothstep(.1, .8, N[:, 0]) * smoothstep(.62, .5, zb))      # broad scutes down the front of the foot
    arm = smoothstep(.03, -.01, G['arm']) * smoothstep(1.55, 1.3, za)
    s = s * (1 - arm) + arm * .0115
    toe = smoothstep(.02, -.005, np.minimum.reduce([G[n] for n in ('toe1', 'toe2', 'toe3', 'toe4')]))
    s = s * (1 - toe) + toe * (.0105 + .008 * smoothstep(.2, .8, N[:, 2]) - .003 * smoothstep(-.3, -.9, N[:, 2]))
    fin = smoothstep(.015, -.005, np.minimum.reduce([G[n] for n in ('fin1', 'fin2', 'fin3')]))
    s = s * (1 - fin) + fin * (.0075 + .003 * smoothstep(.1, .8, N[:, 0]))
    hd = np.minimum(np.minimum(G['skull'], G['jaw']), G['cheek'])
    head = smoothstep(.05, .0, hd) * smoothstep(1.15, .95, d) * smoothstep(1080, 950, u)
    f = .0072 + .0030 * smoothstep(60, 110, v) + .0022 * smoothstep(400, 100, u) + .0022 * smoothstep(780, 900, u)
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
    body = offhead[pick] * smoothstep(.75, 1.0, A[pick, 2]) * (A[pick, 2] < np.interp(HIP - A[pick, 0], SP[:, 0], SP[:, 1]) + .04)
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
    ridge = smoothstep(1.0, 1.9, d) * smoothstep(8.4, 7.9, d) * smoothstep(.3, .7, N[:, 2]) * offhead * np.interp(d, [2.1, 2.4, 4.3, 4.6], [1, .55, .55, .9])
    q = np.hypot((f - .5) * 1.75, (A[:, 1] + .10 * pitch * noise(A, .05, 81)) / (pitch * .52))
    jit = .65 + 1.1 * noise(np.c_[np.floor(np.interp(d, np.arange(0, 9, .001), ph)) * 7.3, 0 * d, 0 * d], 3.1, 8) 
    h += ridge * pitch * .12 * np.clip(jit, .15, 1.3) * np.clip(1 - q ** 1.8, 0, 1)
    from head import mouth_lining
    line = mouth_lining(A, NA, GAPE) * smoothstep(1.2, 1.0, d); inner = 1 - line
    u, _ = skull_uv(A)
    h = h * inner + line * .0011 * np.sin(u / 2.6 + 1.2 * np.abs(A[:, 1]) / .03) * smoothstep(-.2, -.8, N[:, 2]); inner = 1
    # fine criss-cross wrinkling, strongest on the flank and tail root, so skin reads before scales do
    zz = smoothstep(.35, .70, A[:, 2]) * offhead; soft = zz * (.45 + .55 * smoothstep(8.0, 5.0, d)); up = smoothstep(.75, .2, NA[:, 2])
    fine = soft * (.35 + .65 * up) * (.0019 * fold_lines(A, A[:, 0] * .95 + A[:, 2] * .30, .027, 41, warp=.7, rough=.6) + .0014 * fold_lines(A, A[:, 0] * .80 - A[:, 2] * .60, .021, 42, warp=.7, rough=.8)
                                         + .0008 * fold_lines(A, A[:, 2] + .2 * A[:, 0], .024, 43, warp=.8, rough=.9))
    h = h * (1 - .35 * soft * up * smoothstep(0, -.0012, fine))
    from head import EYE, ER
    uu, vv = skull_uv(A); r = np.hypot((uu - EYE[0]) / 1.15, vv - EYE[1]) / (ER * 1e3)
    h *= 1 - .8 * smoothstep(1.15, .95, r) * smoothstep(1.2, 1.0, d) * (A[:, 1] > .04)
    return amp * h * inner + fine, cell, np.clip(b / (.35 * c), 0, 1), rnd, line
