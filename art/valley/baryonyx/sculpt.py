"""Folds, muscle edges and wrinkles for Baryonyx (secondary forms). Coordinates are world x, z seen from the side unless three numbers are given."""
import numpy as np
from skin import *
from head import sk2w, jw2w, HIP, SK
from body import X


def ribs(b):
    r = np.random.default_rng(2)
    for i in range(8):
        d = 2.36 + i * .135 + r.uniform(-.02, .02)
        L = .42 + r.uniform(-.06, .06); top = 1.92 + r.uniform(-.04, .04)
        b.stroke([(X(d), top), (X(d + .09), top - L * .45), (X(d + .15), top - L * .8), (X(d + .15), top - L)], .045, -.0042 * r.uniform(.5, 1.15), taper=(.45, .5), shape='ridge')


def fold_lines(P, s, wave, seed, warp=.55, sharp=.55, rough=.45):
    """Rounded skin rolls with narrow valleys, running along lines of constant s. Spacing wanders, lines merge and die out."""
    w = noise(P, wave * 4.5, seed, 2) * warp * 2.2 + noise(P, wave * 1.6, seed + 5) * warp * .35
    f = np.abs(np.sin(np.pi * (s / wave + w))) ** sharp - .72
    live = smoothstep(-.35, .30, noise(P * [1, 1, 1], wave * 3.2, seed + 9, 2))
    return f * (1 - rough + rough * live) * live


NECK = np.array([[X(d), z] for d, z in ((.70, 2.30), (.88, 2.36), (1.05, 2.41), (1.20, 2.42), (1.35, 2.36), (1.50, 2.24), (1.66, 2.09), (1.82, 1.95), (2.00, 1.82), (2.3, 1.72), (2.8, 1.66))])


def axis_s(P, C):
    """Distance along a side-view centre line."""
    from scipy.interpolate import CubicSpline
    t = np.r_[0, np.cumsum(np.hypot(*np.diff(C, axis=0).T))]
    tt = np.linspace(0, t[-1], 600); Q = CubicSpline(t, C)(tt)
    T = np.gradient(Q, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]
    # smooth projection: weights fall off quickly so there is no jump on the inside of the bend
    d, k = cKDTree(Q).query(P[:, [0, 2]], k=1)
    q = P[:, [0, 2]] - Q[k]
    return tt[k], (q * np.stack([-T[k][:, 1], T[k][:, 0]], 1)).sum(1) * -1   # arc length, height above the axis (up is +)


def fields(P, N, G):
    """Slack skin over the whole animal. G: distance to each body part, by name."""
    A = np.abs(P) * [0, 1, 0] + P * [1, 0, 1]
    x, y, z = A.T
    d = HIP - x
    h = np.zeros(len(P))
    hd_ = np.minimum(G['skull'], G['jaw'])
    trunk = smoothstep(.0, .05, np.minimum(G['leg'], G['arm']) + .02)
    offhead = smoothstep(-.015, .05, np.minimum(np.minimum(G['skull'], G['jaw']), G['cheek']))
    offhead = np.maximum(offhead, smoothstep(950, 1040, skull_uv(A)[0]))
    # neck rings: strongest on the throat side, softer on the flank of the neck, none on the nape
    s, up = axis_s(A, NECK)
    m = smoothstep(.76, .92, d) * smoothstep(2.15, 1.70, d) * offhead * trunk
    h += .0085 * m * smoothstep(.13, -.10, up) * np.interp(d, [1.0, 1.35, 1.6], [.45, .7, 1]) * fold_lines(A, s + .35 * up, .062, 21, warp=.8, rough=.7)
    h += .0040 * m * smoothstep(.24, .02, up) * fold_lines(A, s - .2 * up, .034, 22, warp=.9, rough=.8)
    # flank between ribcage and thigh, hanging a little forward
    m = smoothstep(2.35, 3.0, d) * smoothstep(3.75, 3.25, d) * smoothstep(2.10, 1.75, z) * smoothstep(1.02, 1.18, z) * trunk
    h += .0075 * m * fold_lines(A, x - .25 * z, .085, 23)
    # behind the armpit
    m = smoothstep(2.15, 2.3, d) * smoothstep(2.85, 2.5, d) * smoothstep(1.85, 1.6, z) * smoothstep(1.2, 1.35, z) * trunk
    h += .0060 * m * fold_lines(A, x - .45 * z, .060, 24)
    # tail root, fading backwards
    m = smoothstep(4.0, 4.35, d) * smoothstep(6.2, 4.9, d) * smoothstep(.02, -.14, z - np.interp(d, [4, 4.6, 5.2, 6.2], [1.78, 1.74, 1.70, 1.71])) * trunk
    h += .0070 * m * fold_lines(A, x + .15 * z, .075, 25)
    # very soft muscle unevenness everywhere on the body
    h += .0045 * noise(A, .16, 26, 2) * offhead * smoothstep(5.8, 4.5, d) * smoothstep(.4, .9, z)
    # upper arm and thigh fronts
    m = smoothstep(.02, -.01, G['arm']) * smoothstep(1.22, 1.4, z)
    h += .0032 * m * fold_lines(A, x * .35 + z * .9, .045, 27)
    m = smoothstep(.03, -.01, G['leg']) * smoothstep(1.15, 1.5, z) * smoothstep(2.0, 1.7, z)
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
    h += joint((.33, 1.12), (.45, -.9), (-1, -.3), .115, .030, .0090, 51, G['leg'])
    h += joint((-.01, .52), (.1, -1), (1, .4), .085, .0170, .0042, 52, G['leg'])
    h += joint((1.35, 1.31), (.3, -1), (1, .5), .070, .017, .0065, 53, G['arm'])
    h += joint((1.47, 1.03), (.3, -1), (-1, 0), .050, .012, .0045, 54, G['arm'])
    fin = np.minimum.reduce([G[n] for n in ('fin1', 'fin2', 'fin3')]); toe = np.minimum.reduce([G[n] for n in ('toe2', 'toe3', 'toe4')])
    h += .0022 * smoothstep(.012, -.002, fin) * fold_lines(A, z - .25 * x, .0125, 55, warp=.3, rough=.7)
    h += .0030 * smoothstep(.012, -.002, toe) * smoothstep(-.1, .5, N[:, 2]) * fold_lines(A, x, .024, 56, warp=.3, rough=.7)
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
    r = np.hypot((u - EYE[0]) / 1.15, v - EYE[1]) / (ER * 1e3)
    return h * (1 - near * smoothstep(1.12, .95, r) * smoothstep(40, 55, w))


def folds(b, R):
    r = np.random.default_rng(5)
    S = lambda *a, **k: b.stroke(*a, **k)
    # flank fold in front of the thigh, groin, thigh-tail crease
    S([(.36, 1.93), (.455, 1.70), (.50, 1.45), (.515, 1.25)], .030, .012, .5, (.5, .2))
    S([(.43, 1.86), (.53, 1.62), (.57, 1.40), (.56, 1.22)], .020, .006, .6, (.5, .3))
    S([(.52, 1.72), (.62, 1.50), (.64, 1.32), (.62, 1.18)], .018, .004, .6, (.5, .4))
    S([(-.62, 1.80), (-.50, 1.60), (-.36, 1.42), (-.22, 1.28)], .030, .008, .4, (.6, .3))
    # thigh muscle divisions
    S([(.18, 1.92), (.27, 1.66), (.355, 1.42), (.42, 1.20)], .030, .007, .4, (.4, .3))
    S([(-.20, 1.80), (-.09, 1.56), (.06, 1.34), (.20, 1.16)], .034, .008, .4, (.4, .3))
    # calf and shin divisions
    S([(.27, 1.02), (.205, .86), (.10, .68), (.01, .56)], .034, .0042, .2, (.45, .45), rag=.2)
    S([(.40, 1.00), (.32, .84), (.185, .66), (.06, .54)], .030, .0032, .2, (.45, .45), rag=.2)
    # shoulder: blade edge, arm-chest crease, armpit folds
    S([(1.40, 1.98), (1.47, 1.80), (1.45, 1.60), (1.37, 1.44)], .030, .005, .4, (.45, .2))
    S([(1.62, 1.98), (1.70, 1.80), (1.73, 1.62), (1.69, 1.48)], .026, .007, .5, (.5, .3))
    # upper arm: front and back muscle split, elbow folds
    # neck: long muscle divisions, then slack rings that follow the bend
    S([(X(.95), 2.42), (X(1.15), 2.47), (X(1.40), 2.38), (X(1.65), 2.12), (X(1.92), 1.90)], .036, .0035, .2, (.2, .3))
    S([(X(.98), 2.23), (X(1.18), 2.27), (X(1.40), 2.17), (X(1.62), 1.95), (X(1.85), 1.72)], .032, .0035, .2, (.2, .3))
    # tail: groove between upper and lower muscle, slack folds at the root
    S([(-.35, 1.93), (-.9, 1.79), (-1.5, 1.71), (-2.3, 1.72), (-3.1, 1.73)], .030, .006, .3, (.2, .5))


def face(b, gape):
    W = lambda *p: [tuple(sk2w(np.array(q, float) * 1e-3)[0][[0, 2]]) for q in p]
    J = lambda *p: [tuple(jw2w(np.array([q[0], 0, q[1]], float) * 1e-3, gape)[0][[0, 2]]) for q in p]
    W2 = lambda *p: W(*[(u, 0, v) for u, v in p])
    S = b.stroke
    # lip edge: a soft roll above the tooth row, with short vertical wrinkles
    S(W2((150, -30), (190, -58), (240, -70), (330, -58), (460, -42), (600, -40), (720, -58), (800, -74)), .0075, .0020, .5, (.1, .2))
    S(J((840, -34), (700, -20), (560, -6), (420, 10), (300, 26), (220, 32)), .0075, .0018, .5, (.1, .2))
    S(J((900, -72), (760, -72), (620, -58), (480, -52), (360, -58)), .012, .0022, .3, (.2, .4))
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
    from body import SP
    from head import EYE
    x, y, z = A.T; d = HIP - x
    u, v = skull_uv(A)
    top = np.interp(d, SP[:, 0], SP[:, 1]); bot = np.interp(d, SP[:, 0], SP[:, 2])
    t = np.clip((z - bot) / (top - bot + 1e-6), 0, 1)
    s = np.interp(t, [0, .25, .55, .85, 1], [.020, .0165, .0190, .0220, .0230])
    s = s * np.interp(d, [.9, 1.3, 2.0, 2.7, 4.2, 5.5, 7.5, 8.7], [.52, .62, .82, 1, 1, .85, .62, .45])
    leg = smoothstep(.04, -.01, G['leg']) * smoothstep(1.25, .85, z)
    s = s * (1 - leg) + leg * (.0125 + .008 * smoothstep(.1, .8, N[:, 0]) * smoothstep(.62, .5, z))      # broad scutes down the front of the foot
    arm = smoothstep(.03, -.01, G['arm']) * smoothstep(1.55, 1.3, z)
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
    from body import SP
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
    body = offhead[pick] * smoothstep(1.0, 1.4, A[pick, 2])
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
    top = np.interp(d, SP[:, 0], SP[:, 1])
    pitch = np.interp(d, [1, 3, 6, 8.7], [.034, .064, .050, .024])
    ph = np.cumsum(np.interp(np.arange(0, 9, .001), np.arange(0, 9, .001), 1 / np.interp(np.arange(0, 9, .001), [1, 3, 6, 8.7], [.034, .064, .050, .024]))) * .001
    f = np.interp(d, np.arange(0, 9, .001), ph) % 1
    ridge = smoothstep(1.0, 1.9, d) * smoothstep(8.6, 8.0, d) * smoothstep(.3, .7, N[:, 2]) * offhead
    q = np.hypot((f - .5) * 1.75, (A[:, 1] + .10 * pitch * noise(A, .05, 81)) / (pitch * .52))
    jit = .65 + 1.1 * noise(np.c_[np.floor(np.interp(d, np.arange(0, 9, .001), ph)) * 7.3, 0 * d, 0 * d], 3.1, 8) 
    h += ridge * pitch * .12 * np.clip(jit, .15, 1.3) * np.clip(1 - q ** 1.8, 0, 1)
    from head import mouth_lining
    line = mouth_lining(A, NA, GAPE) * smoothstep(1.2, 1.0, d); inner = 1 - line
    u, _ = skull_uv(A)
    h = h * inner + line * .0011 * np.sin(u / 2.6 + 1.2 * np.abs(A[:, 1]) / .03) * smoothstep(-.2, -.8, N[:, 2]); inner = 1
    # fine criss-cross wrinkling, strongest on the flank and tail root, so skin reads before scales do
    zz = smoothstep(.45, .9, A[:, 2]) * offhead; soft = zz * (.45 + .55 * smoothstep(8.0, 5.0, d)); up = smoothstep(.75, .2, NA[:, 2])
    fine = soft * (.35 + .65 * up) * (.0019 * fold_lines(A, A[:, 0] * .95 + A[:, 2] * .30, .027, 41, warp=.7, rough=.6) + .0014 * fold_lines(A, A[:, 0] * .80 - A[:, 2] * .60, .021, 42, warp=.7, rough=.8)
                                         + .0008 * fold_lines(A, A[:, 2] + .2 * A[:, 0], .024, 43, warp=.8, rough=.9))
    h = h * (1 - .35 * soft * up * smoothstep(0, -.0012, fine))
    from head import EYE, ER
    uu, vv = skull_uv(A); r = np.hypot((uu - EYE[0]) / 1.15, vv - EYE[1]) / (ER * 1e3)
    h *= 1 - .8 * smoothstep(1.15, .95, r) * smoothstep(1.2, 1.0, d) * (A[:, 1] > .04)
    return amp * h * inner + fine, cell, np.clip(b / (.35 * c), 0, 1), rnd, line
