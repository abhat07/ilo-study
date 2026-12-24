"""Folds, wrinkles, scales and horn surfaces for the Styracosaurus. Coordinates are world x, z seen from the side.
Skin follows the Centrosaurus impression (AMNH 5427): packed many-sided scales with larger round ones scattered among them."""
import numpy as np
from skin import *
from sdf import normals
from bits import fold_lines, axis_s
from quad import fold_y, joint_folds, pack_scales
from head import *
from body import SP

S = smoothstep
NECK = np.array([[2.72, 1.63], [2.5, 1.63], [2.2, 1.615], [1.9, 1.60], [1.6, 1.62], [1.3, 1.66]])
_T, _Q = np.meshgrid(np.linspace(0, 11, 300), np.linspace(0, 1, 120), indexing='ij')
_FR = cKDTree(frill_pt(_T, _Q).reshape(-1, 3))
_e = frill_pt(np.array([5., 5.1, 5.]), np.array([.7, .7, .71])); SIDE = np.sign(np.cross(_e[1] - _e[0], _e[2] - _e[0]) @ [-1, 0, .3])   # which way the plate's normal faces the show side


def zones(A, NA, G):
    """Which material each point is: horny sheath of horn, spikes and beak, and its place on the frill (t along the edge, q out from the skull, front or back)."""
    u, v = skull_uv(A); y = A[:, 1] * 1e3; p = np.c_[u, y, v]; z = {}; wob = noise(A, .05, 91, 2); best = np.full(len(A), 9e9); z['sa'], z['sk'] = np.zeros(len(A)), np.zeros(len(A))
    for k in range(len(SPIKES)):                                                       # nearest spike, and how far along it: 0 buried root .. 1 tip
        L = spike_line(k, 120); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(L[:, :3], axis=0), axis=1))]; d, i = cKDTree(L[:, :3]).query(p); d = d / (L[i, 3] + 4); m = d < best; best[m] = d[m]; z['sa'][m] = (s[i] / s[-1])[m]; z['sk'][m] = k
    z['spike'] = S(.012, .0, G['spike']) * S(1.9, 1.4, best) * S(.33, .40, z['sa'] + .05 * wob)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(NOSE[:, :3], axis=0), axis=1))]; ss = np.linspace(0, s[-1], 200); L = np.stack([np.interp(ss, s, NOSE[:, i]) for i in range(3)], 1); z['na'] = ss[cKDTree(L).query(p)[1]] / s[-1]
    z['nose'] = S(.03, .008, G['nose']) * S(.18, .23, z['na'] + .03 * wob); jaw = G['jaw'] < G['skull']; s_, h_ = H_.sh(u, v, GAPE); z['jaw'] = jaw * S(1160, 1000, u)
    bu = S(9, -9, u - np.interp(v, [-90, -30, 40, 120, 200, 280], [205, 176, 118, 86, 70, 58]) + 11 * wob) * ~jaw; bl = S(-9, 9, s_ - np.interp(h_, [-190, -90, 30, 70], [715, 745, 762, 765]) + 11 * wob) * jaw
    z['beak'] = np.maximum(bu, bl) * (np.minimum(G['skull'], G['jaw']) < .06); d, i = _FR.query(p * 1e-3); t, q = _T.ravel()[i], _Q.ravel()[i]; z['t'], z['q'] = t, q
    z['frill'] = S(.026, .006, np.minimum.reduce([G['frill'], G['bones'], G['spike']])) * S(.10, .26, q) * (d < .16) * (1 - z['spike'])
    e = 1e-2; du = frill_pt(np.clip(t + e, 0, 11), q) - frill_pt(np.clip(t - e, 0, 11), q); dv = frill_pt(t, np.clip(q + e, 0, 1.05)) - frill_pt(t, np.clip(q - e, 0, 1.05)); n = np.cross(du, dv); n /= np.linalg.norm(n, axis=1)[:, None] + 1e-12
    m = np.stack([NA[:, 0] * SK[0, 0] + NA[:, 2] * SK[0, 1], NA[:, 1], NA[:, 0] * SK[1, 0] + NA[:, 2] * SK[1, 1]], 1); z['front'] = S(-.15, .15, (m * n * SIDE).sum(1))                                                    # 1 on the show side
    z['bone'] = S(.010, -.004, G['bones'] - np.maximum(G['frill'], 0) * .6) * S(.88, .96, q) * z['frill']; z['hol'] = hollow(t, q) * z['frill']; return z


def strokes(b):
    r = np.random.default_rng(3); K = b.stroke
    for i in range(7):                                                                  # ribs, faint, high on the side
        x = 1.16 - i * .125 + r.uniform(-.015, .015); L = .62 + r.uniform(-.06, .06); top = 2.02 + r.uniform(-.04, .04)
        K([(x, top), (x - .04, top - L * .45), (x - .045, top - L * .8), (x - .02, top - L)], .046, -.0055 * r.uniform(.4, 1.1), taper=(.45, .5), shape='ridge')
    # flank fold in front of the thigh, thigh, rump and tail
    K([(.60, 1.92), (.68, 1.66), (.71, 1.40), (.67, 1.15)], .054, .0045, .4, (.5, .35)); K([(.71, 1.80), (.81, 1.56), (.84, 1.34), (.79, 1.12)], .042, .0030, .4, (.5, .4)); K([(.84, 1.62), (.93, 1.42), (.95, 1.24), (.90, 1.08)], .038, .0022, .4, (.5, .5))
    K([(-.50, 1.84), (-.47, 1.66), (-.43, 1.48), (-.35, 1.34)], .042, .013, .4, (.55, .3)); K([(.17, 1.98), (.28, 1.74), (.37, 1.48), (.42, 1.28)], .046, .009, .4, (.45, .3)); K([(-.18, 1.86), (-.10, 1.62), (.04, 1.38), (.17, 1.18)], .046, .010, .4, (.45, .3))
    K([(-.46, 1.72), (-.80, 1.52), (-1.14, 1.27), (-1.5, 1.02)], .038, .006, .3, (.3, .5))
    # shoulder: blade edge, back of the upper arm, chest
    K([(1.26, 2.00), (1.33, 1.77), (1.35, 1.55), (1.28, 1.33)], .042, .010, .4, (.45, .25)); K([(1.14, 1.62), (1.18, 1.40), (1.20, 1.20), (1.24, 1.02)], .034, .011, .6, (.5, .25)); K([(1.02, 1.54), (1.05, 1.34), (1.08, 1.16), (1.14, 1.0)], .029, .007, .6, (.5, .3))
    K([(1.70, 1.84), (1.77, 1.62), (1.70, 1.40), (1.60, 1.20)], .042, .008, .4, (.45, .35)); K([(1.94, 1.72), (2.02, 1.54), (2.01, 1.38), (1.92, 1.25)], .036, .007, .4, (.45, .4)); K([(2.14, 1.74), (2.22, 1.58), (2.22, 1.44), (2.14, 1.34)], .032, .004, .4, (.45, .4))
    K([(1.67, .95), (1.58, .77), (1.55, .58), (1.57, .41)], .029, .005, .2, (.4, .45), rag=.2); K([(.34, 1.01), (.235, .84), (.135, .65), (.05, .50)], .034, .006, .2, (.4, .45), rag=.2)


def face(b):
    W = lambda *p: [tuple(sk2w(np.array((u, 0, v), float) * 1e-3)[0][[0, 2]]) for u, v in p]; J = lambda *p: [tuple(jw2w(np.array((s_, 0, h_), float) * 1e-3, GAPE)[0][[0, 2]]) for s_, h_ in p]; K = b.stroke
    K(W((300, -4), (370, 6), (450, 10), (540, 24)), .011, .0050, .6, (.05, .6)); K(W((390, -8), (470, -10), (560, 0), (650, 20)), .013, .0036, .6, (.4, .5)); K(W((350, 42), (440, 60), (540, 76), (660, 92)), .016, .0028, .5, (.4, .5))
    K(J((520, -30), (410, -40), (290, -48), (170, -44)), .017, .0040, .5, (.4, .5)); K(J((460, -104), (340, -108), (230, -108), (130, -102)), .017, .0040, .5, (.4, .5))
    K(W((740, 200), (810, 122), (880, 34), (905, -40)), .020, .0062, .5, (.4, .4)); K(W((730, 330), (640, 290), (530, 250), (430, 216)), .018, .0040, .4, (.4, .5)); K(W((1030, 230), (1042, 150), (1032, 60), (1010, -30)), .026, .0062, .4, (.45, .4))


def fields(V, N, G, Z):
    """Slack skin over the whole animal."""
    A, NA = fold_y(V, N); x, y, z = A.T; h = np.zeros(len(V)); u, v = skull_uv(A); fc = np.minimum.reduce([G[k] for k in SKULLISH]); plate = np.minimum.reduce([G[k] for k in ('frill', 'bones', 'spike')]); off = S(.0, .055, fc) * S(.008, .05, plate); low = lambda k: np.minimum.reduce([G[q] for q in G if q.startswith(k)])
    hard = np.maximum.reduce([Z[k] for k in ('spike', 'nose', 'beak', 'frill')]); fl = lambda s, w, sd, **k: fold_lines(A, s, w, sd, **k); limb = S(.0, .075, np.minimum(G['hind'], G['fore']) + .025); back = np.interp(x, SP[::-1, 0], SP[::-1, 2])
    s, up = axis_s(A, NECK); m = S(1.72, 1.98, x) * off; h += .013 * m * S(.34, -.16, up) * fl(s + .30 * up, .105, 21, warp=.7, rough=.7) + .0056 * m * S(.40, .0, up) * fl(s - .15 * up, .050, 22, warp=.9, rough=.8)      # neck collars
    m = S(1.60, 1.80, x) * S(2.25, 2.0, x) * S(1.55, 1.22, z) * off * limb; h += .0055 * m * fl(z + .5 * x, .082, 23)
    m = S(1.36, 1.22, x) * S(.78, 1.02, x) * S(1.75, 1.45, z) * limb; h += .0080 * m * fl(x - .30 * z, .095, 24, rough=.6)                                                       # armpit
    m = S(1.12, .80, x) * S(.38, .58, x) * S(2.0, 1.65, z) * S(.84, 1.0, z) * limb; h += .0038 * m * fl(x + .16 * z, .125, 25, rough=.8)                                      # flank
    m = S(1.42, 1.2, z) * S(.25, .5, x) * S(1.55, 1.3, x) * limb; h += .0032 * m * fl(z + .12 * x, .070, 26, rough=.8)
    m = S(-.34, -.54, x) * S(-1.75, -.90, x); h += .0100 * m * S(.36, -.08, (z - back) / .8) * fl(x - .35 * z, .088, 27, rough=.6)
    h += .0075 * noise(A, .25, 28, 2) * off * S(.35, .75, z) * S(-2.0, -1.1, x)
    m = S(.025, -.018, G['hind']) * S(1.0, 1.25, z) * S(1.95, 1.65, z); h += .0070 * m * fl(x * .92 + z * .32, .108, 29, rough=.75)
    m = S(.025, -.018, G['fore']) * S(.92, 1.08, z) * S(1.80, 1.52, z); h += .0070 * m * fl(x * .85 - z * .45, .095, 30, rough=.75)
    toe, fin = low('htoe'), low('fin'); hl, fr = np.minimum(G['hind'], toe), np.minimum(G['fore'], fin); J = lambda *a: joint_folds(A, *a)
    h += J((.27, 1.146), (.35, -.94), (1, .2), .145, .044, .0092, 51, hl) + J((.067, .382), (.05, -1), (1, .2), .11, .031, .0080, 52, hl) + J((.10, .764), (.3, -.95), (-1, 0), .17, .051, .0042, 58, hl)
    h += J((1.516, .806), (.1, -1), (1, .3), .125, .037, .0084, 53, fr) + J((1.583, .27), (0, -1), (1, 0), .092, .026, .0066, 54, fr) + J((1.533, .537), (.1, -1), (1, 0), .135, .042, .0038, 59, fr)
    h += .0038 * S(.017, -.0035, np.minimum(toe, fin)) * S(-.2, .5, N[:, 2]) * fl(x, .029, 55, warp=.3, rough=.7)
    # face: rings round the eye, wrinkles over the cheek, muzzle and behind the nostril
    n_ = S(.03, .0, fc) * (1 - hard) * S(1190, 1080, u); r = np.hypot((u - EYE[0]) / 1.15, v - EYE[1]) * 1e-3 / ER; h += .0025 * n_ * S(1.05, 1.3, r) * S(3.4, 1.7, r) * (y > .08) * fl(r * ER + .005 * noise(A, .04, 33), .0140, 31, warp=.25, rough=.75)
    a, q = u - 330, v - 10; rr = np.hypot(a, q) + 1e-6; an = np.arctan2(q, a); h += .0042 * n_ * S(40, 90, rr) * S(600, 320, rr) * S(-1.2, -.7, an) * S(1.1, .6, an) * fl(rr * 1e-3 + .04 * an, .034, 32, warp=.45, rough=.65)
    h += .0025 * n_ * S(300, 400, u) * S(760, 640, u) * S(180, 250, v) * fl((u * .45 + v) * 1e-3, .026, 34, warp=.8); r2 = np.hypot((u - NOS[0]) / 1.4, v - NOS[1]); h += .0018 * n_ * S(44, 58, r2) * S(150, 84, r2) * fl(r2 * 1e-3, .014, 36, warp=.3, rough=.8)
    bro = n_ * np.exp(-((u - 850) / 105) ** 2 - ((v - 520) / 62) ** 2) * (y > .06); h += bro * (.0060 * noise(A, .030, 60, 2) - .0060 * S(.12, .34, noise(A, .045, 61)))                                                      # pitted rough boss over the eye
    h *= 1 - hard; h *= 1 - S(1.45, 1.15, r) * (y > .08)
    # frill: tight skin, sunk a little over the openings, faint vessel tracks fanning out to the edge
    t, q_ = Z['t'], Z['q']; f = Z['frill'] * (1 - Z['bone']); tr = np.abs(np.sin(np.pi * (t * 1.35 + .55 * noise(A, .18, 37, 2) + .5 * noise(A, .4, 38)))); return h + f * (-.0038 * S(.34, .04, tr) * S(.15, .4, q_) * S(1.0, .85, q_) + .0042 * noise(A, .13, 39, 2)) - .010 * Z['hol'] * Z['front']


def scale_size(A, G, Z):
    x, y, z = A.T; u, v = skull_uv(A); low = lambda k: np.minimum.reduce([G[q] for q in G if q.startswith(k)]); top, bot = (np.interp(x, SP[::-1, 0], SP[::-1, k]) for k in (1, 2)); t = np.clip((z - bot) / (top - bot + 1e-6), 0, 1)
    s = np.interp(t, [0, .2, .5, .85, 1], [.032, .036, .049, .055, .050]) * np.interp(x, [-2.6, -1.7, -.7, 0, 1.5, 2.1, 2.6], [.40, .60, .85, 1, 1, .78, .62]); leg = S(.042, -.008, np.minimum.reduce([G['hind'], G['fore'], low('htoe'), low('fin')])) * S(1.5, .85, z)
    s = s * (1 - leg) + leg * np.interp(z, [0, .13, .34, .85], [.015, .021, .028, .036]); fc = np.minimum.reduce([G[k] for k in SKULLISH]); hd = S(.08, .0, fc) * S(1360, 1120, u); r = np.hypot(u - EYE[0], v - EYE[1])
    s = s * (1 - hd) + hd * np.interp(u, [120, 420, 820, 1200], [.013, .017, .023, .032]) * np.interp(r, [36, 86, 190], [.48, .62, 1]); fr = Z['frill']; return s * (1 - fr) + fr * np.interp(Z['q'], [.1, .5, .9, 1], [.031, .044, .040, .028])


def sculpt(V, F, m, out, amp):
    f0 = V.copy(); b = Brush(V, F); strokes(b); face(b); G = dict(zip(m.gn, m.groups_at(V).T)); A, NA = fold_y(V, b.N); Z = zones(A, NA, G); b.h *= 1 - np.maximum.reduce([Z[k] for k in ('spike', 'nose', 'beak', 'frill')]); V = b.apply(); N = normals(V, F); V = V + N * fields(V, N, G, Z)[:, None]
    if amp:
        N = normals(V, F); A, NA = fold_y(V, N); x, y, z = A.T; u, v = skull_uv(A); hard = np.maximum.reduce([Z[k] for k in ('spike', 'nose', 'beak')]); line = mouth_lining(A, NA); fc = np.minimum.reduce([G[k] for k in SKULLISH + ('frill',)])
        body = S(.04, .12, fc) * S(.95, 1.32, z) * S(-1.5, -.9, x); h, cell, bd, rnd = pack_scales(V, A, scale_size(A, G, Z), body, (.17, .20)); h = h * (1 - .45 * Z['frill'])
        sa, na = Z['sa'], Z['na']; hs = Z['spike'] * (.0020 * fold_lines(A, sa * .9 + .010 * noise(A, .06, 44), .026, 45, warp=.25, rough=.5) * S(.75, .35, sa) + .0011 * noise(A * [.5, .5, .5], .012, 46, 2) - .0034 * S(.030, .0, np.abs(sa - .37 - .02 * noise(A, .05, 47))))
        hs += Z['nose'] * (.0024 * fold_lines(A, na * .9 + .010 * noise(A, .06, 44), .028, 48, warp=.25, rough=.5) * S(.62, .22, na) + .0012 * noise(np.c_[A[:, 0] * .3, A[:, 1], A[:, 2]], .012, 49, 2) - .0036 * S(.022, .0, np.abs(na - .205 - .010 * noise(A, .05, 47))))
        hb = Z['beak'] * (.0013 * fold_lines(A, np.hypot(u - 290, v - 30) * 1e-3, .022, 50, warp=.35, rough=.6) + .0008 * noise(A, .017, 56, 2)); r = np.hypot((u - EYE[0]) / 1.15, v - EYE[1]) * 1e-3 / ER; lid = 1 - S(1.45, 1.05, r) * (y > .08)
        soft = (1 - hard) * (1 - Z['frill']) * (1 - line) * S(.08, .30, z) * S(.0, .05, fc); fine = soft * (.0029 * fold_lines(A, x * .95 + z * .25, .044, 41, warp=.7, rough=.6) + .0022 * fold_lines(A, x * .75 - z * .62, .037, 42, warp=.7, rough=.8) + .0014 * fold_lines(A, z + .2 * x, .042, 43, warp=.8, rough=.9))
        h = amp * h * (1 - .30 * soft * S(0, -.0017, fine)) * (1 - hard) * (1 - line) * lid + hs + hb + fine * lid + line * .0011 * np.sin(u / 2.7) * S(-.2, -.8, NA[:, 2]); c = lambda q: np.asarray(q, 'f4')
        np.savez(f'{out}/cells.npz', cell=cell.astype('i4'), bd=c(np.where(hard > .5, 1, bd)), rnd=c(rnd), line=c(line), base=c(f0), N=c(N), **{'z_' + k: c(q) for k, q in Z.items()}); V = V + N * h[:, None]
    return V
